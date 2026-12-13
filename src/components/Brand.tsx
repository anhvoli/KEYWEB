import { Layers3 } from 'lucide-react'
import { Link } from 'react-router'

export function Brand() {
  return (
    <Link to="/" className="brand" aria-label="ShopWeb, trang chủ">
      <span className="brand-mark"><Layers3 size={21} strokeWidth={2.3} aria-hidden="true" /></span>
      <span>Shop<span className="brand-accent">Web</span></span>
    </Link>
  )
}
