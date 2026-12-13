// @ts-check
import { androidPublishingConfigured, clearAndroidPublishSession, hasAndroidPublishToken, isAndroidAdminOrigin, newAndroidPublishSession } from '../../server/androidPublisher.js'

/** @param {import('node:http').ServerResponse} response @param {number} status @param {string} error */
function fail(response, status, error) {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json')
  response.end(JSON.stringify({ error }))
}

/** @param {import('node:http').IncomingMessage} request @param {import('node:http').ServerResponse} response */
export default function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store')
  if (request.method !== 'POST' && request.method !== 'DELETE') {
    response.setHeader('Allow', 'POST, DELETE')
    return fail(response, 405, 'Phương thức không được hỗ trợ.')
  }
  if (!isAndroidAdminOrigin(request.headers)) return fail(response, 403, 'Hãy mở trang đăng nhập của ShopWeb.')

  if (request.method === 'POST') {
    if (!androidPublishingConfigured()) return fail(response, 503, 'Chưa cấu hình mã phát hành trên Vercel.')
    if (!hasAndroidPublishToken(request.headers.authorization)) return fail(response, 401, 'Mã phát hành không hợp lệ.')
  }

  response.setHeader('Set-Cookie', request.method === 'POST' ? newAndroidPublishSession() : clearAndroidPublishSession())
  response.statusCode = 204
  response.end()
}
