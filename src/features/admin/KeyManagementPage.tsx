import { ArrowUpRight, Clipboard, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { AdminDialog } from './DeviceDialogs'
import { formatAdminTime } from './adminData'
import { AndroidPublisherAccess } from './AndroidPublisherAccess'
import { defaultAndroidAppId, useAndroidApps, useAndroidPublisher } from './androidApiClient'
import type { AndroidApp } from './androidApiClient'
import styles from './KeyManagementPage.module.css'
import workspace from './AdminWorkspace.module.css'

type ManagedKey = { id: string; label: string; appId: string; cs: string; expiresAt: string; revision: number }
type KeyDraft = { label: string; appId: string; cs: string; expiresAt: string; uname?: string }
type KeyAction = { kind: 'create' } | { kind: 'edit' | 'delete'; key: ManagedKey }
type KeyPayload = KeyDraft | (KeyDraft & { id: string; revision: number }) | { id: string; revision: number }

const hostedManager = 'https://keyweb-orcin.vercel.app/admin/khoa'
const onStaticPages = import.meta.env.BASE_URL !== '/'
const dayMs = 86_400_000
const vietnamOffset = 7 * 3_600_000

async function requestKeys(token: string, method = 'GET', body?: KeyPayload, signal?: AbortSignal) {
  const headers = new Headers()
  if (token) headers.set('Authorization', 'Bearer ' + token)
  if (body) headers.set('Content-Type', 'application/json')
  const response = await fetch('/api/admin/keys', {
    method,
    cache: 'no-store',
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal,
  })
  const result: { keys?: ManagedKey[]; error?: string } | null = await response.json().catch(() => null)
  if (!response.ok || !Array.isArray(result?.keys)) {
    throw new Error(result?.error ?? 'Không gọi được API quản lý key. Hãy mở bản Vercel.')
  }
  return result.keys
}

function localDateInput(date: number) {
  return new Date(date + vietnamOffset).toISOString().slice(0, 16)
}

function KeyEditor({ record, scopes, busy, error, onClose, onSave }: {
  record?: ManagedKey; scopes: AndroidApp[] | null; busy: boolean; error: string; onClose: () => void; onSave: (draft: KeyDraft) => void
}) {
  const originalDate = record ? localDateInput(Date.parse(record.expiresAt)) : ''
  const [label, setLabel] = useState(record?.label ?? '')
  const [appId, setAppId] = useState(record?.appId ?? defaultAndroidAppId)
  const [cs, setCs] = useState(record?.cs ?? '')
  const [uname, setUname] = useState('')
  const [expiry, setExpiry] = useState(originalDate || localDateInput(Date.now() + 30 * dayMs))

  function generateKey() {
    const random = crypto.getRandomValues(new Uint8Array(20))
    setUname(`SW-${Array.from(random, (byte) => byte.toString(16).padStart(2, '0')).join('')}`)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const date = Date.parse(`${expiry}+07:00`)
    if (!Number.isFinite(date)) return
    onSave({
      label, appId, cs: cs.trim(),
      expiresAt: record && expiry === originalDate ? record.expiresAt : new Date(date).toISOString(),
      ...(uname !== '' ? { uname } : {}),
    })
  }

  return (
    <AdminDialog title={record ? 'Sửa key' : 'Thêm key'} onClose={onClose} busy={busy}>
      <form className={workspace.dialogForm} onSubmit={submit}>
        <label>Tên hoặc ghi chú
          <input className={styles.input} value={label} maxLength={80} onChange={(event) => setLabel(event.target.value)} placeholder="Ví dụ: Thiết bị thử nghiệm" />
        </label>
        <div className={styles.keyField}>
          <label htmlFor="key-admin-value">{record ? 'Key mới' : 'Key'}</label>
          <div className={styles.inputRow}>
            <input id="key-admin-value" className={styles.input} value={uname} required={!record} maxLength={256} autoComplete="off" spellCheck={false} onChange={(event) => setUname(event.target.value)} placeholder={record ? 'Để trống để dùng key hiện tại' : 'Nhập hoặc tạo key'} />
            <button className="button button--secondary" type="button" disabled={busy} onClick={generateKey}>Tạo ngẫu nhiên</button>
          </div>
        </div>
        {scopes && <label>Phạm vi key
          <select className={styles.input} value={appId} onChange={(event) => setAppId(event.target.value)}>
            {scopes.map((app) => <option key={app.appId} value={app.appId}>{app.title} ({app.appId})</option>)}
            <option value="*">Dùng chung (*)</option>
          </select>
        </label>}
        <label>UUID v3 của thiết bị
          <input className={styles.input} value={cs} maxLength={36} required={Boolean(record?.cs)} autoComplete="off" spellCheck={false} onChange={(event) => setCs(event.target.value)} placeholder={record?.cs ? 'Giá trị cs do Android client tạo' : 'Có thể để trống'} />
        </label>
        {!record?.cs && <p className={styles.hint}>Nếu để trống, key sẽ liên kết với thiết bị xác thực thành công đầu tiên.</p>}
        {record && uname && <p className={styles.hint}>Khi đổi key, nhập lại UUID mà Android client tạo từ key mới.</p>}
        <label>Hết hạn (giờ Việt Nam)
          <input className={styles.input} type="datetime-local" value={expiry} required onChange={(event) => setExpiry(event.target.value)} />
        </label>
        {error && <p role="alert" className={styles.error}>{error}</p>}
        <div className={workspace.dialogActions}>
          <button className="button button--secondary" type="button" disabled={busy} onClick={onClose}>Hủy</button>
          <button className="button button--primary" type="submit" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu key'}</button>
        </div>
      </form>
    </AdminDialog>
  )
}

export function KeyManagementPage() {
  const token = useAndroidPublisher((state) => state.token)
  const { data: modData } = useAndroidApps()
  const scopes = token && modData?.authorized ? modData.apps : null
  const [keys, setKeys] = useState<ManagedKey[] | null>(null)
  const [action, setAction] = useState<KeyAction | null>(null)
  const [busy, setBusy] = useState(!onStaticPages)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [issuedKey, setIssuedKey] = useState('')

  const loadKeys = useCallback(async (signal?: AbortSignal) => {
    setBusy(true)
    setError('')
    try {
      const records = await requestKeys(token, 'GET', undefined, signal)
      if (!signal?.aborted) setKeys(records)
    } catch (failure) {
      if (!signal?.aborted) {
        setKeys(null)
        setNotice('')
        setIssuedKey('')
        setError(failure instanceof Error ? failure.message : 'Không tải được danh sách key.')
      }
    } finally {
      if (!signal?.aborted) setBusy(false)
    }
  }, [token])

  useEffect(() => {
    if (onStaticPages) return
    const controller = new AbortController()
    void loadKeys(controller.signal)
    return () => controller.abort()
  }, [loadKeys])

  function startAction(next: KeyAction) {
    setError('')
    setAction(next)
  }

  function closeAction() {
    setAction(null)
    setError('')
  }

  async function save(method: 'POST' | 'PATCH' | 'DELETE', body: KeyPayload) {
    if (keys === null) return
    setBusy(true)
    setError('')
    setNotice('')

    try {
      const records = await requestKeys(token, method, body)
      setKeys(records)
      setIssuedKey('uname' in body ? body.uname ?? '' : '')
      setNotice(method === 'POST' ? 'Đã thêm key.' : method === 'PATCH' ? 'Đã cập nhật key.' : 'Đã xóa key.')
      setAction(null)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Không lưu được thay đổi.')
    } finally {
      setBusy(false)
    }
  }

  async function copyIssuedKey() {
    try {
      await navigator.clipboard.writeText(issuedKey)
      setNotice('Đã sao chép key.')
    } catch {
      setNotice('Bạn có thể chọn và sao chép key trong ô bên dưới.')
    }
  }

  return (
    <div className={workspace.stack}>
      <div className={workspace.pageHeading}>
        <div><h1>Quản lý key</h1><p>Tạo key Android, liên kết thiết bị và cập nhật thời hạn sử dụng.</p></div>
        {onStaticPages ? (
          <a className="button button--primary" href={hostedManager}>Quản lý trên Vercel <ArrowUpRight size={16} aria-hidden="true" /></a>
        ) : (
          <button className="button button--primary" type="button" disabled={busy || keys === null} onClick={() => startAction({ kind: 'create' })}>
            <Plus size={18} aria-hidden="true" /> Thêm key
          </button>
        )}
      </div>

      <section className={workspace.panel} aria-labelledby="managed-key-heading">
        <div className={workspace.panelHeader}>
          <div><h2 id="managed-key-heading">Danh sách key</h2>{keys && <p>{keys.length} key trong kho</p>}</div>
          {!onStaticPages && (
            <button className={workspace.rowAction} type="button" disabled={busy} onClick={() => { void loadKeys() }}><RefreshCw size={14} aria-hidden="true" /> Làm mới</button>
          )}
        </div>
        {!onStaticPages && modData?.publishingConfigured && <AndroidPublisherAccess configured />}
        {error && !action && <p role="alert" className={styles.error}>{error}</p>}
        {notice && <p role="status" className={styles.notice}>{notice}</p>}
        {issuedKey && <div className={styles.issued}>
          <code>{issuedKey}</code>
          <button className={workspace.rowAction} type="button" onClick={() => { void copyIssuedKey() }}><Clipboard size={15} aria-hidden="true" /> Sao chép key</button>
          <button className={workspace.rowAction} type="button" onClick={() => setIssuedKey('')}>Ẩn key</button>
        </div>}
        <div className={workspace.tableScroll} role="region" aria-label="Bảng quản lý key" tabIndex={0}>
          <table className={workspace.table}>
            <thead><tr><th scope="col">Tên key</th><th scope="col">Phạm vi</th><th scope="col">UUID thiết bị</th><th scope="col">Hết hạn</th><th scope="col">Trạng thái</th><th scope="col">Thao tác</th></tr></thead>
            <tbody>
              {keys?.length ? keys.map((record) => {
                const expired = Date.parse(record.expiresAt) <= Date.now()
                return <tr key={record.id}>
                  <td><strong>{record.label || 'Key không ghi chú'}</strong></td>
                  <td><code>{record.appId}</code></td>
                  <td>{record.cs ? <code>{record.cs}</code> : 'Chưa liên kết'}</td>
                  <td className={workspace.nowrap}>{formatAdminTime(Date.parse(record.expiresAt))}</td>
                  <td><span className={workspace.status} data-locked={expired}>{expired ? 'Hết hạn' : 'Hiệu lực'}</span></td>
                  <td><div className={styles.actions}>
                    <button className={workspace.rowAction} type="button" disabled={busy} onClick={() => startAction({ kind: 'edit', key: record })}><Pencil size={14} aria-hidden="true" /> Sửa</button>
                    <button className={workspace.rowAction} type="button" disabled={busy} onClick={() => startAction({ kind: 'delete', key: record })}><Trash2 size={14} aria-hidden="true" /> Xóa</button>
                  </div></td>
                </tr>
              }) : <tr><td className={workspace.empty} colSpan={6}>
                {onStaticPages ? 'Danh sách key được quản lý trên Vercel.' : busy ? 'Đang tải danh sách key…' : keys ? 'Chưa có key nào.' : 'Danh sách key chưa tải được.'}
              </td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {action?.kind === 'create' && <KeyEditor scopes={scopes} busy={busy} error={error} onClose={closeAction} onSave={(draft) => { void save('POST', draft) }} />}
      {action?.kind === 'edit' && <KeyEditor key={action.key.id} record={action.key} scopes={scopes} busy={busy} error={error} onClose={closeAction} onSave={(draft) => { void save('PATCH', { ...draft, id: action.key.id, revision: action.key.revision }) }} />}
      {action?.kind === 'delete' && <AdminDialog title="Xóa key" onClose={closeAction} busy={busy}>
        <p className={workspace.dialogIntro}>Key <strong>{action.key.label || 'không ghi chú'}</strong> sẽ mất hiệu lực xác thực Android sau khi xóa.</p>
        {error && <p role="alert" className={styles.error}>{error}</p>}
        <div className={workspace.dialogActions}>
          <button className="button button--secondary" type="button" disabled={busy} onClick={closeAction}>Hủy</button>
          <button className={`button ${workspace.danger}`} type="button" disabled={busy} onClick={() => { void save('DELETE', { id: action.key.id, revision: action.key.revision }) }}>{busy ? 'Đang xóa…' : 'Xóa key'}</button>
        </div>
      </AdminDialog>}
    </div>
  )
}
