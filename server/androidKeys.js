// @ts-check
import { createHash, randomUUID } from 'node:crypto'
import { defaultAndroidAppId, isAndroidKeyScope } from './androidApps.js'
import { redis } from './androidRedis.js'

const redisKey = 'shopweb:android-licenses:v1'
const hashPattern = /^[a-f\d]{64}$/i
const uuidV3Pattern = /^[a-f\d]{8}-[a-f\d]{4}-3[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i
const utcTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/
const writeSnapshot = `
  if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
  redis.call('SET', KEYS[1], ARGV[2])
  return 1
`

/** @typedef {{ keySha256: string, cs: string, expiresAt: number, appId: string }} License */
/** @typedef {License & { id: string, label: string, revision: number }} ManagedKey */

/** @param {string} key */
export function hashAndroidKey(key) {
  return createHash('sha256').update(key).digest('hex')
}

/** @param {unknown} value @returns {value is string} */
export function isDeviceUuid(value) {
  return typeof value === 'string' && uuidV3Pattern.test(value)
}

/** @param {unknown} value */
export function parseExpiration(value) {
  if (typeof value !== 'string' || !utcTimestamp.test(value)) return null
  const time = Date.parse(value)
  if (!Number.isFinite(time)) return null

  const [whole, fraction = ''] = value.slice(0, -1).split('.')
  return new Date(time).toISOString() === `${whole}.${fraction.padEnd(3, '0')}Z` ? time : null
}

/** @param {string} raw @returns {License[]} */
export function readLegacyLicenses(raw) {
  const parsed = /** @type {unknown} */ (JSON.parse(raw))
  if (!Array.isArray(parsed)) throw new Error('License configuration must be an array')

  const seen = new Set()
  return /** @type {unknown[]} */ (parsed).map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('Invalid license record')
    const { keySha256, cs, expiresAt, appId = defaultAndroidAppId } = /** @type {Record<string, unknown>} */ (item)
    const expiration = parseExpiration(expiresAt)
    if (typeof keySha256 !== 'string' || !hashPattern.test(keySha256) || !isDeviceUuid(cs) || !isAndroidKeyScope(appId) || expiration === null) {
      throw new Error('Invalid license fields')
    }

    const hash = keySha256.toLowerCase()
    if (seen.has(hash)) throw new Error('Duplicate license')
    seen.add(hash)
    return { keySha256: hash, appId, cs: cs.toLowerCase(), expiresAt: expiration }
  })
}

/** @param {unknown} value @returns {value is Omit<ManagedKey, 'appId'> & {appId?: string}} */
function isManagedKey(value) {
  if (!value || typeof value !== 'object') return false
  const key = /** @type {Record<string, unknown>} */ (value)
  return typeof key.id === 'string' && key.id.length > 0
    && typeof key.label === 'string' && typeof key.keySha256 === 'string' && hashPattern.test(key.keySha256)
    && (key.appId === undefined || isAndroidKeyScope(key.appId))
    && (key.cs === '' || isDeviceUuid(key.cs)) && typeof key.expiresAt === 'number' && Number.isFinite(key.expiresAt)
    && typeof key.revision === 'number' && Number.isSafeInteger(key.revision) && key.revision > 0
}

/** @param {unknown} snapshot */
function parseSnapshot(snapshot) {
  if (typeof snapshot !== 'string') throw new Error('Invalid license storage')
  const parsed = /** @type {unknown} */ (JSON.parse(snapshot))
  if (!Array.isArray(parsed) || !parsed.every(isManagedKey)) throw new Error('Invalid stored licenses')
  return { snapshot, keys: parsed.map((key) => ({ ...key, appId: key.appId ?? defaultAndroidAppId })) }
}

export async function readManagedKeys() {
  const current = await redis(['EVAL', "return redis.call('GET', KEYS[1])", 1, redisKey])
  if (current !== null) return parseSnapshot(current)

  const keys = readLegacyLicenses(process.env.ANDROID_AUTH_LICENSES_JSON || '[]').map((record) => ({
    ...record, id: randomUUID(), label: 'Key đã cấu hình', revision: 1,
  }))
  const snapshot = JSON.stringify(keys)
  const created = await redis(['SET', redisKey, snapshot, 'NX'])
  if (created === 'OK') return { snapshot, keys }
  return parseSnapshot(await redis(['EVAL', "return redis.call('GET', KEYS[1])", 1, redisKey]))
}

/** @param {string} snapshot @param {ManagedKey[]} keys */
export async function saveManagedKeys(snapshot, keys) {
  const result = await redis(['EVAL', writeSnapshot, 1, redisKey, snapshot, JSON.stringify(keys)])
  if (result !== 0 && result !== 1) throw new Error('Invalid Redis write result')
  return result === 1
}

/** @param {string} keySha256 @param {string} appId @param {string} cs a validated, normalized device UUID */
export async function bindManagedKeyDevice(keySha256, appId, cs) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { snapshot, keys } = await readManagedKeys()
    const license = keys.find((key) => key.keySha256 === keySha256)
    if (!license || !keyAppliesToApp(license, appId) || license.expiresAt <= Date.now()) return null
    if (license.cs) return license.cs === cs ? license : null

    const bound = { ...license, cs, revision: license.revision + 1 }
    const updated = keys.map((key) => key.id === bound.id ? bound : key)
    if (await saveManagedKeys(snapshot, updated)) return bound
  }

  return null
}

/** @param {License} license @param {string} appId */
export function keyAppliesToApp(license, appId) {
  return license.appId === '*' || license.appId === appId
}
