import { CircleCheck, CircleX, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { adminPackages, licenses } from './adminData'
import type { Device } from './adminData'
import { useAdminStore } from './useAdminStore'
import styles from './AdminWorkspace.module.css'

export function AdminDialog({ title, children, onClose, busy = false }: { title: string; children: ReactNode; onClose: () => void; busy?: boolean }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const openerRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) {
      const opener = document.activeElement
      openerRef.current = opener instanceof HTMLElement ? opener : null
      dialog.showModal()
    }
    return () => {
      if (openerRef.current?.isConnected) openerRef.current.focus({ preventScroll: true })
    }
  }, [])

  return (
    <dialog ref={dialogRef} className={styles.dialog} aria-labelledby="admin-dialog-title" onClose={onClose} onCancel={(event) => { if (busy) event.preventDefault() }}>
      <div className={styles.dialogHeader}>
        <h2 id="admin-dialog-title">{title}</h2>
        <button className={styles.close} type="button" aria-label="Đóng hộp thoại" disabled={busy} onClick={() => dialogRef.current?.close()}><X size={20} aria-hidden="true" /></button>
      </div>
      {children}
    </dialog>
  )
}

export function DeviceDialog({ device, onClose }: { device: Device; onClose: () => void }) {
  const setDeviceLock = useAdminStore((state) => state.setDeviceLock)
  const [reason, setReason] = useState('')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setDeviceLock(device.id, device.lock ? null : reason)
    onClose()
  }

  return (
    <AdminDialog title={device.name} onClose={onClose}>
      <dl className={styles.details}>
        <div><dt>Mã bản ghi</dt><dd>{device.id}</dd></div>
        <div><dt>Định danh thiết bị</dt><dd>{device.identifier}</dd></div>
        <div><dt>Gói</dt><dd>{adminPackages[device.packageId].name}</dd></div>
        <div><dt>Khóa giấy phép</dt><dd>{device.licenseId}</dd></div>
      </dl>
      <form className={styles.dialogForm} onSubmit={submit}>
        {device.lock ? (
          <p className={styles.lockReason}><strong>Lý do khóa</strong><br />{device.lock.reason}</p>
        ) : (
          <label>Lý do khóa thiết bị
            <textarea required maxLength={180} rows={3} value={reason} placeholder="Nhập lý do để lưu vào nhật ký" onChange={(event) => setReason(event.target.value)} />
          </label>
        )}
        <div className={styles.dialogActions}>
          <button className="button button--secondary" type="button" onClick={onClose}>Hủy</button>
          <button className={`button ${device.lock ? 'button--primary' : styles.danger}`} type="submit" disabled={!device.lock && !reason.trim()}>{device.lock ? 'Mở khóa thiết bị' : 'Khóa thiết bị'}</button>
        </div>
      </form>
    </AdminDialog>
  )
}

type Verification = { accepted: boolean; message: string }

export function VerifyDialog({ devices, onClose }: { devices: Device[]; onClose: () => void }) {
  const [deviceId, setDeviceId] = useState('')
  const [licenseId, setLicenseId] = useState('')
  const [result, setResult] = useState<Verification | null>(null)

  function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const device = devices.find(({ id }) => id === deviceId)
    if (!device || device.licenseId !== licenseId) {
      setResult({ accepted: false, message: 'Khóa mẫu này chưa được liên kết với thiết bị đã chọn.' })
    } else if (device.lock) {
      setResult({ accepted: false, message: `Thiết bị đang bị khóa. ${device.lock.reason}.` })
    } else {
      setResult({ accepted: true, message: 'Khóa và thiết bị liên kết hợp lệ trong dữ liệu mẫu.' })
    }
  }

  return (
    <AdminDialog title="Kiểm tra liên kết" onClose={onClose}>
      <p className={styles.dialogIntro}>Chọn một thiết bị và khóa giấy phép mẫu để kiểm tra liên kết.</p>
      <form className={styles.dialogForm} onSubmit={verify}>
        <label>Thiết bị
          <select required value={deviceId} onChange={(event) => { setDeviceId(event.target.value); setResult(null) }}>
            <option value="">Chọn thiết bị</option>
            {devices.map(({ id, name }) => <option key={id} value={id}>{id} · {name}</option>)}
          </select>
        </label>
        <label>Khóa giấy phép
          <select required value={licenseId} onChange={(event) => { setLicenseId(event.target.value); setResult(null) }}>
            <option value="">Chọn khóa mẫu</option>
            {licenses.map(({ id }) => <option key={id}>{id}</option>)}
          </select>
        </label>
        {result && <p className={styles.verifyResult} data-accepted={result.accepted} role="status">
          {result.accepted ? <CircleCheck size={18} aria-hidden="true" /> : <CircleX size={18} aria-hidden="true" />}
          {result.message}
        </p>}
        <div className={styles.dialogActions}>
          <button className="button button--primary" type="submit">Kiểm tra</button>
        </div>
      </form>
    </AdminDialog>
  )
}
