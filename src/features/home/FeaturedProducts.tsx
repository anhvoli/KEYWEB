import { tools } from '../../data/tools'
import { ToolCard } from '../catalog/ToolCard'
import styles from './FeaturedProducts.module.css'

const featuredIds = new Set(['rank', 'inventory', 'collection', 'profile'])
const featuredProducts = tools.filter(({ id }) => featuredIds.has(id))

export function FeaturedProducts() {
  return (
    <section className={`container ${styles.section}`} id="san-pham" aria-labelledby="products-heading">
      <h1 id="products-heading">Sản phẩm</h1>
      <div className={styles.grid}>
        {featuredProducts.map((tool) => {
          if (tool.id === 'rank') {
            return (
              <ToolCard
                key={tool.id}
                tool={{ ...tool, name: 'Liên Quân Mobile', artColor: '#202e50' }}
                coverImage={`${import.meta.env.BASE_URL}images/lien-quan-mobile.png`}
                heading="h2"
              />
            )
          }

          return <ToolCard key={tool.id} tool={tool} heading="h2" />
        })}
      </div>
    </section>
  )
}
