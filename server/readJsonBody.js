// @ts-check
import { Buffer } from 'node:buffer'

/** @param {import('node:http').IncomingMessage & { body?: unknown }} request @param {number} maxBodyBytes */
export async function readJsonBody(request, maxBodyBytes) {
  const type = request.headers['content-type']?.split(';', 1)[0].trim().toLowerCase()
  if (type !== 'application/json' || Number(request.headers['content-length']) > maxBodyBytes) return null

  /** @type {unknown} */
  let body = request.body
  if (body === undefined) {
    /** @type {Buffer[]} */
    const chunks = []
    let size = 0
    for await (const chunk of request.iterator({ destroyOnReturn: false })) {
      const bytes = Buffer.from(chunk)
      size += bytes.byteLength
      if (size > maxBodyBytes) return null
      chunks.push(bytes)
    }
    body = Buffer.concat(chunks, size)
  }

  if (typeof body === 'string' || Buffer.isBuffer(body)) {
    if (Buffer.byteLength(body) > maxBodyBytes) return null
    body = JSON.parse(body.toString())
  }

  return body && typeof body === 'object' && !Array.isArray(body)
    ? /** @type {Record<string, unknown>} */ (body) : null
}
