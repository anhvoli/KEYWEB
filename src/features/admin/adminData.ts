export const adminPackages = {
  profiles: { name: 'Hồ sơ game', description: 'Xem hồ sơ người chơi và theo dõi thành tích theo mùa.' },
  inventory: { name: 'Kiểm kê vật phẩm', description: 'Tổng hợp trang phục, vật phẩm và tài nguyên.' },
  reports: { name: 'Báo cáo dữ liệu', description: 'Tổng hợp hồ sơ và xuất báo cáo mẫu.' },
} as const

export type AdminPackageId = keyof typeof adminPackages
export const adminPackageIds = Object.keys(adminPackages) as AdminPackageId[]

export type Device = {
  id: string
  name: string
  model: string
  identifier: string
  licenseId: string
  packageId: AdminPackageId
  addedAt: number
  lock: { reason: string; at: number } | null
}

export type Activity = {
  id: number
  deviceId: string
  action: 'locked' | 'unlocked'
  reason: string
  at: number
}

export const licenses = [
  { id: 'SW-DEMO-001', packageId: 'profiles' },
  { id: 'SW-DEMO-002', packageId: 'inventory' },
  { id: 'SW-DEMO-003', packageId: 'reports' },
  { id: 'SW-DEMO-004', packageId: 'profiles' },
] as const

export const dayLength = 86_400_000
const now = Date.now()

export const initialDevices: Device[] = [
  { id: 'SW-106', name: 'Điện thoại thử nghiệm', model: 'Pixel 8', identifier: 'DEMO-018A', licenseId: 'SW-DEMO-001', packageId: 'profiles', addedAt: now, lock: null },
  { id: 'SW-105', name: 'Máy tính vận hành', model: 'Windows 11', identifier: 'DEMO-13CB', licenseId: 'SW-DEMO-003', packageId: 'reports', addedAt: now, lock: null },
  { id: 'SW-104', name: 'Thiết bị kiểm kê', model: 'Galaxy A55', identifier: 'DEMO-23D1', licenseId: 'SW-DEMO-002', packageId: 'inventory', addedAt: now - dayLength, lock: { reason: 'Tạm khóa để rà soát liên kết', at: now - 3_600_000 } },
  { id: 'SW-103', name: 'Máy tính bảng', model: 'iPad Air', identifier: 'DEMO-30C5', licenseId: 'SW-DEMO-001', packageId: 'profiles', addedAt: now - 3 * dayLength, lock: null },
  { id: 'SW-102', name: 'Máy dự phòng', model: 'Windows 11', identifier: 'DEMO-41BD', licenseId: 'SW-DEMO-004', packageId: 'profiles', addedAt: now - 9 * dayLength, lock: { reason: 'Thiết bị ngừng sử dụng', at: now - dayLength } },
  { id: 'SW-101', name: 'Laptop báo cáo', model: 'macOS', identifier: 'DEMO-13CB', licenseId: 'SW-DEMO-003', packageId: 'reports', addedAt: now - 30 * dayLength, lock: null },
]

export const initialActivity: Activity[] = initialDevices.flatMap((device, index) => device.lock ? [
  { id: initialDevices.length - index, deviceId: device.id, action: 'locked', reason: device.lock.reason, at: device.lock.at },
] : [])

export const formatAdminDate = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh',
}).format

export const formatAdminTime = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh',
}).format
