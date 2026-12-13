import { useEffect, useRef, useState } from 'react'
import { Outlet, useLocation } from 'react-router'
import { SiteFooter } from '../components/SiteFooter'
import { SiteHeader } from '../components/SiteHeader'
import { SiteSidebar } from '../components/SiteSidebar'
import styles from './PublicLayout.module.css'

export function PublicLayout() {
  const { hash, key, pathname } = useLocation()
  const [isMenuOpen, setMenuOpen] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)

  function closeMenu() {
    setMenuOpen(false)
    if (isMenuOpen) menuButton.current?.focus()
  }

  useEffect(() => {
    if (hash) {
      document.getElementById(hash.slice(1))?.scrollIntoView()
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
  }, [hash, key, pathname])

  return (
    <div className={styles.frame} onKeyDown={(event) => {
      if (event.key === 'Escape' && isMenuOpen) closeMenu()
    }}>
      <a className="skip-link" href="#noi-dung">Đi tới nội dung</a>
      <aside className={styles.sidebar} id="menu-chinh" data-open={isMenuOpen}>
        <SiteSidebar onNavigate={closeMenu} />
      </aside>
      {isMenuOpen && <button className={styles.backdrop} type="button" tabIndex={-1} aria-label="Đóng menu bên ngoài" onClick={closeMenu} />}
      <div className={styles.workspace}>
        <SiteHeader isMenuOpen={isMenuOpen} menuButton={menuButton} onToggleMenu={() => setMenuOpen((open) => !open)} />
        <main id="noi-dung" tabIndex={-1}><Outlet /></main>
        <SiteFooter />
      </div>
    </div>
  )
}
