import type { PlanId } from './plans'

export type ShopTool = {
  id: string
  name: string
  category: string
  description: string
  planId: PlanId
  artPosition: string
  artColor: string
}

export const tools: ShopTool[] = [
  { id: 'rank', name: 'Theo dõi xếp hạng', category: 'Thành tích', description: 'Tổng hợp thứ hạng, tỷ lệ thắng và phong độ qua các mùa giải.', planId: 'hourly', artPosition: '0% 0%', artColor: '#47346d' },
  { id: 'inventory', name: 'Kiểm kê vật phẩm', category: 'Túi đồ', description: 'Xem số lượng tài nguyên, vật phẩm sự kiện và rương trong túi đồ.', planId: 'daily', artPosition: '50% 0%', artColor: '#1e5353' },
  { id: 'collection', name: 'Thống kê bộ sưu tập', category: 'Bộ sưu tập', description: 'Phân nhóm nhân vật và trang phục theo độ hiếm hoặc mùa phát hành.', planId: 'credits', artPosition: '100% 0%', artColor: '#713742' },
  { id: 'profile', name: 'Tổng hợp hồ sơ', category: 'Hồ sơ', description: 'Xem cấp độ, máy chủ và các chỉ số chính của hồ sơ trong một bảng.', planId: 'hourly', artPosition: '0% 100%', artColor: '#234d77' },
  { id: 'season', name: 'Báo cáo mùa giải', category: 'Báo cáo', description: 'Đối chiếu kết quả theo mùa và xuất báo cáo để lưu lại thành tích.', planId: 'daily', artPosition: '50% 100%', artColor: '#5c3b61' },
  { id: 'export', name: 'Xuất dữ liệu CSV', category: 'Báo cáo', description: 'Tải bảng dữ liệu có tiêu đề tiếng Việt để mở bằng Excel hoặc Sheets.', planId: 'credits', artPosition: '100% 100%', artColor: '#414f28' },
]
