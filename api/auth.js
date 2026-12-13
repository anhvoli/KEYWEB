// @ts-check
import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { inlineAndroidLibraryLimit, defaultAndroidAppId, isAndroidAppId, isArm64Library, readActiveLibrary, readAndroidApps, usesLegacyLibrary } from '../server/androidApps.js'

const formContentType = 'application/x-www-form-urlencoded'
const formLimit = 4 * 1024
const dayInMs = 86_400_000
const sha256Pattern = /^[a-f\d]{64}$/i
const uuidV3Pattern = /^[a-f\d]{8}-[a-f\d]{4}-3[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i

/** @typedef {import('node:http').IncomingMessage & { body?: unknown }} AuthRequest */
/** @typedef {import('node:http').ServerResponse} AuthResponse */
/** @typedef {{ key: string; cs: string }} Credentials */
/** @typedef {{ status: 'abc'; Lib: string; Dias: string; check: '1' }} AuthSuccess */
/** @typedef {{ status: 'fail'; reason: string }} AuthFailure */

/** @param {AuthResponse} response @param {AuthSuccess | AuthFailure} body */
function reply(response, body) {
  setJsonHeaders(response)
  response.end(JSON.stringify(body))
}

/** @param {AuthResponse} response */
function setJsonHeaders(response) {
  response.statusCode = 200
  response.setHeader('Content-Type', 'application/json')
  response.setHeader('Cache-Control', 'no-store')
}

/** @param {AuthResponse} response @param {AsyncIterable<string>} library @param {string} duration */
async function streamLibrary(response, library, duration) {
  setJsonHeaders(response)
  async function* jsonChunks() {
    yield '{"status":"abc","Lib":"'
    yield* library
    yield '","Dias":' + JSON.stringify(duration) + ',"check":"1"}'
  }
  await pipeline(Readable.from(jsonChunks()), response)
}

/** @param {string | Buffer} data */
function sha256(data) {
  return createHash('sha256').update(data).digest('hex')
}

/** @param {ReadableStream<Uint8Array> | null} body @param {number} limit */
async function readLimited(body, limit) {
  if (!body) return Buffer.alloc(0)

  const reader = body.getReader()
  /** @type {Buffer[]} */
  const chunks = []
  let size = 0

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) return Buffer.concat(chunks, size)
      size += value.byteLength
      if (size > limit) throw new Error('Payload exceeded the configured limit')
      chunks.push(Buffer.from(value))
    }
  } finally {
    // Cancellation is best effort, including when the stream has already closed.
    void reader.cancel().catch(() => undefined)
    reader.releaseLock()
  }
}

/** @param {unknown} key @param {unknown} cs @returns {Credentials | null} */
function parseCredentials(key, cs) {
  if (typeof key !== 'string' || !key.trim() || key.length > 256 || typeof cs !== 'string' || !uuidV3Pattern.test(cs)) return null
  return { key, cs: cs.toLowerCase() }
}

/** @param {string | Buffer} body */
function parseForm(body) {
  if (Buffer.byteLength(body) > formLimit) return null
  const text = typeof body === 'string' ? body : new TextDecoder('utf-8', { fatal: true }).decode(body)
  const fields = new URLSearchParams(text)
  const keys = fields.getAll('uname')
  const devices = fields.getAll('cs')
  return keys.length === 1 && devices.length === 1 ? parseCredentials(keys[0], devices[0]) : null
}

/** @param {AuthRequest} request */
async function readCredentials(request) {
  const mediaType = request.headers['content-type']?.split(';', 1)[0].trim().toLowerCase()
  if (mediaType !== formContentType || Number(request.headers['content-length']) > formLimit) return null

  const body = request.body
  if (typeof body === 'string' || Buffer.isBuffer(body)) return parseForm(body)

  // Vercel supplies URL-encoded fields as a parsed object. Duplicate fields are arrays.
  if (body !== undefined) {
    if (!body || typeof body !== 'object' || !Object.hasOwn(body, 'uname') || !Object.hasOwn(body, 'cs')) return null
    const fields = /** @type {Record<string, unknown>} */ (body)
    return parseCredentials(fields.uname, fields.cs)
  }

  // A plain Node HTTP server passes the form as a stream.
  /** @type {Buffer[]} */
  const chunks = []
  let size = 0
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    const bytes = Buffer.from(chunk)
    size += bytes.byteLength
    if (size > formLimit) return null
    chunks.push(bytes)
  }
  return parseForm(Buffer.concat(chunks, size))
}

async function readLibrary() {
  const url = new URL(process.env.ANDROID_AUTH_LIB_URL ?? '')
  const expectedHash = process.env.ANDROID_AUTH_LIB_SHA256
  if (url.protocol !== 'https:' || url.username || url.password || !expectedHash || !sha256Pattern.test(expectedHash)) {
    throw new Error('Invalid library configuration')
  }

  const headers = new Headers()
  if (process.env.ANDROID_AUTH_LIB_TOKEN) headers.set('Authorization', `Bearer ${process.env.ANDROID_AUTH_LIB_TOKEN}`)
  const artifact = await fetch(url, { headers, redirect: 'error', signal: AbortSignal.timeout(8000) })

  if (!artifact.ok || Number(artifact.headers.get('content-length')) > inlineAndroidLibraryLimit) {
    void artifact.body?.cancel().catch(() => undefined)
    throw new Error('Library is unavailable or too large')
  }

  const bytes = await readLimited(artifact.body, inlineAndroidLibraryLimit)
  if (!isArm64Library(bytes) || sha256(bytes) !== expectedHash.toLowerCase()) throw new Error('Library failed integrity validation')
  return bytes.toString('base64')
}

/** @param {AuthRequest} request @param {AuthResponse} response */
export default async function handler(request, response) {
  let stage = 'request'
  try {
    if (request.method !== 'POST') return reply(response, { status: 'fail', reason: 'Chỉ hỗ trợ POST.' })

    stage = 'app configuration'
    const url = new URL(request.url ?? '/api/auth', 'https://shopweb.invalid')
    const match = /^\/api\/auth\/([^/]+)\/?$/.exec(url.pathname)
    const parameters = url.searchParams.getAll('__androidAppId')
    const appId = match ? match[1]
      : parameters.length === 0 ? defaultAndroidAppId : parameters.length === 1 ? parameters[0] : null
    const app = isAndroidAppId(appId) ? (await readAndroidApps()).apps.find((item) => item.appId === appId) : null
    if (!app?.enabled) return reply(response, { status: 'fail', reason: 'Phiên bản này đang bảo trì' })

    stage = 'request'
    const credentials = await readCredentials(request)
    if (!credentials) return reply(response, { status: 'fail', reason: 'Dữ liệu xác thực không hợp lệ.' })

    stage = 'license configuration'
    const { bindManagedKeyDevice, keyAppliesToApp, readManagedKeys, readLegacyLicenses } = await import('../server/androidKeys.js')
    const { hasManagedKeyStore } = await import('../server/androidRedis.js')
    const managesKeys = hasManagedKeyStore()
    const configuredLicenses = process.env.ANDROID_AUTH_LICENSES_JSON
    if (!managesKeys && !configuredLicenses) return reply(response, { status: 'fail', reason: 'Chưa cấu hình dữ liệu xác thực Android.' })
    const keySha256 = sha256(credentials.key)
    const licenses = managesKeys ? (await readManagedKeys()).keys : readLegacyLicenses(configuredLicenses ?? '[]')
    let license = licenses.find((item) => item.keySha256 === keySha256 && keyAppliesToApp(item, app.appId))
    if (!license) return reply(response, { status: 'fail', reason: 'Key không hợp lệ.' })
    if (license.expiresAt <= Date.now()) return reply(response, { status: 'fail', reason: 'Key đã hết hạn.' })
    if (license.cs && license.cs !== credentials.cs) return reply(response, { status: 'fail', reason: 'Key đã được sử dụng trên thiết bị khác' })

    stage = 'library'
    const activeRelease = app.releases.find(({ id }) => id === app.activeReleaseId)
    const library = activeRelease ? await readActiveLibrary(activeRelease) : usesLegacyLibrary(app) ? await readLibrary() : null
    if (!library) return reply(response, { status: 'fail', reason: 'Thư viện Android chưa sẵn sàng.' })

    if (!license.cs) {
      stage = 'device binding'
      const boundLicense = await bindManagedKeyDevice(keySha256, app.appId, credentials.cs)
      if (!boundLicense) return reply(response, { status: 'fail', reason: 'Key đã được sử dụng trên thiết bị khác' })
      license = boundLicense
    }

    const remaining = license.expiresAt - Date.now()
    if (remaining <= 0) return reply(response, { status: 'fail', reason: 'Key đã hết hạn.' })

    const days = Math.ceil(remaining / dayInMs)
    const duration = `${days} ${days === 1 ? 'Day' : 'Days'}`
    if (typeof library !== 'string') return await streamLibrary(response, library, duration)
    return reply(response, { status: 'abc', Lib: library, Dias: duration, check: '1' })
  } catch (error) {
    console.error('[android-auth] Request failed.', { stage, type: error instanceof Error ? error.name : 'UnknownError' })
    if (response.headersSent || response.destroyed) return

    const reason = stage === 'request' ? 'Dữ liệu xác thực không hợp lệ.'
      : stage === 'library' ? 'Thư viện Android chưa sẵn sàng.'
      : 'Cấu hình dữ liệu xác thực Android không hợp lệ.'
    return reply(response, { status: 'fail', reason })
  }
}
