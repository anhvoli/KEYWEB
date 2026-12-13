// @ts-check
import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'

const formContentType = 'application/x-www-form-urlencoded'
const formLimit = 4 * 1024
const libraryLimit = 3 * 1024 * 1024
const dayInMs = 86_400_000
const sha256Pattern = /^[a-f\d]{64}$/i
const uuidV3Pattern = /^[a-f\d]{8}-[a-f\d]{4}-3[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i
const utcTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/

/** @typedef {import('node:http').IncomingMessage & { body?: unknown }} AuthRequest */
/** @typedef {import('node:http').ServerResponse} AuthResponse */
/** @typedef {{ cs: string; expiresAt: number }} License */
/** @typedef {{ key: string; cs: string }} Credentials */
/** @typedef {{ status: 'abc'; Lib: string; Dias: string; check: '1' }} AuthSuccess */
/** @typedef {{ status: 'fail'; reason: string }} AuthFailure */

/** @param {AuthResponse} response @param {number} status @param {AuthSuccess | AuthFailure} body */
function reply(response, status, body) {
  const json = JSON.stringify(body)
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json')
  response.setHeader('Cache-Control', 'no-store')
  if (status === 405) response.setHeader('Allow', 'POST')
  response.end(json)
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

/** @param {string} raw */
function readLicenses(raw) {
  const parsed = /** @type {unknown} */ (JSON.parse(raw))
  if (!Array.isArray(parsed)) throw new Error('License configuration must be an array')

  /** @type {Map<string, License>} */
  const licenses = new Map()
  for (const value of /** @type {unknown[]} */ (parsed)) {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('Invalid license record')
    const { keySha256, cs, expiresAt } = /** @type {Record<string, unknown>} */ (value)

    if (typeof keySha256 !== 'string' || !sha256Pattern.test(keySha256)
      || typeof cs !== 'string' || !uuidV3Pattern.test(cs)
      || typeof expiresAt !== 'string' || !utcTimestamp.test(expiresAt)) throw new Error('Invalid license fields')

    const hash = keySha256.toLowerCase()
    const expiration = Date.parse(expiresAt)
    if (!Number.isFinite(expiration) || licenses.has(hash)) throw new Error('Invalid expiration or duplicate license')
    licenses.set(hash, { cs: cs.toLowerCase(), expiresAt: expiration })
  }

  return licenses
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

  if (!artifact.ok || Number(artifact.headers.get('content-length')) > libraryLimit) {
    void artifact.body?.cancel().catch(() => undefined)
    throw new Error('Library is unavailable or too large')
  }

  const bytes = await readLimited(artifact.body, libraryLimit)
  const isArm64Library = bytes.length >= 64
    && bytes.readUInt32BE(0) === 0x7f454c46
    && bytes[4] === 2 && bytes[5] === 1 && bytes[6] === 1
    && bytes.readUInt16LE(16) === 3 && bytes.readUInt16LE(18) === 183

  if (!isArm64Library || sha256(bytes) !== expectedHash.toLowerCase()) throw new Error('Library failed integrity validation')
  return bytes.toString('base64')
}

/** @param {AuthRequest} request @param {AuthResponse} response */
export default async function handler(request, response) {
  let stage = 'request'
  try {
    if (request.method !== 'POST') return reply(response, 405, { status: 'fail', reason: 'Chỉ hỗ trợ POST.' })

    const credentials = await readCredentials(request)
    if (!credentials) return reply(response, 200, { status: 'fail', reason: 'Dữ liệu xác thực không hợp lệ.' })

    stage = 'license configuration'
    const configuredLicenses = process.env.ANDROID_AUTH_LICENSES_JSON
    if (!configuredLicenses) return reply(response, 200, { status: 'fail', reason: 'Chưa cấu hình dữ liệu xác thực Android.' })

    const license = readLicenses(configuredLicenses).get(sha256(credentials.key))
    if (!license) return reply(response, 200, { status: 'fail', reason: 'Key không hợp lệ.' })
    if (license.expiresAt <= Date.now()) return reply(response, 200, { status: 'fail', reason: 'Key đã hết hạn.' })
    if (license.cs !== credentials.cs) return reply(response, 200, { status: 'fail', reason: 'Key không được liên kết với thiết bị này.' })

    stage = 'library'
    const library = await readLibrary()
    const remaining = license.expiresAt - Date.now()
    if (remaining <= 0) return reply(response, 200, { status: 'fail', reason: 'Key đã hết hạn.' })

    const days = Math.ceil(remaining / dayInMs)
    return reply(response, 200, { status: 'abc', Lib: library, Dias: `${days} ${days === 1 ? 'Day' : 'Days'}`, check: '1' })
  } catch (error) {
    console.error('[android-auth] Request failed.', { stage, type: error instanceof Error ? error.name : 'UnknownError' })
    if (response.headersSent || response.destroyed) return

    const reason = stage === 'request' ? 'Dữ liệu xác thực không hợp lệ.'
      : stage === 'library' ? 'Thư viện Android chưa sẵn sàng.'
      : 'Cấu hình dữ liệu xác thực Android không hợp lệ.'
    return reply(response, 200, { status: 'fail', reason })
  }
}
