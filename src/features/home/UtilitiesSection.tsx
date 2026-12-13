import { ArrowRight, ChartNoAxesCombined, Download, Files, ListFilter } from 'lucide-react'
import { exportProfileCsv } from '../profile-demo/exportProfileCsv'
import styles from './UtilitiesSection.module.css'

export function UtilitiesSection() {
  return (
    <section className="section" aria-labelledby="utilities-heading">
      <div className="container">
        <div className="section-heading">
          <h2 id="utilities-heading">Tiện ích quản lý hồ sơ</h2>
        </div>
        <div className={styles.grid}>
          <article className={styles.card}>
            <span className={styles.icon}><ChartNoAxesCombined size={22} aria-hidden="true" /></span>
            <h3>Theo dõi thành tích</h3>
            <p>Xem thứ hạng và tỷ lệ thắng trong bản báo cáo hồ sơ.</p>
            <a href="#ho-so-mau">Xem hồ sơ mẫu <ArrowRight size={16} aria-hidden="true" /></a>
          </article>
          <article className={styles.card}>
            <span className={styles.icon}><ListFilter size={22} aria-hidden="true" /></span>
            <h3>Kiểm kê bộ sưu tập</h3>
            <p>Tìm công cụ thống kê trang phục, tài nguyên và vật phẩm.</p>
            <a href="#cong-cu">Xem danh mục <ArrowRight size={16} aria-hidden="true" /></a>
          </article>
          <article className={styles.card} id="bao-cao">
            <span className={styles.icon}><Files size={22} aria-hidden="true" /></span>
            <h3>Xuất báo cáo</h3>
            <p>Lưu dữ liệu mẫu dưới dạng CSV để mở bằng Excel hoặc Sheets.</p>
            <button type="button" onClick={exportProfileCsv}>Tải CSV mẫu <Download size={16} aria-hidden="true" /></button>
          </article>
        </div>
      </div>
    </section>
  )
}
