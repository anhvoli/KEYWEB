import { useEffect, useState } from 'react'

export type AndroidRelease = { id: string; name: string; sha256: string; bytes: number; uploadedAt: string }
export type AndroidApp = {
  appId: string
  title: string
  enabled: boolean
  activeReleaseId: string | null
  releases: AndroidRelease[]
  revision: number
  legacyLibrary: boolean
}

type AndroidAppsResponse = { apps: AndroidApp[]; authorized: boolean; publishingConfigured: boolean }
type AppSettings = { appId: string; title: string; enabled: boolean }
type AppChange =
  | (AppSettings & { operation: 'update'; revision: number })
  | { appId: string; operation: 'activate'; revision: number; releaseId: string }

export const androidApiOnStaticPages = import.meta.env.BASE_URL !== '/'
export const hostedAndroidApi = 'https://keyweb-orcin.vercel.app/admin/api-android'
export const defaultAndroidAppId = 'default'
const maxAndroidLibraryBytes = 100_000_000

export async function requestAndroidApps(
  signal?: AbortSignal, change?: { method: 'POST'; body: AppSettings } | { method: 'PATCH'; body: AppChange },
): Promise<AndroidAppsResponse> {
  const headers = new Headers()
  if (change) headers.set('Content-Type', 'application/json')
  const response = await fetch('/api/admin/android-apps', {
    method: change?.method ?? 'GET',
    cache: 'no-store',
    headers,
    body: change ? JSON.stringify(change.body) : undefined,
    signal,
  })
  const data: (Partial<AndroidAppsResponse> & { error?: string }) | null = await response.json().catch(() => null)
  if (!response.ok || !data || !Array.isArray(data.apps)) {
    throw new Error(data?.error ?? 'Không tải được danh sách bản mod.')
  }
  return { apps: data.apps, authorized: data.authorized === true, publishingConfigured: data.publishingConfigured === true }
}

type UploadCommand =
  | { operation: 'start'; appId: string; revision: number; fileName: string; bytes: number }
  | { operation: 'part'; uploadId: string; index: number; base64: string }
  | { operation: 'finish'; uploadId: string }

type UploadResult = { uploadId?: string; partBytes?: number; releaseId?: string; error?: string }

async function sendUpload(command: UploadCommand): Promise<UploadResult> {
  const response = await fetch('/api/admin/android-upload', {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
  })
  const result: UploadResult | null = await response.json().catch(() => null)
  if (!response.ok || !result) throw new Error(result?.error ?? 'Không tải được file .so.')
  return result
}

function encodePart(part: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = reader.result
      if (typeof result === 'string' && result.includes(',')) resolve(result.slice(result.indexOf(',') + 1))
      else reject(new Error('Không đọc được file .so.'))
    }
    reader.onerror = () => reject(new Error('Không đọc được file .so.'))
    reader.readAsDataURL(part)
  })
}

export async function uploadAndroidLibrary(app: AndroidApp, file: File, onProgress: (percent: number) => void) {
  if (!file.name.toLowerCase().endsWith('.so') || file.size < 64 || file.size > maxAndroidLibraryBytes) {
    throw new Error('Chọn file .so arm64-v8a hợp lệ, tối đa 100 MB.')
  }

  const { uploadId, partBytes } = await sendUpload({
    operation: 'start', appId: app.appId, revision: app.revision, fileName: file.name, bytes: file.size,
  })
  if (!uploadId || typeof partBytes !== 'number' || !Number.isSafeInteger(partBytes) || partBytes <= 0) {
    throw new Error('Không mở được phiên tải file .so.')
  }

  for (let offset = 0, index = 0; offset < file.size; offset += partBytes, index += 1) {
    const end = Math.min(file.size, offset + partBytes)
    const base64 = await encodePart(file.slice(offset, end))
    await sendUpload({ operation: 'part', uploadId, index, base64 })
    onProgress(Math.floor(end * 100 / file.size))
  }

  const result = await sendUpload({ operation: 'finish', uploadId })
  if (result.releaseId !== uploadId) throw new Error('Không hoàn tất được file .so.')
}

export type AndroidAppRequest = Parameters<typeof requestAndroidApps>[1]

export function useAndroidApps() {
  const [data, setData] = useState<AndroidAppsResponse | null>(null)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    if (androidApiOnStaticPages) return
    const controller = new AbortController()
    requestAndroidApps(controller.signal).then((result) => {
      if (controller.signal.aborted) return
      setData(result)
      setError('')
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Không tải được danh sách bản mod.')
    })
    return () => controller.abort()
  }, [reload])

  return { data, setData, error, refresh: () => setReload((value) => value + 1) }
}
