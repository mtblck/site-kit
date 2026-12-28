import { AlsoBy, PageLinks, ThemeToggle, useTheme } from 'site-kit'
import PAGES from './pages.json'

export function Page({ title, current }) {
  const [theme, toggle] = useTheme()
  return (
    <main>
      <h1>{title}</h1>
      <PageLinks pages={PAGES} current={current} />
      <ThemeToggle theme={theme} onToggle={toggle} />
      <AlsoBy slug="demo" />
    </main>
  )
}
