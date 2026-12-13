import { Archive, ArrowLeft, ChevronRight, History, KeyRound, LayoutGrid, Menu, Monitor, Search, Smartphone, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router'
import { ThemeSwitcher } from '../../components/ThemeSwitcher'
import styles from './AdminLayout.module.css'

const groups = [
  { title: 'Vận hành', pages: [
    { label: 'Thiết bị', path: '/admin', Icon: Monitor },
    { label: 'Nhật ký', path: '/admin/nhat-ky', Icon: History },
  ] },
  { title: 'Tài nguyên', pages: [
    { label: 'Quản lý key', path: '/admin/khoa', Icon: KeyRound },
  ] },
  { title: 'Tích hợp', pages: [
    { label: 'API Android', path: '/admin/api-android', Icon: Smartphone },
    { label: 'Anogs', path: '/admin/anogs', Icon: Archive },
  ] },
]

export function AdminLayout() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const [quickSearch, setQuickSearch] = useState('')
  const menuButton = useRef<HTMLButtonElement>(null)
  const searchInput = useRef<HTMLInputElement>(null)
  const activePath = pathname.replace(/\/+$/, '')
  const pageTitle = groups.flatMap(({ pages }) => pages).find(({ path }) => path === activePath)?.label ?? 'Quản trị'
  const showsDemoData = activePath !== '/admin/khoa' && activePath !== '/admin/anogs' && !activePath.startsWith('/admin/api-android')

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
    document.title = `${pageTitle} | ShopWeb Admin`
    return () => { document.title = 'ShopWeb — Công cụ quản lý hồ sơ game' }
  }, [pageTitle, pathname])

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        searchInput.current?.focus()
      }
    }

    window.addEventListener('keydown', focusSearch)
    return () => window.removeEventListener('keydown', focusSearch)
  }, [])

  function closeMenu() {
    setMenuOpen(false)
    if (menuOpen) menuButton.current?.focus()
  }

  function searchDevices(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const query = quickSearch.trim()
    navigate({ pathname: '/admin', search: query ? new URLSearchParams({ q: query }).toString() : '' })
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  return (
    <div className={styles.frame} onKeyDown={(event) => {
      if (event.key === 'Escape' && menuOpen) closeMenu()
    }}>
      <a className="skip-link" href="#admin-content">Đi tới nội dung quản trị</a>
      <aside className={styles.sidebar} id="admin-menu" data-open={menuOpen}>
        <Link className={styles.brand} to="/admin" onClick={closeMenu}>
          <span className={styles.brandIcon}><LayoutGrid size={19} aria-hidden="true" /></span>
          <span><strong>ShopWeb</strong><small>Quản trị</small></span>
        </Link>
        <nav className={styles.nav} aria-label="Menu quản trị">
          {groups.map(({ title, pages }) => (
            <div key={title} className={styles.navGroup}>
              <p>{title}</p>
              {pages.map(({ label, path, Icon }) => (
                <Link key={path} to={path} aria-current={path === activePath ? 'page' : undefined} onClick={closeMenu}>
                  <Icon size={18} aria-hidden="true" /> {label}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <Link className={styles.back} to="/"><ArrowLeft size={17} aria-hidden="true" /> Về ShopWeb</Link>
      </aside>
      {menuOpen && <button className={styles.backdrop} type="button" tabIndex={-1} aria-label="Đóng menu quản trị bên ngoài" onClick={closeMenu} />}
      <div className={styles.workspace}>
        <header className={styles.header}>
          <div className={styles.breadcrumb}>
            <button className={styles.menuButton} type="button" ref={menuButton} aria-label={menuOpen ? 'Đóng menu quản trị' : 'Mở menu quản trị'} aria-controls="admin-menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
              {menuOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
            </button>
            <span>Quản trị</span><ChevronRight size={14} aria-hidden="true" /><strong>{pageTitle}</strong>
          </div>
          <form className={styles.search} role="search" aria-label="Tìm nhanh trong quản trị" onSubmit={searchDevices}>
            <button type="submit" aria-label="Tìm thiết bị"><Search size={17} aria-hidden="true" /></button>
            <label className="sr-only" htmlFor="admin-search">Tìm nhanh thiết bị</label>
            <input id="admin-search" type="search" ref={searchInput} value={quickSearch} onChange={(event) => setQuickSearch(event.target.value)} placeholder="Tìm nhanh thiết bị…" />
            <kbd aria-hidden="true">Ctrl K</kbd>
          </form>
          <div className={styles.actions}>
            <ThemeSwitcher />
            {showsDemoData && <span className={styles.demo}><span aria-hidden="true" /> Dữ liệu mẫu</span>}
          </div>
        </header>
        <main className={styles.main} id="admin-content" tabIndex={-1}><Outlet /></main>
      </div>
    </div>
  )
}
