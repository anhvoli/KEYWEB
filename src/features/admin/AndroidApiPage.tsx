import { Check, Clipboard, Pencil, Plus, Terminal, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router'
import type { FormEvent } from 'react'
import { AdminDialog } from './DeviceDialogs'
import { AndroidHostedLink } from './AndroidPublisherAccess'
import { androidApiOnStaticPages, defaultAndroidAppId, maxAndroidLibraryBytes, requestAndroidApps, useAndroidApps } from './androidApiClient'
import type { AndroidApp, AndroidAppRequest } from './androidApiClient'
import styles from './AndroidApiPage.module.css'
import fields from './KeyManagementPage.module.css'
import workspace from './AdminWorkspace.module.css'

const success = JSON.stringify({ status: 'abc', Lib: '<Base64 của file .so arm64-v8a>', Dias: '30 Days', check: '1' }, null, 2)
const failure = JSON.stringify({ status: 'fail', reason: 'Phiên bản này đang bảo trì' }, null, 2)

function encodeLibrary(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = reader.result
      if (typeof result === 'string' && result.includes(',')) resolve(result.slice(result.indexOf(',') + 1))
      else reject(new Error('Không đọc được file .so.'))
    }
    reader.onerror = () => reject(new Error('Không đọc được file .so.'))
    reader.readAsDataURL(file)
  })
}

function AppEditor({ app, busy, error, onClose, onSave }: {
  app?: AndroidApp; busy: boolean; error: string; onClose: () => void
  onSave: (request: NonNullable<AndroidAppRequest>) => void
}) {
  const [title, setTitle] = useState(app?.title ?? '')
  const [appId, setAppId] = useState(app?.appId ?? '')
  const [enabled, setEnabled] = useState(app?.enabled ?? true)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const settings = { appId: appId.trim(), title: title.trim(), enabled }
    if (app) onSave({ method: 'PATCH', body: { ...settings, operation: 'update', revision: app.revision } })
    else onSave({ method: 'POST', body: settings })
  }

  return (
    <AdminDialog title={app ? 'Cài đặt bản mod' : 'Thêm bản mod'} onClose={onClose} busy={busy}>
      <form className={workspace.dialogForm} onSubmit={submit}>
        <label>Tên bản mod
          <input className={fields.input} value={title} required maxLength={80} onChange={(event) => setTitle(event.target.value)} />
        </label>
        <label>App ID
          <input className={fields.input} value={appId} required maxLength={64} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" placeholder="vi-du-ban-mod" readOnly={Boolean(app)} onChange={(event) => setAppId(event.target.value.toLowerCase())} />
        </label>
        <label className={styles.checkRow}><input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} /> Bật xác thực</label>
        {error && <p role="alert" className={fields.error}>{error}</p>}
        <div className={workspace.dialogActions}>
          <button className="button button--secondary" type="button" onClick={onClose} disabled={busy}>Hủy</button>
          <button className="button button--primary" type="submit" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu bản mod'}</button>
        </div>
      </form>
    </AdminDialog>
  )
}

export function AndroidApiPage() {
  const { data, setData, error: loadError, refresh } = useAndroidApps()
  const [selectedId, setSelectedId] = useState(defaultAndroidAppId)
  const [editor, setEditor] = useState<'create' | AndroidApp | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const [upload, setUpload] = useState<{ appId: string; file: File } | null>(null)
  const app = data?.apps.find(({ appId }) => appId === selectedId) ?? data?.apps[0]
  const canManage = data?.authorized === true
  const path = `/api/auth/${app?.appId ?? 'default'}`
  const url = `${androidApiOnStaticPages ? 'https://keyweb-orcin.vercel.app' : window.location.origin}${path}`
  const curlExample = [
    `curl -sS -X POST "${url}" \\`,
    '  -H "Content-Type: application/x-www-form-urlencoded" \\',
    '  --data-urlencode "uname=KEY_CUA_BAN" \\',
    '  --data-urlencode "cs=UUID_V3_CUA_THIET_BI"',
  ].join('\n')

  async function save(change: NonNullable<AndroidAppRequest>, message: string) {
    setBusy(true)
    setNotice('')
    setError('')
    try {
      const result = await requestAndroidApps(undefined, change)
      setData(result)
      setNotice(message)
      setSelectedId(change.body.appId)
      setEditor(null)
      if (change.method === 'PATCH' && change.body.operation === 'upload') {
        setUpload(null)
        if (fileInput.current) fileInput.current.value = ''
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Không lưu được bản mod.')
    } finally {
      setBusy(false)
    }
  }

  async function uploadLibrary() {
    if (!app || upload?.appId !== app.appId) return
    const { file } = upload
    setError('')
    if (!file.name.toLowerCase().endsWith('.so') || file.size > maxAndroidLibraryBytes) {
      setError('Chọn file .so arm64-v8a, tối đa 3 MiB.')
      return
    }
    setBusy(true)
    try {
      const base64 = await encodeLibrary(file)
      await save({ method: 'PATCH', body: { appId: app.appId, revision: app.revision, operation: 'upload', fileName: file.name, base64 } }, 'Đã tải file .so. Chọn Đặt Active để phát hành.')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Không đọc được file .so.')
      setBusy(false)
    }
  }

  async function signOut() {
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/admin/android-session', { method: 'DELETE', cache: 'no-store' })
      if (!response.ok) throw new Error('Không đăng xuất được.')
      const result = await requestAndroidApps()
      setData(result)
      setNotice('')
      setUpload(null)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Không đăng xuất được.')
    } finally {
      setBusy(false)
    }
  }

  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(url)
      setNotice('Đã sao chép URL API.')
    } catch {
      setError('Bạn có thể sao chép URL trong ví dụ curl.')
    }
  }

  return (
    <div className={workspace.stack}>
      <div className={workspace.pageHeading}>
        <div><h1>API Android</h1><p>Quản lý bản mod, file phát hành và URL xác thực cho Android client.</p></div>
        {androidApiOnStaticPages ? <AndroidHostedLink /> : canManage ? (
          <div className={fields.actions}>
            <button className="button button--primary" type="button" disabled={busy} onClick={() => { setError(''); setEditor('create') }}><Plus size={18} aria-hidden="true" /> Thêm bản mod</button>
            <button className={workspace.rowAction} type="button" disabled={busy} onClick={() => { void signOut() }}>Đăng xuất</button>
          </div>
        ) : data?.publishingConfigured && (
          <Link className="button button--secondary" to="/admin/api-android/dang-nhap">Đăng nhập</Link>
        )}
      </div>

      {!androidApiOnStaticPages && (
        <section className={workspace.panel} aria-labelledby="android-apps">
          <div className={workspace.panelHeader}>
            <h2 id="android-apps">Bản mod</h2>
            <button className={workspace.rowAction} type="button" disabled={busy} onClick={refresh}>Làm mới</button>
          </div>
          {!editor && (error || loadError) && <p role="alert" className={fields.error}>{error || loadError}</p>}
          {notice && <p role="status" className={fields.notice}>{notice}</p>}
          <div className={workspace.tableScroll}>
            <table className={workspace.table}>
              <thead><tr><th scope="col">Bản mod</th><th scope="col">Endpoint</th><th scope="col">Trạng thái</th><th scope="col">File Active</th><th scope="col">Thao tác</th></tr></thead>
              <tbody>
                {data?.apps.map((item) => (
                  <tr key={item.appId}>
                    <td><strong>{item.title}</strong></td>
                    <td><code>/api/auth/{item.appId}</code></td>
                    <td><span className={workspace.status} data-locked={!item.enabled}>{item.enabled ? 'Đang bật' : 'Bảo trì'}</span></td>
                    <td>{item.releases.find(({ id }) => id === item.activeReleaseId)?.name ?? (item.legacyLibrary ? 'File cấu hình mặc định' : 'Chưa có')}</td>
                    <td><div className={fields.actions}>
                      <button className={workspace.rowAction} type="button" aria-pressed={app?.appId === item.appId} onClick={() => { setSelectedId(item.appId); setUpload(null); setError('') }}>Xem</button>
                      {canManage && <button className={workspace.rowAction} type="button" disabled={busy} onClick={() => { setError(''); setEditor(item) }}><Pencil size={14} aria-hidden="true" /> Sửa</button>}
                    </div></td>
                  </tr>
                ))}
                {!data && <tr><td colSpan={5} className={workspace.empty}>{loadError ? 'Danh sách chưa tải được.' : 'Đang tải bản mod…'}</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {!androidApiOnStaticPages && app && (
        <section className={workspace.panel} aria-labelledby="android-library">
          <div className={workspace.panelHeader}><h2 id="android-library">File .so · {app.title}</h2></div>
          {canManage && <form className={styles.upload} onSubmit={(event) => { event.preventDefault(); void uploadLibrary() }}>
            <label>File .so arm64-v8a <span>(tối đa 3 MiB)</span>
              <input key={app.appId} ref={fileInput} className={fields.input} type="file" accept=".so" onChange={(event) => {
                const file = event.target.files?.[0]
                setUpload(file ? { appId: app.appId, file } : null)
              }} />
            </label>
            {upload?.appId === app.appId && <span>{upload.file.name}</span>}
            <button className="button button--secondary" type="submit" disabled={busy || upload?.appId !== app.appId}><Upload size={16} aria-hidden="true" /> Tải lên</button>
          </form>}
          {app.releases.length ? (
            <ul className={styles.releases}>
              {app.releases.map((release) => (
                <li key={release.id}><div><strong>{release.name}</strong><p>{Math.ceil(release.bytes / 1024)} KB · SHA-256 <code>{release.sha256.slice(0, 12)}</code></p></div>
                  {release.id === app.activeReleaseId ? <span className={workspace.status}><Check size={14} aria-hidden="true" /> Active</span>
                    : canManage && <button className={workspace.rowAction} type="button" disabled={busy}
                      onClick={() => { void save({ method: 'PATCH', body: { appId: app.appId, revision: app.revision, operation: 'activate', releaseId: release.id } }, 'Đã đặt file Active.') }}>Đặt Active</button>}
                </li>
              ))}
            </ul>
          ) : <p className={styles.description}>{app.legacyLibrary ? 'Đang dùng file cấu hình mặc định.' : 'Chưa có file .so phát hành.'}</p>}
        </section>
      )}

      <section className={workspace.panel} aria-labelledby="android-endpoint">
        <div className={workspace.panelHeader}>
          <h2 id="android-endpoint"><Terminal size={18} aria-hidden="true" /> Endpoint xác thực</h2>
          <button className={workspace.rowAction} type="button" onClick={() => { void copyUrl() }}><Clipboard size={14} aria-hidden="true" /> Sao chép URL</button>
        </div>
        <div className={styles.endpoint}><strong>POST</strong><code>{path}</code></div>
        <p className={styles.description}>Gửi <code>uname</code> và <code>cs</code> dạng <code>application/x-www-form-urlencoded</code>. <code>/api/auth</code> dùng bản mặc định.</p>
        <pre className={styles.code}><code>{curlExample}</code></pre>
      </section>

      <div className={styles.responses}>
        <section className={workspace.panel} aria-labelledby="android-success">
          <div className={workspace.panelHeader}><h2 id="android-success">Hợp lệ · HTTP 200</h2></div>
          <pre className={styles.code}><code>{success}</code></pre>
        </section>
        <section className={workspace.panel} aria-labelledby="android-failure">
          <div className={workspace.panelHeader}><h2 id="android-failure">Bị từ chối · HTTP 200</h2></div>
          <pre className={styles.code}><code>{failure}</code></pre>
        </section>
      </div>

      {editor && <AppEditor app={editor === 'create' ? undefined : editor} busy={busy} error={error}
        onClose={() => { setEditor(null); setError('') }} onSave={(change) => { void save(change, 'Đã lưu bản mod.') }} />}
    </div>
  )
}
