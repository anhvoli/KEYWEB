import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router'

export function NotFoundPage() {
  return (
    <div className="container not-found">
      <h1>Không tìm thấy trang</h1>
      <p>Đường dẫn này không có trên ShopWeb.</p>
      <Link className="button button--primary" to="/">
        <ArrowLeft size={18} aria-hidden="true" /> Về trang chủ
      </Link>
    </div>
  )
}
