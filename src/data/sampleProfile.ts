export const sampleProfile = {
  player: 'NovaHarbor',
  id: 'SW-DEMO-0042',
  game: 'Astral Circuit',
  groups: [
    { id: 'overview', label: 'Tổng quan', fields: [
      { label: 'Mã hồ sơ', value: 'SW-DEMO-0042' },
      { label: 'Máy chủ', value: 'Việt Nam' },
      { label: 'Cấp độ', value: '48' },
      { label: 'Mùa hiện tại', value: 'Mùa 12' },
    ] },
    { id: 'rank', label: 'Hạng mùa', fields: [
      { label: 'Hạng hiện tại', value: 'Kim cương II' },
      { label: 'Hạng cao nhất', value: 'Cao thủ' },
      { label: 'Số trận mùa này', value: '128' },
      { label: 'Tỷ lệ thắng', value: '62%' },
    ] },
    { id: 'collection', label: 'Bộ sưu tập', fields: [
      { label: 'Nhân vật', value: '42' },
      { label: 'Trang phục', value: '86' },
      { label: 'Trang phục hiếm', value: '16' },
      { label: 'Vật phẩm giới hạn', value: '7' },
    ] },
    { id: 'inventory', label: 'Túi đồ', fields: [
      { label: 'Xu', value: '12.450' },
      { label: 'Tinh thể', value: '780' },
      { label: 'Rương sự kiện', value: '8' },
      { label: 'Mảnh ghép', value: '34' },
    ] },
  ],
} as const
