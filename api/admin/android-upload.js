// @ts-check
import {
  androidLibraryChunkBytes, finishAndroidUpload, isAndroidAppId, isAndroidLibraryName, isAndroidLibrarySize,
  isAndroidReleaseId, readAndroidApps, readAndroidUpload, startAndroidUpload, writeAndroidUploadPart,
} from '../../server/androidApps.js'
import { canPublishAndroid, isAndroidAdminOrigin } from '../../server/androidPublisher.js'
import { getManagedKeyStoreConfig } from '../../server/androidRedis.js'
import { readJsonBody } from '../../server/readJsonBody.js'

/** @param {import('node:http').ServerResponse} response @param {number} status @param {unknown} result */
function reply(response, status, result) {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json')
  response.setHeader('Cache-Control', 'no-store')
  if (status === 405) response.setHeader('Allow', 'POST')
  response.end(JSON.stringify(result))
}

/** @param {import('node:http').IncomingMessage & { body?: unknown }} request @param {import('node:http').ServerResponse} response */
export default async function handler(request, response) {
  try {
    if (request.method !== 'POST') return reply(response, 405, { error: 'Phương thức không được hỗ trợ.' })
    if (request.headers.origin !== undefined && !isAndroidAdminOrigin(request.headers)) {
      return reply(response, 403, { error: 'Hãy tải file từ trang API Android của ShopWeb.' })
    }
    if (!canPublishAndroid(request.headers)) return reply(response, 401, { error: 'Phiên phát hành chưa mở hoặc đã hết hạn.' })
    if (!getManagedKeyStoreConfig()) return reply(response, 503, { error: 'Chưa kết nối kho lưu trữ Android.' })

    const body = await readJsonBody(request, androidLibraryChunkBytes / 3 * 4 + 8192).catch(() => null)
    if (!body) return reply(response, 400, { error: 'Dữ liệu tải lên không hợp lệ.' })
    if (body.operation === 'start') {
      const { appId, fileName, bytes, revision } = body
      if (!isAndroidAppId(appId) || !isAndroidLibraryName(fileName) || !isAndroidLibrarySize(bytes)) {
        return reply(response, 400, { error: 'Chọn file .so arm64-v8a hợp lệ, tối đa 100 MB.' })
      }
      const { apps } = await readAndroidApps()
      const app = apps.find((item) => item.appId === appId)
      if (!app) return reply(response, 404, { error: 'Không tìm thấy bản mod.' })
      if (app.revision !== revision) return reply(response, 409, { error: 'Bản mod vừa thay đổi. Hãy làm mới rồi tải lại file.' })
      const uploadId = await startAndroidUpload(app, fileName, bytes)
      return reply(response, 201, { uploadId, partBytes: androidLibraryChunkBytes })
    }

    const { uploadId } = body
    if (!isAndroidReleaseId(uploadId)) return reply(response, 400, { error: 'Phiên tải lên không hợp lệ.' })
    const state = await readAndroidUpload(uploadId)
    if (!state) {
      if (body.operation === 'finish') {
        const { apps } = await readAndroidApps()
        if (apps.some((app) => app.releases.some(({ id }) => id === uploadId))) return reply(response, 200, { releaseId: uploadId })
      }
      return reply(response, 409, { error: 'Phiên tải lên đã hết hạn. Hãy tải lại file.' })
    }

    if (body.operation === 'part') {
      const result = await writeAndroidUploadPart(uploadId, state, body.index, body.base64)
      if (result === 'stored') return reply(response, 200, { stored: true })
      if (result === 'invalid') return reply(response, 400, { error: 'Dữ liệu file không đúng định dạng .so arm64-v8a.' })
      return reply(response, 409, { error: 'Phần file không khớp với phiên tải. Hãy tải lại file.' })
    }

    if (body.operation === 'finish') {
      const catalog = await readAndroidApps()
      const app = catalog.apps.find((item) => item.appId === state.upload.appId)
      if (!app || app.revision !== state.upload.revision) {
        return reply(response, 409, { error: 'Bản mod vừa thay đổi. Hãy làm mới rồi tải lại file.' })
      }
      const result = await finishAndroidUpload(uploadId, state, catalog, app)
      if (result === 'stored') return reply(response, 200, { releaseId: uploadId })
      if (result === 'incomplete') return reply(response, 409, { error: 'File chưa tải đủ các phần.' })
      return reply(response, 409, { error: 'Danh sách vừa thay đổi. Hãy thử tải lại file.' })
    }

    return reply(response, 400, { error: 'Thao tác tải lên không hợp lệ.' })
  } catch (error) {
    if (error instanceof Error && error.name === 'RedisCapacityError') {
      return reply(response, 507, { error: 'Kho lưu trữ Android đã hết dung lượng.' })
    }
    console.error('[android-upload] Request failed.', error instanceof Error ? error.name : 'UnknownError')
    if (!response.headersSent && !response.destroyed) return reply(response, 503, { error: 'Không kết nối được kho lưu trữ Android.' })
  }
}
