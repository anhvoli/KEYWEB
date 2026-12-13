import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'

const formContentType = 'application/x-www-form-urlencoded'
const formLimit = 4 * 1024
const libraryLimit = 3 * 1024 * 1024
const dayInMs = 86_400_000
const sha256Pattern = /^[a-f\d]{64}$/i
const uuidV3Pattern = /^[a-f\d]{8}-[a-f\d]{4}-3[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i
const utcTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/

type AuthEnvironment = Record<string, string | undefined>
type License = { cs: string; expiresAt: number }
type AuthSuccess = { status: 'abc'; Lib: string; Dias: string; check: '1' }
type AuthFailure = { status: 'fail'; reason: string }

function reply(body: AuthSuccess | AuthFailure, status = 200) {
  const headers = new Headers({ 'Cache-Control': 'no-store' })
  if (status === 405) headers.set('Allow', 'POST')
  return Response.json(body, { status, headers })
}

function sha256(data: string | Buffer) {
  return createHash('sha256').update(data).digest('hex')
}

async function readLimited(body: ReadableStream<Uint8Array> | null, limit: number) {
  if (!body) return Buffer.alloc(0)

  const reader = body.getReader()
  const chunks: Buffer[] = []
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

async function readCredentials(request: Request) {
  const mediaType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase()
  if (mediaType !== formContentType || Number(request.headers.get('content-length')) > formLimit) return null

  const body = await readLimited(request.body, formLimit)
  const fields = new URLSearchParams(new TextDecoder('utf-8', { fatal: true }).decode(body))
  const [key, ...extraKeys] = fields.getAll('uname')
  const [cs, ...extraDevices] = fields.getAll('cs')

  if (extraKeys.length || extraDevices.length || !key?.trim() || key.length > 256 || !cs || !uuidV3Pattern.test(cs)) return null
  return { key, cs: cs.toLowerCase() }
}

function readLicenses(raw: string | undefined) {
  const parsed: unknown = JSON.parse(raw ?? '[]')
  if (!Array.isArray(parsed)) throw new Error('License configuration must be an array')

  const licenses = new Map<string, License>()
  for (const value of parsed as unknown[]) {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('Invalid license record')
    const { keySha256, cs, expiresAt } = value as Record<string, unknown>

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

async function readLibrary(env: AuthEnvironment, download: typeof fetch) {
  const url = new URL(env.ANDROID_AUTH_LIB_URL ?? '')
  const expectedHash = env.ANDROID_AUTH_LIB_SHA256
  if (url.protocol !== 'https:' || url.username || url.password || !expectedHash || !sha256Pattern.test(expectedHash)) {
    throw new Error('Invalid library configuration')
  }

  const headers = new Headers()
  if (env.ANDROID_AUTH_LIB_TOKEN) headers.set('Authorization', `Bearer ${env.ANDROID_AUTH_LIB_TOKEN}`)
  const artifact = await download(url, { headers, redirect: 'error', signal: AbortSignal.timeout(8000) })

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

export async function authenticateAndroid(request: Request, env: AuthEnvironment, download: typeof fetch = fetch) {
  if (request.method !== 'POST') return reply({ status: 'fail', reason: 'Chỉ hỗ trợ POST.' }, 405)

  let credentials: Awaited<ReturnType<typeof readCredentials>>
  try {
    credentials = await readCredentials(request)
  } catch {
    credentials = null
  }
  if (!credentials) return reply({ status: 'fail', reason: 'Dữ liệu xác thực không hợp lệ.' })

  let license: License | undefined
  try {
    license = readLicenses(env.ANDROID_AUTH_LICENSES_JSON).get(sha256(credentials.key))
  } catch {
    return reply({ status: 'fail', reason: 'Dịch vụ xác thực chưa sẵn sàng.' })
  }

  if (!license) return reply({ status: 'fail', reason: 'Key không hợp lệ.' })
  if (license.expiresAt <= Date.now()) return reply({ status: 'fail', reason: 'Key đã hết hạn.' })
  if (license.cs !== credentials.cs) return reply({ status: 'fail', reason: 'Key không được liên kết với thiết bị này.' })

  try {
    const library = await readLibrary(env, download)
    const remaining = license.expiresAt - Date.now()
    if (remaining <= 0) return reply({ status: 'fail', reason: 'Key đã hết hạn.' })

    const days = Math.ceil(remaining / dayInMs)
    return reply({ status: 'abc', Lib: library, Dias: `${days} ${days === 1 ? 'Day' : 'Days'}`, check: '1' })
  } catch {
    return reply({ status: 'fail', reason: 'Thư viện Android chưa sẵn sàng.' })
  }
}
