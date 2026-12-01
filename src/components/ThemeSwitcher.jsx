
import {
    Sun,
    Moon,
    Monitor,
    CheckCircle2,
    Circle,
    Palette
} from 'lucide-react'

import { useTheme } from '../context/ThemeContext'
import './ThemeSwitcher.css'

const themeOptions = [
    {
        value: 'light',
        label: 'Light',
        Icon: Sun
    },
    {
        value: 'dark',
        label: 'Dark',
        Icon: Moon
    },
    {
        value: 'system',
        label: 'System',
        Icon: Monitor
    }
]

export default function ThemeSwitcher() {
    const {
        theme,
        resolvedTheme,
        setTheme
    } = useTheme()

    return (
        <section
            className="theme-switcher"
            aria-labelledby="appearance-title"
        >
            <div className="theme-switcher-heading">
                <Palette size={24} />

                <h3 id="appearance-title">
                    APPEARANCE
                </h3>
            </div>

            <p>
                Choose how Land Stewardz looks
                on your device.
            </p>

            <div
                className="theme-options"
                role="group"
                aria-label="Appearance preference"
            >
                {themeOptions.map(
                    ({ value, label, Icon }) => {
                        const selected = theme === value

                        return (
                            <button
                                key={value}
                                type="button"
                                className={`theme-option ${
                                    selected ? 'selected' : ''
                                }`}
                                aria-pressed={selected}
                                onClick={() => setTheme(value)}
                            >
                                <Icon size={28} />

                                <span>{label}</span>

                                {selected ? (
                                    <CheckCircle2 size={17} />
                                ) : (
                                    <Circle size={17} />
                                )}
                            </button>
                        )
                    }
                )}
            </div>

            <small
                className="theme-description"
                aria-live="polite"
            >
                {theme === 'system'
                    ? `Following your device: ${resolvedTheme} mode.`
                    : `${theme === 'dark' ? 'Dark' : 'Light'} mode selected.`}
            </small>
        </section>
    )
}
