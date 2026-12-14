const THEME_COOKIE_NAME = 'attendease_theme_dark'
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365

export function useTheme() {
  const isDark = useCookie<boolean>(THEME_COOKIE_NAME, {
    default: () => false,
    sameSite: 'lax',
    path: '/',
    maxAge: ONE_YEAR_SECONDS,
  })

  function toggleTheme() {
    isDark.value = !isDark.value
  }

  return {
    isDark,
    toggleTheme,
  }
}
