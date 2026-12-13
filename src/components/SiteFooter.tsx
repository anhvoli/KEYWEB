import { ArrowUp } from 'lucide-react'
import { Link } from 'react-router'
import { Brand } from './Brand'
import styles from './SiteFooter.module.css'

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className={`container ${styles.inner}`}>
        <div className={styles.about}>
          <Brand />
          <p>Công cụ theo dõi hồ sơ, thành tích và bộ sưu tập game.</p>
        </div>
        <nav className={styles.links} aria-label="Điều hướng cuối trang">
          <Link to="/#cong-cu">Công cụ</Link>
          <Link to="/#ho-so-mau">Hồ sơ mẫu</Link>
          <Link to="/#bang-gia">Bảng giá</Link>
          <Link to="/#hoi-dap">Hỏi đáp</Link>
        </nav>
        <Link className={`button button--secondary ${styles.top}`} to="/#noi-dung">
          Lên đầu trang <ArrowUp size={16} aria-hidden="true" />
        </Link>
      </div>
    </footer>
  )
}
