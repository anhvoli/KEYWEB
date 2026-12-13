import { ArrowUpRight, Box, KeyRound } from 'lucide-react'
import { Link } from 'react-router'
import { adminPackageIds, adminPackages, formatAdminTime, licenses } from './adminData'
import { useAdminStore } from './useAdminStore'
import styles from './AdminWorkspace.module.css'

export function PackagesPage() {
  const devices = useAdminStore((state) => state.devices)

  return (
    <div className={styles.stack}>
      <div className={styles.pageHeading}><div><h1>Gói công cụ</h1><p>Xem các gói mẫu và thiết bị đã liên kết trong từng gói.</p></div></div>
      <div className={styles.packageGrid}>
        {adminPackageIds.map((id) => (
          <article className={styles.packageCard} key={id}>
            <span className={styles.packageIcon}><Box size={21} aria-hidden="true" /></span>
            <h2>{adminPackages[id].name}</h2>
            <p>{adminPackages[id].description}</p>
            <dl className={styles.packageCounts}>
              <div><dt>Thiết bị</dt><dd>{devices.filter(({ packageId }) => packageId === id).length}</dd></div>
              <div><dt>Khóa giấy phép</dt><dd>{licenses.filter(({ packageId }) => packageId === id).length}</dd></div>
            </dl>
            <Link className={styles.rowAction} to={`/admin?package=${id}`}>Xem thiết bị <ArrowUpRight size={15} aria-hidden="true" /></Link>
          </article>
        ))}
      </div>
    </div>
  )
}

export function LicensesPage() {
  const devices = useAdminStore((state) => state.devices)

  return (
    <div className={styles.stack}>
      <div className={styles.pageHeading}><div><h1>Khóa giấy phép</h1><p>Xem khóa mẫu, gói công cụ và số thiết bị đã liên kết.</p></div></div>
      <div className={`${styles.panel} ${styles.tableScroll}`} role="region" aria-label="Bảng khóa giấy phép" tabIndex={0}>
        <table className={styles.table}>
          <thead><tr><th scope="col">Khóa mẫu</th><th scope="col">Gói công cụ</th><th scope="col">Thiết bị liên kết</th><th scope="col">Thao tác</th></tr></thead>
          <tbody>
            {licenses.map(({ id, packageId }) => (
              <tr key={id}>
                <td><span className={styles.licenseName}><KeyRound size={16} aria-hidden="true" /><code>{id}</code></span></td>
                <td>{adminPackages[packageId].name}</td>
                <td>{devices.filter(({ licenseId }) => licenseId === id).length}</td>
                <td><Link className={styles.rowAction} to={`/admin?q=${id}`}>Xem thiết bị <ArrowUpRight size={15} aria-hidden="true" /></Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function ActivityPage() {
  const devices = useAdminStore((state) => state.devices)
  const activity = useAdminStore((state) => state.activity)
  const names = new Map(devices.map(({ id, name }) => [id, name]))

  return (
    <div className={styles.stack}>
      <div className={styles.pageHeading}><div><h1>Nhật ký</h1><p>Lịch sử khóa và mở khóa thiết bị trong bản quản trị mẫu.</p></div></div>
      <div className={`${styles.panel} ${styles.tableScroll}`} role="region" aria-label="Bảng nhật ký thiết bị" tabIndex={0}>
        <table className={styles.table}>
          <thead><tr><th scope="col">Thao tác</th><th scope="col">Thiết bị</th><th scope="col">Lý do khóa</th><th scope="col">Thời điểm</th></tr></thead>
          <tbody>
            {activity.length ? activity.map(({ id, deviceId, action, reason, at }) => (
              <tr key={id}>
                <td><span className={styles.status} data-locked={action === 'locked'}>{action === 'locked' ? 'Đã khóa' : 'Đã mở khóa'}</span></td>
                <td><strong>{names.get(deviceId) ?? deviceId}</strong><small>{deviceId}</small></td>
                <td>{reason}</td>
                <td className={styles.nowrap}>{formatAdminTime(at)}</td>
              </tr>
            )) : <tr><td className={styles.empty} colSpan={4}>Chưa có thao tác nào.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
