import { Ban, CalendarDays, ChartNoAxesColumn, ChevronDown, CircleCheck, Fingerprint, KeyRound, Layers3, RotateCcw, Search, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { normalizeSearch } from '../../lib/normalizeSearch'
import { adminPackageIds, adminPackages, dayLength, formatAdminDate } from './adminData'
import { DeviceDialog, VerifyDialog } from './DeviceDialogs'
import { DeviceTable, LockedDevices } from './DeviceLists'
import { useAdminStore } from './useAdminStore'
import styles from './AdminWorkspace.module.css'

type DialogState = { kind: 'verify' } | { kind: 'device'; id: string } | null

export function DevicesPage() {
  const devices = useAdminStore((state) => state.devices)
  const [searchParams, setSearchParams] = useSearchParams()
  const [dialog, setDialog] = useState<DialogState>(null)
  const query = searchParams.get('q') ?? ''
  const packageId = adminPackageIds.find((id) => id === searchParams.get('package')) ?? ''
  const status = ['active', 'locked'].find((value) => value === searchParams.get('status')) ?? 'all'
  const period = ['today', 'week'].find((value) => value === searchParams.get('period')) ?? 'all'
  const now = Date.now()
  const today = formatAdminDate(now)
  const lockedCount = devices.filter(({ lock }) => lock).length
  const activeCount = devices.length - lockedCount
  const activePercent = devices.length ? Math.round(activeCount / devices.length * 100) : 0
  const terms = normalizeSearch(query).split(/\s+/).filter(Boolean)
  const selectedDevice = dialog?.kind === 'device' ? devices.find(({ id }) => id === dialog.id) : undefined

  const stats = [
    { label: 'Tổng số thiết bị', value: devices.length, tone: 'accent', Icon: Layers3 },
    { label: 'Định danh duy nhất', value: new Set(devices.map(({ identifier }) => identifier)).size, tone: 'info', Icon: Fingerprint },
    { label: 'Đang hoạt động', value: activeCount, tone: 'success', Icon: CircleCheck },
    { label: 'Đang khóa', value: lockedCount, tone: 'danger', Icon: Ban },
    { label: 'Thêm hôm nay', value: devices.filter(({ addedAt }) => formatAdminDate(addedAt) === today).length, tone: 'warning', Icon: CalendarDays },
    { label: 'Khóa đã liên kết', value: new Set(devices.map(({ licenseId }) => licenseId)).size, tone: 'info', Icon: KeyRound },
  ]

  const filtered = devices.filter((device) => {
    if (packageId && device.packageId !== packageId) return false
    if (status === 'active' && device.lock) return false
    if (status === 'locked' && !device.lock) return false
    if (period === 'today' && formatAdminDate(device.addedAt) !== today) return false
    if (period === 'week' && device.addedAt < now - 7 * dayLength) return false
    const text = normalizeSearch(`#${device.id} ${device.name} ${device.model} ${device.identifier} ${device.licenseId}`)
    return terms.every((term) => text.includes(term))
  })

  function updateFilter(key: 'q' | 'package' | 'status' | 'period', value: string) {
    const next = new URLSearchParams(searchParams)
    if (value) next.set(key, value)
    else next.delete(key)
    setSearchParams(next, { replace: true })
  }

  function resetFilters() {
    setSearchParams({}, { replace: true })
  }

  function showDevice(id: string) {
    setDialog({ kind: 'device', id })
  }

  return (
    <div className={styles.stack}>
      <div className={styles.pageHeading}>
        <div><h1>Thiết bị</h1><p>Quản lý thiết bị đã liên kết với khóa giấy phép của ShopWeb.</p></div>
        <button className="button button--primary" type="button" onClick={() => setDialog({ kind: 'verify' })}><ShieldCheck size={18} aria-hidden="true" /> Kiểm tra liên kết</button>
      </div>

      <div className={styles.stats} aria-label="Thống kê thiết bị">
        {stats.map(({ label, value, tone, Icon }) => (
          <div key={label} className={styles.metric} data-tone={tone}>
            <div><p>{label}</p><strong>{value}</strong></div>
            <span><Icon size={20} aria-hidden="true" /></span>
          </div>
        ))}
      </div>

      <details className={styles.analytics}>
        <summary><ChartNoAxesColumn size={18} aria-hidden="true" /> Phân tích trạng thái <ChevronDown size={16} aria-hidden="true" /></summary>
        <div className={styles.analyticsBody}>
          <div className={styles.chartLabel}><strong>Tỷ lệ hoạt động</strong><span>{activePercent}%</span></div>
          <div className={styles.chart} aria-hidden="true"><span style={{ width: `${activePercent}%` }} /></div>
          <p>{activeCount} thiết bị hoạt động · {lockedCount} thiết bị đang khóa</p>
        </div>
      </details>

      <LockedDevices devices={devices} onSelect={showDevice} />

      <section className={styles.panel} aria-labelledby="device-list-heading">
        <div className={styles.panelHeader}>
          <h2 id="device-list-heading">Danh sách thiết bị</h2>
          <span className={styles.resultCount} role="status">{filtered.length} / {devices.length} thiết bị</span>
        </div>
        <div className={styles.filters}>
          <label className={styles.searchField}>
            <Search size={18} aria-hidden="true" />
            <span className="sr-only">Tìm trong danh sách thiết bị</span>
            <input type="search" placeholder="Tìm tên thiết bị, mã hoặc khóa…" value={query} onChange={(event) => updateFilter('q', event.target.value)} />
          </label>
          <label className={styles.inlineField}>
            <span className="sr-only">Gói công cụ</span>
            <select className={styles.control} value={packageId} onChange={(event) => updateFilter('package', event.target.value)}>
              <option value="">Tất cả gói</option>
              {adminPackageIds.map((id) => <option key={id} value={id}>{adminPackages[id].name}</option>)}
            </select>
          </label>
          <label className={styles.inlineField}>
            <span className="sr-only">Trạng thái thiết bị</span>
            <select className={styles.control} value={status === 'all' ? '' : status} onChange={(event) => updateFilter('status', event.target.value)}>
              <option value="">Tất cả trạng thái</option><option value="active">Hoạt động</option><option value="locked">Đang khóa</option>
            </select>
          </label>
          <label className={styles.inlineField}>
            <span className="sr-only">Thời gian thêm</span>
            <select className={styles.control} value={period === 'all' ? '' : period} onChange={(event) => updateFilter('period', event.target.value)}>
              <option value="">Mọi thời điểm</option><option value="today">Hôm nay</option><option value="week">7 ngày qua</option>
            </select>
          </label>
          <button className={styles.rowAction} type="button" onClick={resetFilters}><RotateCcw size={15} aria-hidden="true" /> Đặt lại</button>
        </div>
        <DeviceTable devices={filtered} onSelect={showDevice} />
      </section>

      {selectedDevice && <DeviceDialog key={selectedDevice.id} device={selectedDevice} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'verify' && <VerifyDialog devices={devices} onClose={() => setDialog(null)} />}
    </div>
  )
}
