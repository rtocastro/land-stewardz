
import { Sun, Moon, Monitor } from 'lucide-react'
import { useTheme } from '../context/ThemeContext'
import './QuickThemeSwitcher.css'

const options = [
    {
        value: 'light',
        label: 'Light mode',
        Icon: Sun
    },
    {
        value: 'dark',
        label: 'Dark mode',
        Icon: Moon
    },
    {
        value: 'system',
        label: 'System appearance',
        Icon: Monitor
    }
]

export default function QuickThemeSwitcher() {
    const { theme, resolvedTheme, setTheme } = useTheme()

    return (
        <div
            className="quick-theme-switcher"
            role="group"
            aria-label="Appearance preference"
        >
            {options.map(({ value, label, Icon }) => (
                <button
                    key={value}
                    type="button"
                    className={`quick-theme-button ${
                        theme === value ? 'selected' : ''
                    }`}
                    aria-label={label}
                    aria-pressed={theme === value}
                    title={
                        value === 'system'
                            ? `System appearance (${resolvedTheme})`
                            : label
                    }
                    onClick={() => setTheme(value)}
                >
                    <Icon size={18} aria-hidden="true" />
                </button>
            ))}
        </div>
    )
}
