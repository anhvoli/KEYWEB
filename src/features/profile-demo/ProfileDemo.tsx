import { Download, Gamepad2 } from 'lucide-react'
import { useState } from 'react'
import { sampleProfile } from '../../data/sampleProfile'
import { exportProfileCsv } from './exportProfileCsv'
import styles from './ProfileDemo.module.css'

type ProfileGroup = (typeof sampleProfile.groups)[number]

export function ProfileDemo() {
  const [group, setGroup] = useState<ProfileGroup>(sampleProfile.groups[0])

  return (
    <section className={`section ${styles.section}`} id="ho-so-mau" aria-labelledby="profile-heading">
      <div className={`container ${styles.inner}`}>
        <div className="section-heading">
          <h2 id="profile-heading">Khám phá một hồ sơ mẫu</h2>
          <p>Xem cách ShopWeb trình bày thành tích, bộ sưu tập và túi đồ từ dữ liệu giả lập.</p>
          <button className="button button--primary" type="button" onClick={exportProfileCsv}><Download size={18} aria-hidden="true" /> Tải CSV mẫu</button>
        </div>
        <div className={styles.panel}>
          <div className={styles.header}>
            <span className={styles.avatar}><Gamepad2 size={27} aria-hidden="true" /></span>
            <div><h3>{sampleProfile.player}</h3><p>{sampleProfile.game} · {sampleProfile.id}</p></div>
          </div>
          <div className={styles.groups} role="group" aria-label="Nhóm dữ liệu hồ sơ mẫu">
            {sampleProfile.groups.map((item) => (
              <button key={item.id} type="button" aria-pressed={group.id === item.id} onClick={() => setGroup(item)}>{item.label}</button>
            ))}
          </div>
          <dl className={styles.fields} aria-label={group.label} aria-live="polite">
            {group.fields.map(({ label, value }) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
        </div>
      </div>
    </section>
  )
}
