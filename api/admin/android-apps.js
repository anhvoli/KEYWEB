// @ts-check
import { inlineAndroidLibraryLimit, isAndroidAppId, prepareAndroidRelease, readAndroidApps, saveAndroidApps, usesLegacyLibrary } from '../../server/androidApps.js'
import { androidPublishingConfigured, canPublishAndroid, isAndroidAdminOrigin } from '../../server/androidPublisher.js'
import { getManagedKeyStoreConfig } from '../../server/androidRedis.js'
import { readJsonBody } from '../../server/readJsonBody.js'

/** @typedef {import('node:http').IncomingMessage & { body?: unknown }} AdminRequest */
/** @typedef {import('node:http').ServerResponse} AdminResponse */
/** @typedef {Awaited<ReturnType<typeof readAndroidApps>>['apps'][number]} AndroidApp */

/** @param {AdminResponse} response @param {number} status @param {unknown} body */
function reply(response, status, body) {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json')
  response.setHeader('Cache-Control', 'no-store')
  if (status === 405) response.setHeader('Allow', 'GET, POST, PATCH')
  response.end(JSON.stringify(body))
}

/** @param {AndroidApp[]} apps @param {boolean} authorized */
function present(apps, authorized) {
  return {
    authorized,
    publishingConfigured: androidPublishingConfigured(),
    apps: apps.map((app) => ({
      ...app,
      releases: (authorized ? app.releases : app.releases.filter(({ id }) => id === app.activeReleaseId))
        .map(({ id, name, bytes, sha256, uploadedAt }) => ({ id, name, bytes, sha256, uploadedAt })),
      legacyLibrary: usesLegacyLibrary(app),
    })),
  }
}

/** @param {unknown} value @returns {value is string} */
function isTitle(value) {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 80
}

/** @param {AdminRequest} request @param {AdminResponse} response */
export default async function handler(request, response) {
  try {
    const { method } = request
    if (method !== 'GET' && method !== 'POST' && method !== 'PATCH') {
      return reply(response, 405, { error: 'Phương thức không được hỗ trợ.' })
    }

    const authorized = canPublishAndroid(request.headers)
    if (method === 'GET') {
      return reply(response, 200, present((await readAndroidApps()).apps, authorized))
    }
    if (request.headers.origin !== undefined && !isAndroidAdminOrigin(request.headers)) {
      return reply(response, 403, { error: 'Hãy thực hiện thao tác từ trang API Android của ShopWeb.' })
    }
    if (!androidPublishingConfigured()) return reply(response, 503, { error: 'Chưa cấu hình ANDROID_PUBLISH_TOKEN.' })
    if (!authorized) return reply(response, 401, { error: 'Mã phát hành không hợp lệ.' })
    if (!getManagedKeyStoreConfig()) return reply(response, 503, { error: 'Chưa kết nối kho lưu trữ Android.' })

    const body = await readJsonBody(request, Math.ceil(inlineAndroidLibraryLimit / 3) * 4 + 8192).catch(() => null)
    if (!body || !isAndroidAppId(body.appId)) return reply(response, 400, { error: 'App ID không hợp lệ.' })
    const { appId, title, enabled, revision, operation, releaseId } = body
    const { snapshot, apps } = await readAndroidApps()
    const existing = apps.find((app) => app.appId === appId)
    if (method === 'POST') {
      if (existing) return reply(response, 409, { error: 'App ID đã tồn tại.' })
      if (!isTitle(title) || typeof enabled !== 'boolean') return reply(response, 400, { error: 'Kiểm tra tên và trạng thái của bản mod.' })
      const next = [...apps, { appId, title: title.trim(), enabled, activeReleaseId: null, releases: [], revision: 1 }]
      if (!await saveAndroidApps(snapshot, next)) return reply(response, 409, { error: 'Danh sách vừa thay đổi. Hãy làm mới và thử lại.' })
      return reply(response, 201, present(next, authorized))
    }

    if (!existing) return reply(response, 404, { error: 'Không tìm thấy bản mod.' })
    if (revision !== existing.revision) return reply(response, 409, { error: 'Bản mod vừa thay đổi. Hãy làm mới và thử lại.' })

    const updated = { ...existing, revision: existing.revision + 1 }
    let asset
    if (operation === 'upload') {
      const file = prepareAndroidRelease(body.fileName, body.base64)
      if (!file) return reply(response, 400, { error: 'Chọn file .so arm64-v8a hợp lệ, tối đa 3 MiB.' })
      updated.releases = [file.release, ...existing.releases]
      asset = { id: file.release.id, base64: file.base64 }
    } else if (operation === 'activate') {
      if (typeof releaseId !== 'string' || !existing.releases.some(({ id }) => id === releaseId)) {
        return reply(response, 400, { error: 'File .so không thuộc bản mod này.' })
      }
      updated.activeReleaseId = releaseId
    } else if (operation === 'update' && isTitle(title) && typeof enabled === 'boolean') {
      updated.title = title.trim()
      updated.enabled = enabled
    } else {
      return reply(response, 400, { error: 'Nội dung cập nhật không hợp lệ.' })
    }

    const next = apps.map((app) => app.appId === appId ? updated : app)
    if (!await saveAndroidApps(snapshot, next, asset)) return reply(response, 409, { error: 'Bản mod vừa thay đổi. Hãy làm mới và thử lại.' })
    return reply(response, 200, present(next, authorized))
  } catch (error) {
    console.error('[android-apps] Request failed.', error instanceof Error ? error.name : 'UnknownError')
    if (!response.headersSent && !response.destroyed) return reply(response, 503, { error: 'Kho lưu trữ Android chưa sẵn sàng.' })
  }
}
