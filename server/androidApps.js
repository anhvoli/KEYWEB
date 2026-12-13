// @ts-check
import { Buffer } from 'node:buffer'
import { createHash, randomUUID } from 'node:crypto'
import { hasManagedKeyStore, redis } from './androidRedis.js'

export const defaultAndroidAppId = 'default'
export const androidLibraryLimit = 3 * 1024 * 1024
const appsKey = 'shopweb:{android-apps}:v1'
const libraryPrefix = 'shopweb:{android-apps}:library:'
const hashPattern = /^[a-f\d]{64}$/
const releaseIdPattern = /^[a-f\d-]{36}$/
const saveAppsScript = `
  if (redis.call('GET', KEYS[1]) or '') ~= ARGV[1] then return 0 end
  if #KEYS == 2 then
    redis.call('MSET', KEYS[1], ARGV[2], KEYS[2], ARGV[3])
  else
    redis.call('SET', KEYS[1], ARGV[2])
  end
  return 1
`

/** @typedef {{ id: string; name: string; sha256: string; bytes: number; uploadedAt: string }} AndroidRelease */
/** @typedef {{ appId: string; title: string; enabled: boolean; activeReleaseId: string | null; releases: AndroidRelease[]; revision: number }} AndroidApp */

/** @param {unknown} value @returns {value is string} */
export function isAndroidAppId(value) {
  return typeof value === 'string' && value.length <= 64 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)
}

/** @param {unknown} value @returns {value is string} */
export function isAndroidKeyScope(value) {
  return value === '*' || isAndroidAppId(value)
}

/** @returns {AndroidApp} */
function defaultApp() {
  return {
    appId: defaultAndroidAppId, title: 'Mặc định', enabled: true, activeReleaseId: null, releases: [], revision: 0,
  }
}

/** @param {unknown} value @returns {value is AndroidRelease} */
function isAndroidRelease(value) {
  if (!value || typeof value !== 'object') return false
  const release = /** @type {Record<string, unknown>} */ (value)
  return typeof release.id === 'string' && releaseIdPattern.test(release.id) && typeof release.name === 'string'
    && typeof release.sha256 === 'string' && hashPattern.test(release.sha256)
    && typeof release.bytes === 'number' && Number.isSafeInteger(release.bytes)
    && release.bytes >= 64 && release.bytes <= androidLibraryLimit && typeof release.uploadedAt === 'string'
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

/** @param {string} snapshot @param {AndroidApp[]} apps @param {{ id: string; base64: string }} [asset] */
export async function saveAndroidApps(snapshot, apps, asset) {
  const body = JSON.stringify(apps.filter((app) => app.revision > 0))
  const result = await redis(asset
    ? ['EVAL', saveAppsScript, 2, appsKey, libraryPrefix + asset.id, snapshot, body, asset.base64]
    : ['EVAL', saveAppsScript, 1, appsKey, snapshot, body])
  if (result !== 0 && result !== 1) throw new Error('Invalid Android app write result')
  return result === 1
}

/** @param {Buffer} bytes */
export function isArm64Library(bytes) {
  return bytes.length >= 64 && bytes.length <= androidLibraryLimit
    && bytes.readUInt32BE(0) === 0x7f454c46
    && bytes[4] === 2 && bytes[5] === 1 && bytes[6] === 1
    && bytes.readUInt16LE(16) === 3 && bytes.readUInt16LE(18) === 183
}

/** @param {unknown} encoded */
function decodeLibrary(encoded) {
  if (typeof encoded !== 'string' || encoded.length > Math.ceil(androidLibraryLimit / 3) * 4) return null
  const bytes = Buffer.from(encoded, 'base64')
  return isArm64Library(bytes) && bytes.toString('base64') === encoded ? bytes : null
}

/** @param {unknown} fileName @param {unknown} base64 */
export function prepareAndroidRelease(fileName, base64) {
  if (typeof fileName !== 'string' || fileName.length > 128 || !/^[^\x00-\x1f/\\]+\.so$/i.test(fileName)) return null
  const bytes = decodeLibrary(base64)
  if (!bytes || typeof base64 !== 'string') return null
  return {
    release: {
      id: randomUUID(), name: fileName, sha256: createHash('sha256').update(bytes).digest('hex'),
      bytes: bytes.length, uploadedAt: new Date().toISOString(),
    },
    base64,
  }
}

/** @param {AndroidRelease} release */
export async function readActiveLibrary(release) {
  const base64 = await redis(['GET', libraryPrefix + release.id])
  const bytes = decodeLibrary(base64)
  if (!bytes || typeof base64 !== 'string' || bytes.length !== release.bytes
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
