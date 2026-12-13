// @ts-check
import { redis } from './androidRedis.js'

export const catalogKey = 'shopweb:anogs:release-catalog:v1'
export const legacyKey = 'shopweb:anogs:release-metadata:v1'
export const versionPattern = /^[0-9A-Za-z][0-9A-Za-z.+_-]{0,39}$/
export const hashPattern = /^[a-f0-9]{64}$/
const maxFileSize = 100_000_000

/** @typedef {{ id: string; version: string; fileName: string; size: number | null; sha256: string; note: string; createdAt: string }} ReleaseMetadata */
/** @typedef {{ releases: ReleaseMetadata[]; activeId: string | null; revision: number }} Catalog */

/** @param {unknown} value @returns {value is number} */
export function isFileSize(value) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= maxFileSize
}

/** @param {unknown} value @returns {value is string} */
export function isFileName(value) {
  return typeof value === 'string' && value.length <= 255 && value.trim().length > 0
    && value !== '.' && value !== '..' && !/[\x00-\x1f\x7f/\\]/.test(value)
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

export async function readCatalog() {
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
