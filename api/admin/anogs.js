// @ts-check
import { canPublishAndroid, isAndroidAdminOrigin } from '../../server/androidPublisher.js'
import { getManagedKeyStoreConfig, redis } from '../../server/androidRedis.js'
import { readJsonBody } from '../../server/readJsonBody.js'

const metadataKey = 'shopweb:anogs:release-metadata:v1'
const versionPattern = /^[0-9A-Za-z][0-9A-Za-z.+_-]{0,39}$/
const hashPattern = /^[a-f0-9]{64}$/
const replaceMetadata = `
  if (redis.call('GET', KEYS[1]) or '') ~= ARGV[1] then return 0 end
  redis.call('SET', KEYS[1], ARGV[2])
  return 1
`

/** @typedef {{ version: string; sha256: string; updatedAt: string; revision: number }} ReleaseMetadata */

/** @param {import('node:http').ServerResponse} response @param {number} status @param {unknown} data */
function reply(response, status, data) {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json')
  response.setHeader('Cache-Control', 'no-store')
  if (status === 405) response.setHeader('Allow', 'GET, PATCH')
  response.end(JSON.stringify(data))
}

async function readMetadata() {
  const snapshot = await redis(['GET', metadataKey])
  if (snapshot === null) return { snapshot: '', release: null }
  if (typeof snapshot !== 'string') throw new Error('Invalid stored metadata')

  const release = /** @type {ReleaseMetadata | null} */ (JSON.parse(snapshot))
  if (!release || typeof release.version !== 'string' || !versionPattern.test(release.version)
    || typeof release.sha256 !== 'string' || !hashPattern.test(release.sha256)
    || typeof release.updatedAt !== 'string' || !Number.isFinite(Date.parse(release.updatedAt))
    || !Number.isSafeInteger(release.revision) || release.revision <= 0) {
    throw new Error('Invalid Anogs metadata')
  }
  return { snapshot, release }
}

/** @param {import('node:http').IncomingMessage & { body?: unknown }} request @param {import('node:http').ServerResponse} response */
export default async function handler(request, response) {
  try {
    if (request.method !== 'GET' && request.method !== 'PATCH') {
      return reply(response, 405, { error: 'Phương thức không được hỗ trợ.' })
    }

    if (request.method === 'PATCH' && request.headers.origin !== undefined && !isAndroidAdminOrigin(request.headers)) {
      return reply(response, 403, { error: 'Hãy cập nhật từ trang quản trị Anogs của ShopWeb.' })
    }
    if (!canPublishAndroid(request.headers)) return reply(response, 401, { error: 'Cần phiên quản trị đang mở.' })
    if (!getManagedKeyStoreConfig()) return reply(response, 503, { error: 'Chưa kết nối kho lưu trữ Android.' })

    const { snapshot, release } = await readMetadata()
    if (request.method === 'GET') return reply(response, 200, { release })

    const body = await readJsonBody(request, 2048).catch(() => null)
    const version = typeof body?.version === 'string' ? body.version.trim() : ''
    const sha256 = typeof body?.sha256 === 'string' ? body.sha256.trim().toLowerCase() : ''
    if (!versionPattern.test(version) || !hashPattern.test(sha256)) {
      return reply(response, 400, { error: 'Nhập phiên bản và mã SHA-256 gồm 64 ký tự hex.' })
    }

    const revision = release?.revision ?? 0
    if (body?.revision !== revision) return reply(response, 409, { error: 'Thông tin vừa thay đổi. Hãy làm mới.' })
    const next = { version, sha256, revision: revision + 1, updatedAt: new Date().toISOString() }
    const saved = await redis(['EVAL', replaceMetadata, 1, metadataKey, snapshot, JSON.stringify(next)])
    if (saved === 0) return reply(response, 409, { error: 'Thông tin vừa thay đổi. Hãy làm mới.' })
    if (saved !== 1) throw new Error('Invalid metadata write result')
    return reply(response, 200, { release: next })
  } catch (error) {
    console.error('[anogs-metadata] Request failed.', error instanceof Error ? error.name : 'UnknownError')
    if (!response.headersSent && !response.destroyed) return reply(response, 503, { error: 'Kho metadata Anogs chưa sẵn sàng.' })
  }
}
