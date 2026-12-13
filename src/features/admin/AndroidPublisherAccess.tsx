import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router'
import { androidApiOnStaticPages, hostedAndroidApi } from './androidApiClient'
import fields from './KeyManagementPage.module.css'
import workspace from './AdminWorkspace.module.css'

export function AndroidPublisherLoginPage() {
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/admin/android-session', {
        method: 'POST',
        headers: { Authorization: `Bearer ${draft.trim()}` },
        cache: 'no-store',
      })
      if (!response.ok) {
        const body: { error?: string } | null = await response.json().catch(() => null)
        throw new Error(body?.error ?? 'Không đăng nhập được.')
      }
      window.location.replace('/admin/api-android')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Không đăng nhập được.')
      setBusy(false)
    }
  }

  return (
    <div className={workspace.stack}>
      <div className={workspace.pageHeading}><div><h1>Đăng nhập API Android</h1></div></div>
      <section className={workspace.panel}>
        {androidApiOnStaticPages ? <AndroidHostedLink /> : (
          <form className={workspace.dialogForm} onSubmit={(event) => { void submit(event) }}>
            <label>Mã phát hành
              <input className={fields.input} name="publisher-token" type="password" autoComplete="off" minLength={32} required value={draft} onChange={(event) => setDraft(event.target.value)} />
            </label>
            {error && <p className={fields.error} role="alert">{error}</p>}
            <div className={workspace.dialogActions}>
              <Link className="button button--secondary" to="/admin/api-android">Quay lại</Link>
              <button className="button button--primary" type="submit" disabled={busy}>{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</button>
            </div>
          </form>
        )}
      </section>
    </div>
  )
}

export function AndroidHostedLink() {
  return <a className="button button--secondary" href={hostedAndroidApi}>Quản lý API trên Vercel</a>
}
