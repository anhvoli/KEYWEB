import { ArrowUpRight } from 'lucide-react'
import { formatVnd, plans } from '../../data/plans'
import type { ShopTool } from '../../data/tools'
import { useShopStore } from '../../stores/useShopStore'
import styles from './CatalogSection.module.css'

type ToolCardProps = {
  tool: ShopTool
  heading?: 'h2' | 'h3'
  coverImage?: string
}

export function ToolCard({ tool, heading: Heading = 'h3', coverImage }: ToolCardProps) {
  const selectPlan = useShopStore((state) => state.selectPlan)
  const plan = plans[tool.planId]

  return (
    <article className={styles.card}>
      <div className={styles.art} style={{ backgroundColor: tool.artColor }}>
        {coverImage ? (
          <img className={styles.coverImage} src={coverImage} alt="" />
        ) : (
          <div className={styles.artTile} style={{ backgroundPosition: tool.artPosition }} aria-hidden="true" />
        )}
        <span className={styles.category}>{tool.category}</span>
      </div>
      <div className={styles.cardBody}>
        <Heading>{tool.name}</Heading>
        <p>{tool.description}</p>
        <div className={styles.cardFooter}>
          <span><small>{plan.label}</small><strong>{formatVnd(plan.price)}</strong></span>
          <a className={styles.cardLink} href="#bang-gia" onClick={() => selectPlan(tool.planId)} aria-label={`Xem gói ${plan.label.toLowerCase()} cho ${tool.name.toLowerCase()}`}>
            Xem gói <ArrowUpRight size={16} aria-hidden="true" />
          </a>
        </div>
      </div>
    </article>
  )
}
