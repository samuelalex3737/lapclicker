import { Moon, Sun } from 'lucide-react'
import { useUi } from '../store/ui.ts'
import { IconButton } from '../ui/Button.tsx'

export function ThemeToggle() {
  const theme = useUi((s) => s.theme)
  const toggle = useUi((s) => s.toggleTheme)
  const dark = theme === 'dark'
  return (
    <IconButton label={dark ? 'Switch to light mode' : 'Switch to dark mode'} variant="plain" onClick={toggle}>
      {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </IconButton>
  )
}
