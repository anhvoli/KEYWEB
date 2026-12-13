import { Search, SearchX, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { planIds, plans } from '../../data/plans'
import type { PlanId } from '../../data/plans'
import { tools } from '../../data/tools'
import { normalizeSearch } from '../../lib/normalizeSearch'
import { ToolCard } from './ToolCard'
import styles from './CatalogSection.module.css'

export function CatalogSection() {
  const { key, search } = useLocation()
  const submittedQuery = new URLSearchParams(search).get('q') ?? ''
  const [query, setQuery] = useState(submittedQuery)
  const [filter, setFilter] = useState<'all' | PlanId>('all')

  useEffect(() => {
    setQuery(submittedQuery)
    setFilter('all')
  }, [key, submittedQuery])

  const terms = normalizeSearch(query).split(/\s+/).filter(Boolean)
  const results = tools.filter((tool) => {
    const searchableText = normalizeSearch(`${tool.name} ${tool.category} ${tool.description} ${plans[tool.planId].label}`)
    return (filter === 'all' || tool.planId === filter) && terms.every((term) => searchableText.includes(term))
  })

  return (
    <section className={`section ${styles.section}`} id="cong-cu" aria-labelledby="catalog-heading">
      <div className="container">
        <div className="section-heading">
          <h2 id="catalog-heading">Danh mục công cụ</h2>
          <p>Tìm công cụ phù hợp và xem các lựa chọn thuê theo thời hạn hoặc theo lượt.</p>
        </div>
        <div className={styles.controls}>
          <div className={styles.filters} role="group" aria-label="Hình thức thuê">
            <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>Tất cả</button>
            {planIds.map((id) => (
              <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>{plans[id].label}</button>
            ))}
          </div>
          <div className={styles.search}>
            <Search size={19} aria-hidden="true" />
            <label className="sr-only" htmlFor="tim-cong-cu">Tìm công cụ</label>
            <input id="tim-cong-cu" type="search" placeholder="Tìm công cụ…" value={query} onChange={(event) => setQuery(event.target.value)} />
            {query && <button type="button" aria-label="Xóa từ khóa" onClick={() => setQuery('')}><X size={17} aria-hidden="true" /></button>}
          </div>
        </div>
        <p className={styles.count} role="status">Hiển thị {results.length} / {tools.length} công cụ</p>
        {results.length > 0 ? (
          <div className={styles.grid}>{results.map((tool) => <ToolCard key={tool.id} tool={tool} />)}</div>
        ) : (
          <div className={styles.empty}>
            <SearchX size={28} aria-hidden="true" />
            <h3>Không tìm thấy công cụ</h3>
            <p>Thử từ khóa khác hoặc đổi hình thức thuê.</p>
            <button className="button button--secondary" type="button" onClick={() => { setQuery(''); setFilter('all') }}>Xóa bộ lọc</button>
          </div>
        )}
      </div>
    </section>
  )
}
