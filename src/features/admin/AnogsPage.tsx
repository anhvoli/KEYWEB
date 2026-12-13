import { Check, Clipboard, FileCode2, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { androidApiOnStaticPages } from './androidApiClient'
import { AdminDialog } from './DeviceDialogs'
import { formatAdminTime } from './adminData'
import styles from './AnogsPage.module.css'
import fields from './KeyManagementPage.module.css'
import workspace from './AdminWorkspace.module.css'

const fileNamePattern = /^libanogs(?:[-_][a-z0-9][a-z0-9.+_-]{0,39})?\.so$/i

type FileMetadata = { fileName: string; size: number; sha256: string }
type ReleaseMetadata = Omit<FileMetadata, 'size'> & { id: string; version: string; size: number | null; note: string; createdAt: string }
type Catalog = { releases: ReleaseMetadata[]; activeId: string | null; revision: number }
type Change = ({ operation: 'create'; version: string; note: string } & FileMetadata)
  | { operation: 'activate' | 'delete'; id: string }

async function requestCatalog(signal?: AbortSignal, body?: Change & { revision: number }): Promise<Catalog> {
  const response = await fetch('/api/admin/anogs', {
    method: body ? 'PATCH' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    signal,
  })
  const result: (Catalog & { error?: string }) | null = await response.json().catch(() => null)
  if (!response.ok || !Array.isArray(result?.releases)) throw new Error(result?.error ?? 'Không tải được danh sách phiên bản Anogs.')
  return result
}

export function AnogsPage() {
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [fileMetadata, setFileMetadata] = useState<FileMetadata | null>(null)
  const [version, setVersion] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [hashing, setHashing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<ReleaseMetadata | null>(null)
  const [reload, setReload] = useState(0)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (androidApiOnStaticPages) return
    const controller = new AbortController()
    requestCatalog(controller.signal).then((result) => {
      if (!controller.signal.aborted) setCatalog(result)
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Không tải được danh sách phiên bản Anogs.')
    })
    return () => controller.abort()
  }, [reload])

  async function pickFile(file?: File) {
    if (hashing || busy) return
    setFileMetadata(null)
    setError('')
    setNotice('')
    if (!file) return
    if (!fileNamePattern.test(file.name) || file.size === 0 || file.size > 100_000_000) {
      if (input.current) input.current.value = ''
      setError('Chọn libanogs.so hoặc tên có hậu tố phiên bản như libanogs_2.1.1.so, tối đa 100 MB.')
      return
    }

    setHashing(true)
    try {
      const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
      const sha256 = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
      setFileMetadata({ fileName: file.name, size: file.size, sha256 })
    } catch {
      if (input.current) input.current.value = ''
      setError('Không tính được SHA-256 của file đã chọn.')
    } finally {
      setHashing(false)
    }
  }

  async function change(change: Change, message: string) {
    if (!catalog || busy) return false
    setBusy(true)
    setError('')
    setNotice('')
    try {
      setCatalog(await requestCatalog(undefined, { ...change, revision: catalog.revision }))
      setNotice(message)
      return true
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Không lưu được thay đổi.')
      return false
    } finally {
      setBusy(false)
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!fileMetadata) return
    if (await change({ operation: 'create', version: version.trim(), note, ...fileMetadata }, 'Đã lưu thông tin phiên bản.')) {
      setFileMetadata(null)
      setVersion('')
      setNote('')
      if (input.current) input.current.value = ''
    }
  }

  async function copyHash(sha256: string) {
    setError('')
    setNotice('')
    try {
      await navigator.clipboard.writeText(sha256)
      setNotice('Đã sao chép mã SHA-256.')
    } catch {
      setError('Bạn có thể chọn và sao chép mã SHA-256 trong bảng.')
    }
  }

  return (
    <div className={workspace.stack}>
      <div className={workspace.pageHeading}>
        <div><h1>Anogs</h1><p>Quản lý danh sách phiên bản và mã kiểm tra thư viện.</p></div>
        {androidApiOnStaticPages && <a className="button button--secondary" href="https://shop.anhvoli.id.vn/admin/anogs">Quản lý trên Vercel</a>}
      </div>
      {!androidApiOnStaticPages && (
        <>
          {error && !deleteTarget && <p className={fields.error} role="alert">{error}</p>}
          {notice && <p className={fields.notice} role="status">{notice}</p>}
          {catalog && (
            <section className={workspace.panel} aria-labelledby="anogs-record">
              <div className={workspace.panelHeader}><h2 id="anogs-record"><FileCode2 size={18} aria-hidden="true" /> Thêm phiên bản</h2></div>
              <form className={workspace.dialogForm} onSubmit={(event) => { void save(event) }}>
                <label className={styles.dropzone} onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
                  event.preventDefault()
                  if (hashing || busy) return
                  if (event.dataTransfer.files.length !== 1) { setError('Chọn một file libanogs.so.'); return }
                  if (input.current) input.current.value = ''
                  void pickFile(event.dataTransfer.files[0])
                }}>
                  <span>Chọn hoặc kéo-thả file libanogs</span>
                  <input className={fields.input} ref={input} type="file" accept=".so" disabled={hashing || busy}
                    onChange={(event) => { void pickFile(event.currentTarget.files?.[0]) }} />
                </label>
                <p className={fields.hint}>File được đọc trên thiết bị để tính SHA-256. Thao tác lưu ghi tên, kích thước và mã băm vào danh sách.</p>
                {hashing && <p role="status" className={fields.hint}>Đang tính SHA-256…</p>}
                {fileMetadata && <div className={styles.preview}>
                  <strong>{fileMetadata.fileName}</strong><span>{fileMetadata.size.toLocaleString('vi-VN')} bytes</span>
                  <code>{fileMetadata.sha256}</code>
                </div>}
                <label>Phiên bản
                  <input className={fields.input} value={version} maxLength={40} required disabled={busy} placeholder="1.0.0" onChange={(event) => setVersion(event.target.value)} />
                </label>
                <label>Ghi chú
                  <textarea rows={3} maxLength={500} value={note} disabled={busy} onChange={(event) => setNote(event.target.value)} />
                </label>
                <div className={workspace.dialogActions}>
                  <button className="button button--primary" type="submit" disabled={!fileMetadata || hashing || busy}>Lưu thông tin file</button>
                </div>
              </form>
            </section>
          )}

          <section className={workspace.panel} aria-labelledby="anogs-versions">
            <div className={workspace.panelHeader}>
              <h2 id="anogs-versions">Danh sách phiên bản</h2>
              <button className={workspace.rowAction} type="button" disabled={busy || hashing} onClick={() => {
                setCatalog(null)
                setError('')
                setNotice('')
                setReload((count) => count + 1)
              }}>Làm mới</button>
            </div>
            <div className={workspace.tableScroll} role="region" aria-label="Bảng phiên bản Anogs" tabIndex={0}>
              <table className={`${workspace.table} ${styles.table}`}>
                <thead><tr><th scope="col">Phiên bản</th><th scope="col">Tên file</th><th scope="col">Kích thước</th><th scope="col">SHA-256</th><th scope="col">Ngày tạo</th><th scope="col">Trạng thái bản ghi</th><th scope="col">Thao tác</th></tr></thead>
                <tbody>
                  {catalog?.releases.map((release) => {
                    const active = catalog.activeId === release.id
                    return <tr key={release.id}>
                      <td><strong>{release.version}</strong>{release.note && <small className={styles.note}>{release.note}</small>}</td>
                      <td><code>{release.fileName}</code></td>
                      <td>{release.size === null ? 'Chưa ghi nhận' : `${release.size.toLocaleString('vi-VN')} bytes`}</td>
                      <td><div className={styles.hash}><code title={release.sha256}>{release.sha256}</code>
                        <button className={workspace.rowAction} type="button" onClick={() => { void copyHash(release.sha256) }}><Clipboard size={14} aria-hidden="true" /> Sao chép</button>
                      </div></td>
                      <td>{formatAdminTime(Date.parse(release.createdAt))}</td>
                      <td>{active ? (
                        <><span className={workspace.status}><Check size={14} aria-hidden="true" /> Active</span><small>Chưa có file trên kho phát hành</small></>
                      ) : '—'}</td>
                      <td><div className={fields.actions}>
                        <button className={workspace.rowAction} type="button" disabled={busy || active}
                          onClick={() => { void change({ operation: 'activate', id: release.id }, 'Đã đặt bản ghi Active.') }}>Kích hoạt</button>
                        <button className={workspace.rowAction} type="button" disabled={busy || active}
                          onClick={() => { setError(''); setDeleteTarget(release) }}><Trash2 size={14} aria-hidden="true" /> Xóa</button>
                      </div></td>
                    </tr>
                  })}
                  {!catalog?.releases.length && <tr><td colSpan={7} className={workspace.empty}>{catalog ? 'Chưa có phiên bản.' : error ? 'Danh sách chưa tải được.' : 'Đang tải danh sách…'}</td></tr>}
                </tbody>
              </table>
            </div>
          </section>

          {deleteTarget && <AdminDialog title="Xóa bản ghi phiên bản" busy={busy} onClose={() => { setDeleteTarget(null); setError('') }}>
            <p>Bạn sắp xóa thông tin phiên bản <strong>{deleteTarget.version}</strong> khỏi danh sách.</p>
            {error && <p className={fields.error} role="alert">{error}</p>}
            <div className={workspace.dialogActions}>
              <button className="button button--secondary" type="button" disabled={busy} onClick={() => { setDeleteTarget(null); setError('') }}>Hủy</button>
              <button className={`button ${workspace.danger}`} type="button" disabled={busy} onClick={async () => {
                if (await change({ operation: 'delete', id: deleteTarget.id }, 'Đã xóa bản ghi phiên bản.')) setDeleteTarget(null)
              }}>Xóa bản ghi</button>
            </div>
          </AdminDialog>}
        </>
      )}
    </div>
  )
}
