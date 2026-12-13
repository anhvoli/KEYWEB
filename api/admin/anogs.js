// @ts-check
import { randomUUID } from 'node:crypto'
import { canPublishAndroid, isAndroidAdminOrigin } from '../../server/androidPublisher.js'
import { getManagedKeyStoreConfig, redis } from '../../server/androidRedis.js'
import { readJsonBody } from '../../server/readJsonBody.js'

const catalogKey = 'shopweb:anogs:release-catalog:v1'
const legacyKey = 'shopweb:anogs:release-metadata:v1'
const versionPattern = /^[0-9A-Za-z][0-9A-Za-z.+_-]{0,39}$/
const hashPattern = /^[a-f0-9]{64}$/
const fileNamePattern = /^libanogs(?:[-_][a-z0-9][a-z0-9.+_-]{0,39})?\.so$/i
const maxFileSize = 100_000_000
const replaceCatalog = `
  if (redis.call('GET', KEYS[1]) or '') ~= ARGV[1] then return 0 end
  if ARGV[1] == '' and (redis.call('GET', KEYS[2]) or '') ~= ARGV[2] then return 0 end
  redis.call('SET', KEYS[1], ARGV[3])
  return 1
`

/** @typedef {{ id: string; version: string; fileName: string; size: number | null; sha256: string; note: string; createdAt: string }} ReleaseMetadata */
/** @typedef {{ releases: ReleaseMetadata[]; activeId: string | null; revision: number }} Catalog */

/** @param {import('node:http').ServerResponse} response @param {number} status @param {unknown} data */
function reply(response, status, data) {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json')
  response.setHeader('Cache-Control', 'no-store')
  if (status === 405) response.setHeader('Allow', 'GET, PATCH')
  response.end(JSON.stringify(data))
}

/** @param {unknown} value @returns {value is number} */
function isFileSize(value) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= maxFileSize
}

/** @param {unknown} value @returns {value is string} */
function isFileName(value) {
  return typeof value === 'string' && fileNamePattern.test(value)
}

/** @param {unknown} value @returns {value is ReleaseMetadata} */
function isRelease(value) {
  if (!value || typeof value !== 'object') return false
  const release = /** @type {Record<string, unknown>} */ (value)
  return typeof release.id === 'string' && typeof release.version === 'string' && versionPattern.test(release.version)
    && isFileName(release.fileName) && (release.size === null || isFileSize(release.size))
    && typeof release.sha256 === 'string' && hashPattern.test(release.sha256) && typeof release.note === 'string'
    && typeof release.createdAt === 'string' && Number.isFinite(Date.parse(release.createdAt))
}

/** @param {string} snapshot @returns {Catalog} */
function parseCatalog(snapshot) {
  const data = /** @type {Partial<Catalog> | null} */ (JSON.parse(snapshot))
  if (!data || !Array.isArray(data.releases) || !data.releases.every(isRelease)
    || (data.activeId !== null && !data.releases.some(({ id }) => id === data.activeId))
    || typeof data.revision !== 'number' || !Number.isSafeInteger(data.revision) || data.revision < 0) {
    throw new Error('Invalid Anogs metadata catalog')
  }
  return /** @type {Catalog} */ (data)
}

async function readCatalog() {
  const snapshot = await redis(['GET', catalogKey])
  if (typeof snapshot === 'string') return { snapshot, legacySnapshot: '', catalog: parseCatalog(snapshot) }
  if (snapshot !== null) throw new Error('Invalid Anogs metadata catalog')

  const legacy = await redis(['GET', legacyKey])
  if (legacy === null) {
    /** @type {Catalog} */
    const catalog = { releases: [], activeId: null, revision: 0 }
    return { snapshot: '', legacySnapshot: '', catalog }
  }
  if (typeof legacy !== 'string') throw new Error('Invalid legacy Anogs metadata')
  const record = /** @type {{ version: string; sha256: string; updatedAt: string; revision: number }} */ (JSON.parse(legacy))
  const imported = {
    id: 'legacy', version: record.version, fileName: 'libanogs.so', size: null,
    sha256: record.sha256, note: '', createdAt: record.updatedAt,
  }
  const catalog = parseCatalog(JSON.stringify({ releases: [imported], activeId: null, revision: record.revision }))
  return { snapshot: '', legacySnapshot: legacy, catalog }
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
    if (!getManagedKeyStoreConfig()) return reply(response, 503, { error: 'Chưa kết nối kho metadata Anogs.' })

    const { snapshot, legacySnapshot, catalog } = await readCatalog()
    if (request.method === 'GET') return reply(response, 200, catalog)

    const body = await readJsonBody(request, 8192).catch(() => null)
    if (!body) return reply(response, 400, { error: 'Dữ liệu cập nhật không hợp lệ.' })
    if (body.revision !== catalog.revision) return reply(response, 409, { error: 'Danh sách vừa thay đổi. Hãy làm mới.' })

    /** @type {Catalog} */
    let next
    if (body.operation === 'create') {
      const version = typeof body.version === 'string' ? body.version.trim() : ''
      const sha256 = typeof body.sha256 === 'string' ? body.sha256.trim().toLowerCase() : ''
      const { fileName, size, note } = body
      if (!versionPattern.test(version) || !hashPattern.test(sha256) || !isFileName(fileName)
        || !isFileSize(size) || typeof note !== 'string' || note.length > 500) {
        return reply(response, 400, { error: 'Kiểm tra tên file, phiên bản, kích thước và mã SHA-256.' })
      }
      if (catalog.releases.some((release) => release.version.toLowerCase() === version.toLowerCase())) {
        return reply(response, 409, { error: 'Phiên bản này đã có trong danh sách.' })
      }
      const release = { id: randomUUID(), version, fileName, size, sha256, note: note.trim(), createdAt: new Date().toISOString() }
      next = { ...catalog, releases: [release, ...catalog.releases] }
    } else if (body.operation === 'activate' || body.operation === 'delete') {
      const release = catalog.releases.find(({ id }) => id === body.id)
      if (!release) return reply(response, 404, { error: 'Không tìm thấy bản ghi phiên bản.' })
      if (body.operation === 'activate') {
        next = { ...catalog, activeId: release.id }
      } else {
        if (catalog.activeId === release.id) return reply(response, 409, { error: 'Hãy chọn bản Active khác trước khi xóa bản này.' })
        next = { ...catalog, releases: catalog.releases.filter(({ id }) => id !== release.id) }
      }
    } else {
      return reply(response, 400, { error: 'Thao tác không được hỗ trợ.' })
    }

    next.revision += 1
    const saved = await redis(['EVAL', replaceCatalog, 2, catalogKey, legacyKey, snapshot, legacySnapshot, JSON.stringify(next)])
    if (saved === 0) return reply(response, 409, { error: 'Danh sách vừa thay đổi. Hãy làm mới.' })
    if (saved !== 1) throw new Error('Invalid metadata write result')
    return reply(response, 200, next)
  } catch (error) {
    console.error('[anogs-metadata] Request failed.', error instanceof Error ? error.name : 'UnknownError')
    if (!response.headersSent && !response.destroyed) return reply(response, 503, { error: 'Kho metadata Anogs chưa sẵn sàng.' })
  }
}
