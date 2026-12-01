import {
    createContext,
    useContext,
    useEffect,
    useState
} from 'react'

const ThemeContext = createContext(null)

const STORAGE_KEY = 'land-stewardz-theme'

const validThemes = ['light', 'dark', 'system']

function getSavedTheme() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY)

        return validThemes.includes(saved)
            ? saved
            : 'system'
    } catch {
        return 'system'
    }
}

function getSystemTheme() {
    return window.matchMedia(
        '(prefers-color-scheme: dark)'
    ).matches
        ? 'dark'
        : 'light'
}

export function ThemeProvider({ children }) {
    const [theme, setTheme] = useState(getSavedTheme)

    const [systemTheme, setSystemTheme] =
        useState(getSystemTheme)

    const resolvedTheme =
        theme === 'system' ? systemTheme : theme

    useEffect(() => {
        const media = window.matchMedia(
            '(prefers-color-scheme: dark)'
        )

        function handleChange(event) {
            setSystemTheme(
                event.matches ? 'dark' : 'light'
            )
        }

        media.addEventListener('change', handleChange)

        return () => {
            media.removeEventListener(
                'change',
                handleChange
            )
        }
    }, [])

    useEffect(() => {
        document.documentElement.dataset.theme =
            resolvedTheme

        document.documentElement.style.colorScheme =
            resolvedTheme
    }, [resolvedTheme])

    useEffect(() => {
        try {
            localStorage.setItem(STORAGE_KEY, theme)
        } catch {
            // Theme still works if storage is unavailable.
        }
    }, [theme])

    function changeTheme(nextTheme) {
        if (validThemes.includes(nextTheme)) {
            setTheme(nextTheme)
        }
    }

    return (
        <ThemeContext.Provider
            value={{
                theme,
                resolvedTheme,
                setTheme: changeTheme
            }}
        >
            {children}
        </ThemeContext.Provider>
    )
}

export function useTheme() {
    const context = useContext(ThemeContext)

    if (!context) {
        throw new Error(
            'useTheme must be used inside ThemeProvider.'
        )
    }

    return context
}
