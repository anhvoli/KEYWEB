// @ts-check
import { createHash, timingSafeEqual } from 'node:crypto'

export function androidPublishingConfigured() {
  return (process.env.ANDROID_PUBLISH_TOKEN?.length ?? 0) >= 32
}

/** @param {string | undefined} authorization */
export function canPublishAndroid(authorization) {
  const token = process.env.ANDROID_PUBLISH_TOKEN
  if (!token || token.length < 32 || !authorization?.startsWith('Bearer ')) return false
  const supplied = createHash('sha256').update(authorization.slice(7)).digest()
  const expected = createHash('sha256').update(token).digest()
  return timingSafeEqual(supplied, expected)
}
