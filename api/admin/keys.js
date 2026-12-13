// @ts-check
import { randomUUID } from 'node:crypto'
import { hashAndroidKey, isDeviceUuid, parseExpiration, readManagedKeys, saveManagedKeys } from '../../server/androidKeys.js'
import { defaultAndroidAppId, isAndroidKeyScope, readAndroidApps } from '../../server/androidApps.js'
import { canPublishAndroid } from '../../server/androidPublisher.js'
import { getManagedKeyStoreConfig } from '../../server/androidRedis.js'
import { readJsonBody } from '../../server/readJsonBody.js'

const maxBodyBytes = 8 * 1024
const methods = ['GET', 'POST', 'PATCH', 'DELETE']

/** @typedef {import('node:http').IncomingMessage & { body?: unknown }} AdminRequest */
/** @typedef {import('node:http').ServerResponse} AdminResponse */
/** @typedef {Awaited<ReturnType<typeof readManagedKeys>>['keys'][number]} ManagedKey */

/** @param {AdminResponse} response @param {number} status @param {unknown} body */
function reply(response, status, body) {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json')
  response.setHeader('Cache-Control', 'no-store')
  if (status === 405) response.setHeader('Allow', methods.join(', '))
  response.end(JSON.stringify(body))
}

/** @param {ManagedKey[]} keys */
function present(keys) {
  return keys.map(({ id, label, appId, cs, expiresAt, revision }) => ({
    id, label, appId, cs, expiresAt: new Date(expiresAt).toISOString(), revision,
  }))
}

/** @param {Record<string, unknown>} body @param {ManagedKey | undefined} existing */
function makeKey(body, existing) {
  const { label, cs = '', expiresAt, uname, appId = existing?.appId ?? defaultAndroidAppId } = body
  if (!isAndroidKeyScope(appId)) return null
  const expiration = parseExpiration(expiresAt)
  if (typeof label !== 'string' || label.trim().length > 80 || typeof cs !== 'string' || expiration === null) return null
  const device = cs.trim()
  if (device === '' ? existing?.cs : !isDeviceUuid(device)) return null
  if (uname !== undefined && (typeof uname !== 'string' || !uname.trim() || uname.length > 256)) return null

  const keySha256 = typeof uname === 'string' ? hashAndroidKey(uname) : existing?.keySha256
  if (!keySha256) return null
  return {
    id: existing?.id ?? randomUUID(), keySha256, appId, label: label.trim(), cs: device.toLowerCase(), expiresAt: expiration,
    revision: (existing?.revision ?? 0) + 1,
  }
}

/** @param {AdminRequest} request @param {AdminResponse} response */
export default async function handler(request, response) {
  try {
    const method = request.method ?? ''
    if (!methods.includes(method)) return reply(response, 405, { error: 'Phương thức không được hỗ trợ.' })

    const { origin, host } = request.headers
    if (method !== 'GET' && origin !== undefined && (!host || origin !== `https://${host}`)) {
      return reply(response, 403, { error: 'Hãy thực hiện thao tác từ trang Quản lý key trên Vercel.' })
    }
    if (!getManagedKeyStoreConfig()) {
      return reply(response, 503, { error: 'Chưa kết nối kho lưu trữ key trên Vercel.' })
    }

    const publisher = canPublishAndroid(request.headers.authorization)
    /** @param {ManagedKey[]} keys */
    const visibleKeys = (keys) => present(publisher ? keys : keys.filter(({ appId }) => appId === defaultAndroidAppId))
    if (method === 'GET') return reply(response, 200, { keys: visibleKeys((await readManagedKeys()).keys) })

    const body = await readJsonBody(request, maxBodyBytes).catch(() => null)
    if (!body) return reply(response, 400, { error: 'Dữ liệu yêu cầu không hợp lệ.' })

    const { snapshot, keys } = await readManagedKeys()
    const existing = method === 'POST' ? undefined : keys.find(({ id }) => id === body.id)
    if (method !== 'POST' && !existing) return reply(response, 404, { error: 'Không tìm thấy key.' })
    if (existing && existing.appId !== defaultAndroidAppId && !publisher) {
      return reply(response, 403, { error: 'Cần mã phát hành để quản lý key của bản mod này.' })
    }
    if (existing && body.revision !== existing.revision) {
      return reply(response, 409, { error: 'Key đã được cập nhật. Hãy làm mới danh sách.' })
    }

    const others = keys.filter(({ id }) => id !== existing?.id)
    let next = others
    if (method !== 'DELETE') {
      const record = makeKey(body, existing)
      if (!record) return reply(response, 400, { error: 'Kiểm tra lại key, UUID v3 của thiết bị và ngày hết hạn.' })
      if (record.appId !== defaultAndroidAppId) {
        if (!publisher) return reply(response, 403, { error: 'Cần mã phát hành để cấp key cho phạm vi này.' })
        if (record.appId !== '*' && !(await readAndroidApps()).apps.some(({ appId }) => appId === record.appId)) {
          return reply(response, 400, { error: 'Không tìm thấy bản mod cho key này.' })
        }
      }
      if (others.some(({ keySha256 }) => keySha256 === record.keySha256)) {
        return reply(response, 409, { error: 'Key này đã tồn tại.' })
      }
      next = existing ? keys.map((key) => key.id === existing.id ? record : key) : [record, ...keys]
    }

    if (!await saveManagedKeys(snapshot, next)) {
      return reply(response, 409, { error: 'Danh sách vừa thay đổi. Hãy làm mới và thử lại.' })
    }
    return reply(response, method === 'POST' ? 201 : 200, { keys: visibleKeys(next) })
  } catch (error) {
    console.error('[android-admin] Key operation failed.', error instanceof Error ? error.name : 'UnknownError')
    if (!response.headersSent && !response.destroyed) return reply(response, 503, { error: 'Kho lưu trữ key chưa sẵn sàng.' })
  }
}
