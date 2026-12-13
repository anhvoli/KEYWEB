// @ts-check
import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

const sessionName = '__Host-shopweb-android'
const sessionAge = 7 * 24 * 60 * 60
const sessionFormat = /^(\d{1,12})\.([a-zA-Z0-9_-]{43})$/

/** @param {string} first @param {string} second */
function matches(first, second) {
  const digest = (/** @type {string} */ value) => createHash('sha256').update(value).digest()
  return timingSafeEqual(digest(first), digest(second))
}

export function androidPublishingConfigured() {
  return (process.env.ANDROID_PUBLISH_TOKEN?.length ?? 0) >= 32
}

/** @param {string | undefined} authorization */
export function hasAndroidPublishToken(authorization) {
  const token = process.env.ANDROID_PUBLISH_TOKEN
  return Boolean(token && token.length >= 32 && authorization?.startsWith('Bearer ')
    && matches(authorization.slice(7), token))
}

/** @param {string} expiresAt @param {string} token */
function signSession(expiresAt, token) {
  return createHmac('sha256', token).update('shopweb:android-publish:' + expiresAt).digest('base64url')
}

/** @param {import('node:http').IncomingHttpHeaders} headers */
export function canPublishAndroid(headers) {
  if (hasAndroidPublishToken(headers.authorization)) return true

  const token = process.env.ANDROID_PUBLISH_TOKEN
  if (!token || token.length < 32 || !headers.cookie) return false
  const prefix = sessionName + '='
  const entry = headers.cookie.split(';').map((cookie) => cookie.trim()).find((cookie) => cookie.startsWith(prefix))
  const session = entry ? sessionFormat.exec(entry.slice(prefix.length)) : null
  return Boolean(session && Number(session[1]) > Math.floor(Date.now() / 1000)
    && matches(session[2], signSession(session[1], token)))
}

/** @param {string} value @param {number} maxAge */
function sessionCookie(value, maxAge) {
  return `${sessionName}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`
}

export function newAndroidPublishSession() {
  const token = process.env.ANDROID_PUBLISH_TOKEN
  if (!token || token.length < 32) throw new Error('Android publishing is not configured')
  const expiresAt = String(Math.floor(Date.now() / 1000) + sessionAge)
  return sessionCookie(expiresAt + '.' + signSession(expiresAt, token), sessionAge)
}

export function clearAndroidPublishSession() {
  return sessionCookie('', 0)
}

/** @param {import('node:http').IncomingHttpHeaders} headers */
export function isAndroidAdminOrigin({ host, origin }) {
  return Boolean(host && origin === `https://${host}`)
}
