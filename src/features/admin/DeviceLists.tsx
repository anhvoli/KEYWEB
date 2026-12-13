import { LockKeyhole, Monitor, Smartphone, UnlockKeyhole } from 'lucide-react'
import { useState } from 'react'
import { adminPackageIds, adminPackages, formatAdminDate, formatAdminTime } from './adminData'
import type { Device } from './adminData'
import styles from './AdminWorkspace.module.css'

export function LockedDevices({ devices, onSelect }: { devices: Device[]; onSelect: (id: string) => void }) {
  const [selectedPackage, setSelectedPackage] = useState('')
  const locked = devices.filter(({ lock, packageId }) => lock && (!selectedPackage || selectedPackage === packageId))

  return (
    <section className={styles.panel} aria-labelledby="locked-devices-heading">
      <div className={styles.panelHeader}>
        <div>
          <h2 id="locked-devices-heading"><LockKeyhole size={18} aria-hidden="true" /> Thiết bị đang khóa</h2>
          <p>Kiểm tra lý do trước khi mở khóa một thiết bị mẫu.</p>
        </div>
        <label className={styles.inlineField}>
          <span className="sr-only">Lọc thiết bị đang khóa theo gói</span>
          <select className={styles.control} value={selectedPackage} onChange={(event) => setSelectedPackage(event.target.value)}>
            <option value="">Tất cả gói</option>
            {adminPackageIds.map((id) => <option key={id} value={id}>{adminPackages[id].name}</option>)}
          </select>
        </label>
      </div>
      <div className={styles.tableScroll} role="region" aria-label="Bảng thiết bị đang khóa" tabIndex={0}>
        <table className={`${styles.table} ${styles.lockedTable}`}>
          <thead><tr><th scope="col">Thiết bị</th><th scope="col">Gói</th><th scope="col">Lý do</th><th scope="col">Thời điểm khóa</th><th scope="col">Thao tác</th></tr></thead>
          <tbody>
            {locked.length ? locked.map((device) => (
              <tr key={device.id}>
                <td><strong>{device.name}</strong><small>{device.id}</small></td>
                <td>{adminPackages[device.packageId].name}</td>
                <td>{device.lock?.reason}</td>
                <td className={styles.nowrap}>{device.lock && formatAdminTime(device.lock.at)}</td>
                <td><button className={styles.rowAction} type="button" aria-label={`Mở khóa ${device.id}`} onClick={() => onSelect(device.id)}><UnlockKeyhole size={14} aria-hidden="true" /> Mở khóa</button></td>
              </tr>
            )) : <tr><td className={styles.empty} colSpan={5}>Không có thiết bị đang khóa trong lựa chọn này.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export function DeviceTable({ devices, onSelect }: { devices: Device[]; onSelect: (id: string) => void }) {
  return (
    <div className={styles.tableScroll} role="region" aria-label="Danh sách thiết bị" tabIndex={0}>
      <table className={`${styles.table} ${styles.deviceTable}`}>
        <thead><tr><th scope="col">Thiết bị</th><th scope="col">Định danh</th><th scope="col">Khóa liên kết</th><th scope="col">Gói</th><th scope="col">Trạng thái</th><th scope="col">Ngày thêm</th><th scope="col">Thao tác</th></tr></thead>
        <tbody>
          {devices.length ? devices.map((device) => (
            <tr key={device.id}>
              <td><div className={styles.deviceName}>
                <span>{['Windows 11', 'macOS'].includes(device.model) ? <Monitor size={16} aria-hidden="true" /> : <Smartphone size={16} aria-hidden="true" />}</span>
                <div><strong>{device.name}</strong><small>{device.id} · {device.model}</small></div>
              </div></td>
              <td><code>{device.identifier}</code></td>
              <td><code>{device.licenseId}</code></td>
              <td>{adminPackages[device.packageId].name}</td>
              <td><span className={styles.status} data-locked={Boolean(device.lock)}>{device.lock ? 'Đang khóa' : 'Hoạt động'}</span></td>
              <td className={styles.nowrap}>{formatAdminDate(device.addedAt)}</td>
              <td><button className={styles.rowAction} type="button" aria-label={`Chi tiết ${device.id}`} onClick={() => onSelect(device.id)}>Chi tiết</button></td>
            </tr>
          )) : <tr><td className={styles.empty} colSpan={7}>Không tìm thấy thiết bị phù hợp.</td></tr>}
        </tbody>
      </table>
    </div>
  )
}
