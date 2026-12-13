import { useState } from 'react'
import type { FormEvent } from 'react'
import { hostedAndroidApi, requestAndroidApps, useAndroidPublisher } from './androidApiClient'
import styles from './AndroidApiPage.module.css'
import fields from './KeyManagementPage.module.css'
import workspace from './AdminWorkspace.module.css'

export function AndroidPublisherAccess({ configured }: { configured: boolean }) {
  const token = useAndroidPublisher((state) => state.token)
  const setToken = useAndroidPublisher((state) => state.setToken)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function unlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const value = draft.trim()
      const result = await requestAndroidApps(value)
      if (!result.authorized) throw new Error('Mã phát hành không hợp lệ.')
      setToken(value)
      setDraft('')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Không xác thực được mã phát hành.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <details className={styles.access}>
      <summary>{token ? 'Quyền phát hành đang mở' : 'Quyền phát hành'}</summary>
      {token ? (
        <button className={workspace.rowAction} type="button" onClick={() => setToken('')}>Khóa phiên phát hành</button>
      ) : configured ? (
        <form className={styles.accessForm} onSubmit={(event) => { void unlock(event) }}>
          <label>Mã phát hành
            <input className={fields.input} type="password" autoComplete="off" minLength={32} required value={draft} onChange={(event) => setDraft(event.target.value)} />
          </label>
          <button className="button button--secondary" type="submit" disabled={busy}>{busy ? 'Đang kiểm tra…' : 'Mở quyền'}</button>
          {error && <p className={fields.error} role="alert">{error}</p>}
        </form>
      ) : (
        <p className={fields.hint}>Thiết lập <code>ANDROID_PUBLISH_TOKEN</code> trên Vercel để quản lý bản mod, file phát hành và key theo bản.</p>
      )}
    </details>
  )
}

export function AndroidHostedLink() {
  return <a className="button button--secondary" href={hostedAndroidApi}>Quản lý API trên Vercel</a>
}
