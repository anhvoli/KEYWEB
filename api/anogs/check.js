// @ts-check
import { readCatalog } from '../../server/anogsCatalog.js'

const unavailable = { status: 'error', message: 'Chưa cấu hình hoặc đang bảo trì' }

/** @param {import('node:http').ServerResponse} response @param {number} status @param {unknown} body */
function reply(response, status, body) {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json')
  response.setHeader('Cache-Control', 'no-store')
  if (status === 405) response.setHeader('Allow', 'GET')
  response.end(JSON.stringify(body))
}

/** @param {import('node:http').IncomingMessage} request @param {import('node:http').ServerResponse} response */
export default async function handler(request, response) {
  try {
    if (request.method !== 'GET') return reply(response, 405, { status: 'error', message: 'Chỉ hỗ trợ GET' })

    const { catalog } = await readCatalog()
    const active = catalog.releases.find(({ id }) => id === catalog.activeId)
    if (!active) return reply(response, 200, unavailable)

    return reply(response, 200, {
      status: 'error',
      message: 'Bản ghi Active chưa có file trên kho phát hành',
      version: active.version,
      file_url: null,
      sha256: active.sha256,
    })
  } catch (error) {
    console.error('[anogs-check] Metadata read failed.', error instanceof Error ? error.name : 'UnknownError')
    if (!response.headersSent && !response.destroyed) return reply(response, 200, unavailable)
  }
}
