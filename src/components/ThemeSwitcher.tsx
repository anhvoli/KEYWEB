import { Monitor, Moon, Sun } from 'lucide-react'
import { useShopStore } from '../stores/useShopStore'
import type { Theme } from '../stores/useShopStore'
import styles from './SiteHeader.module.css'

const themes = [
  { id: 'light', label: 'Giao diện sáng', Icon: Sun },
  { id: 'dark', label: 'Giao diện tối', Icon: Moon },
  { id: 'system', label: 'Giao diện theo thiết bị', Icon: Monitor },
] satisfies { id: Theme; label: string; Icon: typeof Sun }[]

export function ThemeSwitcher() {
  const theme = useShopStore((state) => state.theme)
  const setTheme = useShopStore((state) => state.setTheme)

  return (
    <div className={styles.theme} role="group" aria-label="Giao diện">
      {themes.map(({ id, label, Icon }) => (
        <button key={id} type="button" aria-label={label} aria-pressed={theme === id} title={label} onClick={() => setTheme(id)}>
          <Icon size={16} aria-hidden="true" />
        </button>
      ))}
    </div>
  )
}
