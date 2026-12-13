import { CircleHelp, Clock3, LayoutDashboard, ScanLine, Ticket, Wrench } from 'lucide-react'
import { Link, useLocation } from 'react-router'
import { plans } from '../data/plans'
import { useShopStore } from '../stores/useShopStore'
import { Brand } from './Brand'
import styles from './SiteSidebar.module.css'

export function SiteSidebar({ onNavigate }: { onNavigate: () => void }) {
  const { hash, pathname } = useLocation()
  const selectedPlanId = useShopStore((state) => state.selectedPlanId)
  const planGroup = plans[selectedPlanId].group
  const selectPlan = useShopStore((state) => state.selectPlan)

  return (
    <div className={styles.inner}>
      <div className={styles.brand}><Brand /></div>
      <nav className={styles.nav} aria-label="Menu chính">
        <Link to="/" aria-current={pathname === '/' && !hash ? 'page' : undefined} onClick={onNavigate}><LayoutDashboard size={19} aria-hidden="true" /> Trang chủ</Link>
        <div className={styles.group}>
          <p>Thuê công cụ</p>
          <Link to="/#bang-gia" aria-current={hash === '#bang-gia' && planGroup === 'time' ? 'location' : undefined} onClick={() => { selectPlan('hourly'); onNavigate() }}><Clock3 size={19} aria-hidden="true" /> Theo giờ / ngày</Link>
          <Link to="/#bang-gia" aria-current={hash === '#bang-gia' && planGroup === 'credits' ? 'location' : undefined} onClick={() => { selectPlan('credits'); onNavigate() }}><Ticket size={19} aria-hidden="true" /> Theo số lượt</Link>
        </div>
        <div className={styles.group}>
          <p>Công cụ</p>
          <Link to="/#cong-cu" aria-current={hash === '#cong-cu' ? 'location' : undefined} onClick={onNavigate}><Wrench size={19} aria-hidden="true" /> Danh mục công cụ</Link>
          <Link to="/#ho-so-mau" aria-current={hash === '#ho-so-mau' ? 'location' : undefined} onClick={onNavigate}><ScanLine size={19} aria-hidden="true" /> Hồ sơ mẫu</Link>
        </div>
        <div className={styles.group}>
          <p>Hỗ trợ</p>
          <Link to="/#hoi-dap" aria-current={hash === '#hoi-dap' ? 'location' : undefined} onClick={onNavigate}><CircleHelp size={19} aria-hidden="true" /> Hỏi đáp</Link>
        </div>
      </nav>
    </div>
  )
}
