// @ts-check
import { Buffer } from 'node:buffer'
import { createHash, randomUUID } from 'node:crypto'
import { hasManagedKeyStore, redis } from './androidRedis.js'

export const defaultAndroidAppId = 'default'
export const androidLibraryLimit = 100_000_000
export const inlineAndroidLibraryLimit = 3 * 1024 * 1024
export const androidLibraryChunkBytes = 3_000_000
const uploadLifetime = 2 * 60 * 60
const appsKey = 'shopweb:{android-apps}:v1'
const libraryPrefix = 'shopweb:{android-apps}:library:'
const uploadPrefix = 'shopweb:{android-apps}:upload:'
const partPrefix = 'shopweb:{android-apps}:part:'
const hashPattern = /^[a-f\d]{64}$/
const releaseIdPattern = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/
const saveAppsScript = `
  if (redis.call('GET', KEYS[1]) or '') ~= ARGV[1] then return 0 end
  if #KEYS == 2 then
    redis.call('MSET', KEYS[1], ARGV[2], KEYS[2], ARGV[3])
  else
    redis.call('SET', KEYS[1], ARGV[2])
  end
  return 1
`
const putPartScript = `
  if redis.call('GET', KEYS[1]) ~= ARGV[1] then return -1 end
  local existing = redis.call('GET', KEYS[2])
  if existing then
    if existing == ARGV[2] then return 1 end
    return 0
  end
  redis.call('SET', KEYS[2], ARGV[2], 'EX', ARGV[3])
  return 1
`
const finishUploadScript = `
  if (redis.call('GET', KEYS[1]) or '') ~= ARGV[1] then return 0 end
  if redis.call('GET', KEYS[2]) ~= ARGV[3] then return 0 end
  for index = 3, #KEYS do
    if redis.call('EXISTS', KEYS[index]) == 0 then return 0 end
  end
  redis.call('SET', KEYS[1], ARGV[2])
  for index = 3, #KEYS do redis.call('PERSIST', KEYS[index]) end
  redis.call('DEL', KEYS[2])
  return 1
`

/** @typedef {{ id: string; name: string; sha256: string; bytes: number; uploadedAt: string; chunkHashes?: string[] }} AndroidRelease */
/** @typedef {{ appId: string; title: string; enabled: boolean; activeReleaseId: string | null; releases: AndroidRelease[]; revision: number }} AndroidApp */
/** @typedef {{ uploadedAt: string; appId: string; name: string; bytes: number; revision: number }} AndroidUpload */

/** @param {unknown} value @returns {value is string} */
export function isAndroidAppId(value) {
  return typeof value === 'string' && value.length <= 64 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)
}

/** @param {unknown} value @returns {value is string} */
export function isAndroidKeyScope(value) {
  return value === '*' || isAndroidAppId(value)
}

/** @param {unknown} value @returns {value is string} */
export function isAndroidReleaseId(value) {
  return typeof value === 'string' && releaseIdPattern.test(value)
}

/** @param {unknown} value @returns {value is string} */
export function isAndroidLibraryName(value) {
  return typeof value === 'string' && value.length <= 128 && /^[^\x00-\x1f/\\]+\.so$/i.test(value)
}

/** @param {unknown} value @returns {value is number} */
export function isAndroidLibrarySize(value) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 64 && value <= androidLibraryLimit
}

/** @returns {AndroidApp} */
function defaultApp() {
  return {
    appId: defaultAndroidAppId, title: 'Mặc định', enabled: true, activeReleaseId: null, releases: [], revision: 0,
  }
}

/** @param {number} bytes */
function chunkCount(bytes) {
  return Math.ceil(bytes / androidLibraryChunkBytes)
}

/** @param {number} bytes @param {number} index */
function chunkSize(bytes, index) {
  return Math.min(androidLibraryChunkBytes, bytes - index * androidLibraryChunkBytes)
}

/** @param {string} id @param {number} index */
function partKey(id, index) {
  return partPrefix + id + ':' + index
}

/** @param {string} id @param {number} bytes */
function partKeys(id, bytes) {
  return Array.from({ length: chunkCount(bytes) }, (_, index) => partKey(id, index))
}

/** @param {unknown} value @returns {value is AndroidRelease} */
function isAndroidRelease(value) {
  if (!value || typeof value !== 'object') return false
  const release = /** @type {Record<string, unknown>} */ (value)
  if (!isAndroidReleaseId(release.id) || typeof release.name !== 'string'
    || typeof release.sha256 !== 'string' || !hashPattern.test(release.sha256)
    || !isAndroidLibrarySize(release.bytes) || typeof release.uploadedAt !== 'string') return false

  return release.chunkHashes === undefined ? release.bytes <= inlineAndroidLibraryLimit
    : Array.isArray(release.chunkHashes) && release.chunkHashes.length === chunkCount(release.bytes)
      && release.chunkHashes.every((value) => typeof value === 'string' && hashPattern.test(value))
}

/** @param {unknown} value @returns {value is AndroidApp} */
function isAndroidApp(value) {
  if (!value || typeof value !== 'object') return false
  const app = /** @type {Record<string, unknown>} */ (value)
  return isAndroidAppId(app.appId) && typeof app.title === 'string' && typeof app.enabled === 'boolean'
    && Array.isArray(app.releases) && app.releases.every(isAndroidRelease)
    && (app.activeReleaseId === null || app.releases.some((release) => release.id === app.activeReleaseId))
    && typeof app.revision === 'number' && Number.isSafeInteger(app.revision) && app.revision > 0
}

export async function readAndroidApps() {
  const snapshot = hasManagedKeyStore() ? await redis(['GET', appsKey]) : null
  if (snapshot === null) return { snapshot: '', apps: [defaultApp()] }
  if (typeof snapshot !== 'string') throw new Error('Invalid Android app storage')

  const apps = /** @type {unknown} */ (JSON.parse(snapshot))
  if (!Array.isArray(apps) || !apps.every(isAndroidApp)) throw new Error('Invalid Android apps')
  return {
    snapshot,
    apps: apps.some((app) => app.appId === defaultAndroidAppId) ? apps : [defaultApp(), ...apps],
  }
}

/** @param {AndroidApp[]} apps */
function serializeApps(apps) {
  return JSON.stringify(apps.filter((app) => app.revision > 0))
}

/** @param {string} snapshot @param {AndroidApp[]} apps @param {{ id: string; base64: string }} [asset] */
export async function saveAndroidApps(snapshot, apps, asset) {
  const body = serializeApps(apps)
  const result = await redis(asset
    ? ['EVAL', saveAppsScript, 2, appsKey, libraryPrefix + asset.id, snapshot, body, asset.base64]
    : ['EVAL', saveAppsScript, 1, appsKey, snapshot, body])
  if (result !== 0 && result !== 1) throw new Error('Invalid Android app write result')
  return result === 1
}

/** @param {Buffer} bytes */
export function isArm64Library(bytes) {
  return isAndroidLibrarySize(bytes.length)
    && bytes.readUInt32BE(0) === 0x7f454c46
    && bytes[4] === 2 && bytes[5] === 1 && bytes[6] === 1
    && bytes.readUInt16LE(16) === 3 && bytes.readUInt16LE(18) === 183
}

/** @param {unknown} encoded @param {number} maxBytes */
function decodeBase64(encoded, maxBytes) {
  if (typeof encoded !== 'string' || encoded.length > Math.ceil(maxBytes / 3) * 4) return null
  const bytes = Buffer.from(encoded, 'base64')
  return bytes.length <= maxBytes && bytes.toString('base64') === encoded ? bytes : null
}

/** @param {unknown} fileName @param {unknown} base64 */
export function prepareAndroidRelease(fileName, base64) {
  if (!isAndroidLibraryName(fileName) || typeof base64 !== 'string') return null
  const bytes = decodeBase64(base64, inlineAndroidLibraryLimit)
  if (!bytes || !isArm64Library(bytes)) return null
  return {
    release: {
      id: randomUUID(), name: fileName, sha256: createHash('sha256').update(bytes).digest('hex'),
      bytes: bytes.length, uploadedAt: new Date().toISOString(),
    },
    base64,
  }
}

/** @param {AndroidApp} app @param {string} name @param {number} bytes */
export async function startAndroidUpload(app, name, bytes) {
  const id = randomUUID()
  /** @type {AndroidUpload} */
  const upload = { appId: app.appId, name, bytes, uploadedAt: new Date().toISOString(), revision: app.revision }
  if (await redis(['SET', uploadPrefix + id, JSON.stringify(upload), 'EX', uploadLifetime, 'NX']) !== 'OK') {
    throw new Error('Could not start Android upload')
  }
  return id
}

/** @param {string} id */
export async function readAndroidUpload(id) {
  const snapshot = await redis(['GET', uploadPrefix + id])
  if (snapshot === null) return null
  if (typeof snapshot !== 'string') throw new Error('Invalid Android upload storage')
  const upload = /** @type {Partial<AndroidUpload> | null} */ (JSON.parse(snapshot))
  if (!upload || !isAndroidAppId(upload.appId) || !isAndroidLibraryName(upload.name) || !isAndroidLibrarySize(upload.bytes)
    || typeof upload.uploadedAt !== 'string' || !Number.isSafeInteger(upload.revision)) {
    throw new Error('Invalid Android upload data')
  }
  return { snapshot, upload: /** @type {AndroidUpload} */ (upload) }
}

/** @param {string} id @param {NonNullable<Awaited<ReturnType<typeof readAndroidUpload>>>} state @param {unknown} index @param {unknown} base64 */
export async function writeAndroidUploadPart(id, state, index, base64) {
  if (typeof index !== 'number' || !Number.isSafeInteger(index) || index < 0
    || index >= chunkCount(state.upload.bytes) || typeof base64 !== 'string') return 'invalid'

  const size = chunkSize(state.upload.bytes, index)
  const decoded = decodeBase64(base64, size)
  if (!decoded || decoded.length !== size || (index === 0 && !isArm64Library(decoded))) return 'invalid'

  const result = await redis(['EVAL', putPartScript, 2, uploadPrefix + id, partKey(id,index), state.snapshot, base64, uploadLifetime])
  if (result === 1) return 'stored'
  if (result === 0) return 'different'
  if (result === -1) return 'expired'
  throw new Error('Invalid Android chunk write result')
}

/** @param {string} id @param {number} totalBytes @param {number} index */
async function loadPart(id, totalBytes, index) {
  const base64 = await redis(['GET', partKey(id, index)])
  if (typeof base64 !== 'string') throw new Error('Missing Android library part')
  const size = chunkSize(totalBytes, index)
  const bytes = decodeBase64(base64, size)
  if (!bytes || bytes.length !== size || (index === 0 && !isArm64Library(bytes))) {
    throw new Error('Invalid Android library part')
  }
  return { base64, bytes }
}

/** @param {string} id @param {NonNullable<Awaited<ReturnType<typeof readAndroidUpload>>>} state
 * @param {Awaited<ReturnType<typeof readAndroidApps>>} catalog @param {AndroidApp} app */
export async function finishAndroidUpload(id, state, catalog, app) {
  const { name, bytes, uploadedAt } = state.upload
  const keys = partKeys(id, bytes)
  if (await redis(['EXISTS', ...keys]) !== keys.length) return 'incomplete'

  const completeHash = createHash('sha256')
  const chunkHashes = []
  for (let index = 0; index < keys.length; index += 1) {
    const part = await loadPart(id, bytes, index)
    completeHash.update(part.bytes)
    chunkHashes.push(createHash('sha256').update(part.bytes).digest('hex'))
  }
  const release = { id, name, bytes, sha256: completeHash.digest('hex'), uploadedAt, chunkHashes }
  const updated = { ...app, releases: [release, ...app.releases], revision: app.revision + 1 }
  const next = catalog.apps.map((item) => item.appId === app.appId ? updated : item)
  const result = await redis(['EVAL', finishUploadScript, keys.length + 2, appsKey, uploadPrefix + id, ...keys,
    catalog.snapshot, serializeApps(next), state.snapshot])
  if (result === 0) return 'conflict'
  if (result !== 1) throw new Error('Invalid Android upload commit result')
  return 'stored'
}

/** @param {AndroidRelease} release */
export async function readActiveLibrary(release) {
  if (release.chunkHashes) {
    const keys = partKeys(release.id, release.bytes)
    if (await redis(['EXISTS', ...keys]) !== keys.length) throw new Error('Incomplete Android release')
    const hashes = release.chunkHashes
    /** @param {number} index */
    async function readVerifiedPart(index) {
      const part = await loadPart(release.id, release.bytes, index)
      if (createHash('sha256').update(part.bytes).digest('hex') !== hashes[index]) {
        throw new Error('Android part failed integrity validation')
      }
      return part.base64
    }
    const first = await readVerifiedPart(0)
    return {
      async *[Symbol.asyncIterator]() {
        yield first
        for (let index = 1; index < keys.length; index += 1) yield await readVerifiedPart(index)
      },
    }
  }

  const base64 = await redis(['GET', libraryPrefix + release.id])
  const bytes = decodeBase64(base64, inlineAndroidLibraryLimit)
  if (!bytes || typeof base64 !== 'string' || bytes.length !== release.bytes || !isArm64Library(bytes)
      || createHash('sha256').update(bytes).digest('hex') !== release.sha256) {
    throw new Error('Android release failed integrity validation')
  }
  return base64
}

/** @param {AndroidApp} app */
export function usesLegacyLibrary(app) {
  return app.appId === defaultAndroidAppId && !app.activeReleaseId
    && Boolean(process.env.ANDROID_AUTH_LIB_URL && process.env.ANDROID_AUTH_LIB_SHA256)
}
