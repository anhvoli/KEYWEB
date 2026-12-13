// @ts-check
export function hasManagedKeyStore() {
  const { UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN, KV_REST_API_URL, KV_REST_API_TOKEN } = process.env
  return Boolean(UPSTASH_REDIS_REST_URL || UPSTASH_REDIS_REST_TOKEN || KV_REST_API_URL || KV_REST_API_TOKEN)
}

export function getManagedKeyStoreConfig() {
  const { UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN, KV_REST_API_URL, KV_REST_API_TOKEN } = process.env
  if (UPSTASH_REDIS_REST_URL && UPSTASH_REDIS_REST_TOKEN) {
    return { address: UPSTASH_REDIS_REST_URL, token: UPSTASH_REDIS_REST_TOKEN }
  }
  if (KV_REST_API_URL && KV_REST_API_TOKEN) {
    return { address: KV_REST_API_URL, token: KV_REST_API_TOKEN }
  }
  return null
}

/** @param {(string | number)[]} command @returns {Promise<unknown>} */
export async function redis(command) {
  const config = getManagedKeyStoreConfig()
  if (!config) throw new Error('Redis is not configured')
  const { address, token } = config
  const url = new URL(address)
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Invalid Redis URL')

  const response = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(4500),
  })
  if (!response.ok) throw new Error('Redis request failed')

  const payload = /** @type {Record<string, unknown> | null} */ (await response.json())
  if (!payload || !Object.hasOwn(payload, 'result') || payload.error) throw new Error('Redis command failed')
  return payload.result
}
