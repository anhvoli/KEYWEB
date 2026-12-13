import { useEffect, useState } from 'react'
import { create } from 'zustand'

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
  | { appId: string; operation: 'upload'; revision: number; fileName: string; base64: string }
  | { appId: string; operation: 'activate'; revision: number; releaseId: string }

export const androidApiOnStaticPages = import.meta.env.BASE_URL !== '/'
export const hostedAndroidApi = 'https://keyweb-orcin.vercel.app/admin/api-android'
export const defaultAndroidAppId = 'default'
export const maxAndroidLibraryBytes = 3 * 1024 * 1024

export const useAndroidPublisher = create<{ token: string; setToken: (token: string) => void }>((set) => ({
  token: '',
  setToken: (token) => set({ token }),
}))

export async function requestAndroidApps(
  token: string, signal?: AbortSignal, change?: { method: 'POST'; body: AppSettings } | { method: 'PATCH'; body: AppChange },
): Promise<AndroidAppsResponse> {
  const headers = new Headers()
  if (token) headers.set('Authorization', `Bearer ${token}`)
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

export type AndroidAppRequest = Parameters<typeof requestAndroidApps>[2]

export function useAndroidApps() {
  const token = useAndroidPublisher((state) => state.token)
  const [data, setData] = useState<AndroidAppsResponse | null>(null)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    if (androidApiOnStaticPages) return
    const controller = new AbortController()
    requestAndroidApps(token, controller.signal).then((result) => {
      if (controller.signal.aborted) return
      setData(result)
      setError('')
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Không tải được danh sách bản mod.')
    })
    return () => controller.abort()
  }, [token, reload])

  return { data, setData, error, refresh: () => setReload((value) => value + 1) }
}
