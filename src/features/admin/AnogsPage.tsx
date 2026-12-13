import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { androidApiOnStaticPages } from './androidApiClient'
import { formatAdminTime } from './adminData'
import fields from './KeyManagementPage.module.css'
import workspace from './AdminWorkspace.module.css'

type ReleaseMetadata = { version: string; sha256: string; updatedAt: string; revision: number }

async function requestMetadata(signal?: AbortSignal, body?: { version: string; sha256: string; revision: number }) {
  const response = await fetch('/api/admin/anogs', {
    method: body ? 'PATCH' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    signal,
  })
  const result: { release?: ReleaseMetadata | null; error?: string } | null = await response.json().catch(() => null)
  if (!response.ok || result?.release === undefined) throw new Error(result?.error ?? 'Không tải được thông tin Anogs.')
  return result.release
}

export function AnogsPage() {
  const [release, setRelease] = useState<ReleaseMetadata | null>(null)
  const [version, setVersion] = useState('')
  const [sha256, setSha256] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    if (androidApiOnStaticPages) return
    const controller = new AbortController()
    requestMetadata(controller.signal).then((result) => {
      if (controller.signal.aborted) return
      setRelease(result)
      setVersion(result?.version ?? '')
      setSha256(result?.sha256 ?? '')
      setError('')
      setReady(true)
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Không tải được thông tin Anogs.')
    })
    return () => controller.abort()
  }, [reload])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = await requestMetadata(undefined, {
        version: version.trim(), sha256: sha256.trim(), revision: release?.revision ?? 0,
      })
      setRelease(result)
      setVersion(result?.version ?? '')
      setSha256(result?.sha256 ?? '')
      setNotice('Đã lưu thông tin phiên bản.')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Không lưu được thông tin Anogs.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={workspace.stack}>
      <div className={workspace.pageHeading}>
        <div><h1>Anogs</h1><p>Quản lý phiên bản và mã SHA-256 của thư viện Android.</p></div>
        {androidApiOnStaticPages && (
          <a className="button button--secondary" href="https://shop.anhvoli.id.vn/admin/anogs">Quản lý trên Vercel</a>
        )}
      </div>
      {!androidApiOnStaticPages && (
        <section className={workspace.panel} aria-labelledby="anogs-metadata">
          <div className={workspace.panelHeader}>
            <h2 id="anogs-metadata">Thông tin phiên bản</h2>
            <button className={workspace.rowAction} type="button" disabled={busy} onClick={() => {
              setReady(false)
              setError('')
              setNotice('')
              setReload((count) => count + 1)
            }}>Làm mới</button>
          </div>
          {error && <p className={fields.error} role="alert">{error}</p>}
          {notice && <p className={fields.notice} role="status">{notice}</p>}
          {ready ? (
            <form className={workspace.dialogForm} onSubmit={(event) => { void save(event) }}>
              <label>Phiên bản
                <input className={fields.input} value={version} maxLength={40} required placeholder="1.0.0" onChange={(event) => setVersion(event.target.value)} />
              </label>
              <label>Mã SHA-256
                <input className={fields.input} value={sha256} minLength={64} maxLength={64} pattern="[a-fA-F0-9]{64}" required spellCheck={false} autoComplete="off" onChange={(event) => setSha256(event.target.value)} />
              </label>
              {release && <p className={fields.hint}>Cập nhật {formatAdminTime(Date.parse(release.updatedAt))}</p>}
              <div className={workspace.dialogActions}>
                <button className="button button--primary" type="submit" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu thông tin'}</button>
              </div>
            </form>
          ) : !error && <p className={workspace.empty}>Đang tải thông tin phiên bản…</p>}
        </section>
      )}
    </div>
  )
}
