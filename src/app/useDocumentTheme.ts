import { useLayoutEffect } from 'react'
import { useShopStore } from '../stores/useShopStore'

export function useDocumentTheme() {
  const theme = useShopStore((state) => state.theme)

  useLayoutEffect(() => {
    const systemTheme = window.matchMedia('(prefers-color-scheme: dark)')
    function applyTheme() {
      document.documentElement.dataset.theme = theme === 'system'
        ? (systemTheme.matches ? 'dark' : 'light')
        : theme
    }

    applyTheme()
    if (theme === 'system') {
      systemTheme.addEventListener('change', applyTheme)
      return () => systemTheme.removeEventListener('change', applyTheme)
    }
  }, [theme])
}
