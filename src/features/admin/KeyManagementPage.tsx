import { ArrowUpRight, Clipboard, KeyRound, LogOut, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { AdminDialog } from './DeviceDialogs'
import { formatAdminTime } from './adminData'
import styles from './KeyManagementPage.module.css'
import workspace from './AdminWorkspace.module.css'

type ManagedKey = { id: string; label: string; cs: string; expiresAt: string; revision: number }
type KeyDraft = { label: string; cs: string; expiresAt: string; uname?: string }
type KeyAction = { kind: 'authenticate'; next: 'list' | 'create' } | { kind: 'create' } | { kind: 'edit' | 'delete'; key: ManagedKey }
type Connection = { token: string; keys: ManagedKey[] }
type KeyPayload = KeyDraft | (KeyDraft & { id: string; revision: number }) | { id: string; revision: number }

const hostedManager = 'https://keyweb-orcin.vercel.app/admin/khoa'
const dayMs = 86_400_000
const vietnamOffset = 7 * 3_600_000

async function requestKeys(token: string, method = 'GET', body?: KeyPayload) {
  const response = await fetch('/api/admin/keys', {
    method,
    cache: 'no-store',
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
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

function KeyEditor({ record, busy, error, onClose, onSave }: {
  record?: ManagedKey; busy: boolean; error: string; onClose: () => void; onSave: (draft: KeyDraft) => void
}) {
  const originalDate = record ? localDateInput(Date.parse(record.expiresAt)) : ''
  const [label, setLabel] = useState(record?.label ?? '')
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
      label, cs: cs.trim(),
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
        <label>UUID v3 của thiết bị
          <input className={styles.input} value={cs} maxLength={36} required autoComplete="off" spellCheck={false} onChange={(event) => setCs(event.target.value)} placeholder="Giá trị cs do Android client tạo" />
        </label>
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
  const [connection, setConnection] = useState<Connection | null>(null)
  const [tokenInput, setTokenInput] = useState('')
  const [action, setAction] = useState<KeyAction | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [issuedKey, setIssuedKey] = useState('')
  const onStaticPages = import.meta.env.BASE_URL !== '/'
  const keys = connection?.keys ?? []

  async function connect(token: string, next?: 'list' | 'create') {
    setBusy(true)
    setError('')
    try {
      const keys = await requestKeys(token)
      setConnection({ token, keys })
      setTokenInput('')
      if (next) setAction(next === 'create' ? { kind: 'create' } : null)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Không mở được danh sách key.')
    } finally {
      setBusy(false)
    }
  }

  function startAction(next: KeyAction) {
    setError('')
    setAction(next)
  }

  function closeAction() {
    setAction(null)
    setTokenInput('')
    setError('')
  }

  async function save(method: 'POST' | 'PATCH' | 'DELETE', body: KeyPayload) {
    if (!connection) return
    setBusy(true)
    setError('')
    setNotice('')

    try {
      const keys = await requestKeys(connection.token, method, body)
      setConnection({ token: connection.token, keys })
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
          <button className="button button--primary" type="button" disabled={busy} onClick={() => startAction(connection ? { kind: 'create' } : { kind: 'authenticate', next: 'create' })}>
            <Plus size={18} aria-hidden="true" /> Thêm key
          </button>
        )}
      </div>

      <section className={workspace.panel} aria-labelledby="managed-key-heading">
        <div className={workspace.panelHeader}>
          <div><h2 id="managed-key-heading">Danh sách key</h2>{connection && <p>{keys.length} key trong kho</p>}</div>
          {connection ? (
            <div className={styles.actions}>
              <button className={workspace.rowAction} type="button" disabled={busy} onClick={() => { void connect(connection.token) }}><RefreshCw size={14} aria-hidden="true" /> Làm mới</button>
              <button className={workspace.rowAction} type="button" disabled={busy} onClick={() => { setConnection(null); setIssuedKey(''); setNotice(''); setError('') }}><LogOut size={15} aria-hidden="true" /> Đăng xuất</button>
            </div>
          ) : !onStaticPages && (
            <button className={workspace.rowAction} type="button" disabled={busy} onClick={() => startAction({ kind: 'authenticate', next: 'list' })}><KeyRound size={14} aria-hidden="true" /> Xác thực</button>
          )}
        </div>
        {error && !action && <p role="alert" className={styles.error}>{error}</p>}
        {notice && <p role="status" className={styles.notice}>{notice}</p>}
        {issuedKey && <div className={styles.issued}>
          <code>{issuedKey}</code>
          <button className={workspace.rowAction} type="button" onClick={() => { void copyIssuedKey() }}><Clipboard size={15} aria-hidden="true" /> Sao chép key</button>
          <button className={workspace.rowAction} type="button" onClick={() => setIssuedKey('')}>Ẩn key</button>
        </div>}
        <div className={workspace.tableScroll} role="region" aria-label="Bảng quản lý key" tabIndex={0}>
          <table className={workspace.table}>
            <thead><tr><th scope="col">Tên key</th><th scope="col">UUID thiết bị</th><th scope="col">Hết hạn</th><th scope="col">Trạng thái</th><th scope="col">Thao tác</th></tr></thead>
            <tbody>
              {keys.length ? keys.map((record) => {
                const expired = Date.parse(record.expiresAt) <= Date.now()
                return <tr key={record.id}>
                  <td><strong>{record.label || 'Key không ghi chú'}</strong></td>
                  <td><code>{record.cs}</code></td>
                  <td className={workspace.nowrap}>{formatAdminTime(Date.parse(record.expiresAt))}</td>
                  <td><span className={workspace.status} data-locked={expired}>{expired ? 'Hết hạn' : 'Hiệu lực'}</span></td>
                  <td><div className={styles.actions}>
                    <button className={workspace.rowAction} type="button" disabled={busy} onClick={() => startAction({ kind: 'edit', key: record })}><Pencil size={14} aria-hidden="true" /> Sửa</button>
                    <button className={workspace.rowAction} type="button" disabled={busy} onClick={() => startAction({ kind: 'delete', key: record })}><Trash2 size={14} aria-hidden="true" /> Xóa</button>
                  </div></td>
                </tr>
              }) : <tr><td className={workspace.empty} colSpan={5}>
                {connection ? 'Chưa có key nào.' : onStaticPages ? 'Danh sách key được quản lý trên Vercel.' : 'Xác thực để xem các key đã lưu.'}
              </td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {action?.kind === 'authenticate' && <AdminDialog title="Xác thực quản trị" onClose={closeAction} busy={busy}>
        <form className={workspace.dialogForm} onSubmit={(event) => { event.preventDefault(); void connect(tokenInput.trim(), action.next) }}>
          <label>Mã quản trị
            <input className={styles.input} type="password" autoComplete="off" required minLength={32} value={tokenInput} onChange={(event) => setTokenInput(event.target.value)} />
          </label>
          <p className={styles.hint}>Dùng giá trị <code>ANDROID_ADMIN_TOKEN</code> đã cấu hình trên Vercel.</p>
          {error && <p role="alert" className={styles.error}>{error}</p>}
          <div className={workspace.dialogActions}>
            <button className="button button--secondary" type="button" disabled={busy} onClick={closeAction}>Hủy</button>
            <button className="button button--primary" type="submit" disabled={busy}>{busy ? 'Đang xác thực…' : 'Tiếp tục'}</button>
          </div>
        </form>
      </AdminDialog>}

      {action?.kind === 'create' && <KeyEditor busy={busy} error={error} onClose={closeAction} onSave={(draft) => { void save('POST', draft) }} />}
      {action?.kind === 'edit' && <KeyEditor key={action.key.id} record={action.key} busy={busy} error={error} onClose={closeAction} onSave={(draft) => { void save('PATCH', { ...draft, id: action.key.id, revision: action.key.revision }) }} />}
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
