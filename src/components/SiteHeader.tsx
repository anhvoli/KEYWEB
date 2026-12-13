import { CircleHelp, Menu, Search, UserRound, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent, RefObject } from 'react'
import { Link, useNavigate } from 'react-router'
import { Brand } from './Brand'
import { ThemeSwitcher } from './ThemeSwitcher'
import styles from './SiteHeader.module.css'

type HeaderProps = {
  isMenuOpen: boolean
  menuButton: RefObject<HTMLButtonElement | null>
  onToggleMenu: () => void
}

export function SiteHeader({ isMenuOpen, menuButton, onToggleMenu }: HeaderProps) {
  const navigate = useNavigate()
  const input = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        input.current?.focus()
      }
    }

    window.addEventListener('keydown', focusSearch)
    return () => window.removeEventListener('keydown', focusSearch)
  }, [])

  function searchTools(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const terms = query.trim()
    const search = terms ? new URLSearchParams({ q: terms }).toString() : ''
    navigate({ pathname: '/', search, hash: '#cong-cu' })
  }

  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <div className={styles.mobileBrand}>
          <button className={styles.menu} ref={menuButton} type="button" aria-label={isMenuOpen ? 'Đóng menu' : 'Mở menu'} aria-controls="menu-chinh" aria-expanded={isMenuOpen} onClick={onToggleMenu}>
            {isMenuOpen ? <X size={21} aria-hidden="true" /> : <Menu size={21} aria-hidden="true" />}
          </button>
          <Brand />
        </div>
        <form className={styles.search} role="search" aria-label="Tìm nhanh công cụ" onSubmit={searchTools}>
          <button type="submit" aria-label="Tìm kiếm"><Search size={19} aria-hidden="true" /></button>
          <label className="sr-only" htmlFor="tim-nhanh">Tìm nhanh công cụ</label>
          <input id="tim-nhanh" ref={input} type="search" placeholder="Tìm kiếm nhanh công cụ…" value={query} onChange={(event) => setQuery(event.target.value)} />
          <kbd aria-hidden="true">Ctrl K</kbd>
        </form>
        <div className={styles.actions}>
          <ThemeSwitcher />
          <Link className={styles.help} to="/#hoi-dap" aria-label="Trợ giúp" title="Trợ giúp"><CircleHelp size={19} aria-hidden="true" /></Link>
          <Link className={styles.account} to="/#ho-so-mau">
            <span><UserRound size={17} aria-hidden="true" /></span>
            <strong>Hồ sơ mẫu</strong>
          </Link>
        </div>
      </div>
    </header>
  )
}
