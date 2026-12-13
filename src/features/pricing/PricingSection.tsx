import { Calculator, Check, Clock3, Ticket } from 'lucide-react'
import { useState } from 'react'
import { formatVnd, membershipTiers, planIds, plans } from '../../data/plans'
import type { MembershipTier } from '../../data/plans'
import { useShopStore } from '../../stores/useShopStore'
import styles from './PricingSection.module.css'

const planGroups = [
  { id: 'time', name: 'Thuê theo thời hạn', description: 'Chọn thời gian sử dụng theo giờ hoặc ngày.', Icon: Clock3 },
  { id: 'credits', name: 'Thuê theo lượt', description: 'Chọn gói có số lượt xem báo cáo cố định.', Icon: Ticket },
] as const

export function PricingSection() {
  const selectedPlanId = useShopStore((state) => state.selectedPlanId)
  const selectPlan = useShopStore((state) => state.selectPlan)
  const [tier, setTier] = useState<MembershipTier>(membershipTiers[0])
  const plan = plans[selectedPlanId]
  const savings = Math.round(plan.price * tier.discount / 100)

  return (
    <section className={`section ${styles.section}`} id="bang-gia" aria-labelledby="pricing-heading">
      <div className="container">
        <div className="section-heading">
          <h2 id="pricing-heading">Chọn gói thuê</h2>
          <p>Chọn gói và hạng thành viên để thử tính giá với bảng giá minh họa.</p>
        </div>
        <div className={styles.inner}>
          <div className={styles.plans}>
            {planGroups.map(({ id, name, description, Icon }) => (
              <div className={styles.group} key={id}>
                <div className={styles.groupHeading}>
                  <span className={styles.icon}><Icon size={22} aria-hidden="true" /></span>
                  <div><h3>{name}</h3><p>{description}</p></div>
                </div>
                <div className={styles.options} role="group" aria-label={name}>
                  {planIds.filter((planId) => plans[planId].group === id).map((planId) => (
                    <button key={planId} type="button" aria-pressed={planId === selectedPlanId} onClick={() => selectPlan(planId)}>
                      <span>{plans[planId].duration}<small>{formatVnd(plans[planId].price)}</small></span>
                      <span className={styles.check}><Check size={13} aria-hidden="true" /></span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className={styles.calculator}>
            <h3><Calculator size={22} aria-hidden="true" /> Dự tính chi phí</h3>
            <p>Hạng thành viên</p>
            <div className={styles.tiers} role="group" aria-label="Hạng thành viên">
              {membershipTiers.map((item) => (
                <button key={item.id} type="button" aria-pressed={tier.id === item.id} onClick={() => setTier(item)}>
                  {item.label}<small>{item.discount ? `−${item.discount}%` : 'Giá gốc'}</small>
                </button>
              ))}
            </div>
            <dl className={styles.breakdown} aria-live="polite">
              <div><dt>Gói đã chọn</dt><dd>{plan.duration}</dd></div>
              <div><dt>Giá gốc</dt><dd>{formatVnd(plan.price)}</dd></div>
              <div><dt>Giảm giá</dt><dd>{formatVnd(savings)}</dd></div>
              <div className={styles.total}><dt>Tổng dự kiến</dt><dd>{formatVnd(plan.price - savings)}</dd></div>
            </dl>
          </div>
        </div>
      </div>
    </section>
  )
}
