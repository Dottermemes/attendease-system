import type { AuthUserProfile, LoginResponse, UserRole } from '~/types'

const AUTH_COOKIE_NAME = 'attendease_token'
const AUTH_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 8 // 8h (matches backend JWT expiry)

export function isStudentRole(role: UserRole | null | undefined): boolean {
  return role === 'student'
}

export function isTeacherRole(role: UserRole | null | undefined): boolean {
  return role === 'faculty' || role === 'adviser'
}

export function getPortalPathForRole(role: UserRole | null | undefined): string {
  if (isStudentRole(role)) return '/student'
  if (isTeacherRole(role)) return '/teacher'
  return '/login'
}

export function formatUserRoleLabel(role: UserRole | null | undefined): string {
  switch (role) {
    case 'adviser':
      return 'Class Adviser'
    case 'faculty':
      return 'Faculty'
    case 'student':
      return 'Student'
    case 'admin':
      return 'Administrator'
    default:
      return ''
  }
}

export function useAuth() {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase

  const token = useCookie<string | null>(AUTH_COOKIE_NAME, {
    default: () => null,
    sameSite: 'lax',
    path: '/',
    maxAge: AUTH_COOKIE_MAX_AGE_SECONDS,
  })

  const user = useState<AuthUserProfile | null>('auth-user', () => null)
  const hydrated = useState<boolean>('auth-hydrated', () => false)

  const { clearStudentProfile } = useStudentProfile()
  const { setTeacherInfo, clearTeacherProfile } = useTeacherProfile()

  const isAuthenticated = computed(() => Boolean(token.value && user.value))

  function clearSession() {
    token.value = null
    user.value = null
    hydrated.value = false
    clearStudentProfile()
    clearTeacherProfile()
  }

  async function fetchMe(force = false): Promise<AuthUserProfile | null> {
    if (!token.value) {
      user.value = null
      hydrated.value = true
      return null
    }

    if (!force && hydrated.value && user.value) {
      return user.value
    }

    try {
      const profile = await ($fetch<AuthUserProfile>('/auth/me', {
        baseURL: apiBase,
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token.value}`,
        },
      }) as Promise<AuthUserProfile>)

      user.value = profile
      hydrated.value = true

      if (isTeacherRole(profile.role)) {
        setTeacherInfo({
          id: profile.userId,
          fullName: profile.fullName,
          role: profile.role,
        })
      }

      return profile
    } catch (error: unknown) {
      const status =
        (error as { response?: { status?: number }; statusCode?: number; status?: number })
          ?.response?.status ??
        (error as { statusCode?: number; status?: number })?.statusCode ??
        (error as { status?: number })?.status

      if (status === 401 || status === 403) {
        clearSession()
      } else {
        user.value = null
      }

      hydrated.value = true
      return null
    }
  }

  async function login(
    identifier: string,
    password: string,
  ): Promise<AuthUserProfile> {
    const response = await ($fetch<LoginResponse>('/auth/login', {
      baseURL: apiBase,
      method: 'POST',
      body: {
        identifier: identifier.trim(),
        password,
      },
    }) as Promise<LoginResponse>)

    clearStudentProfile()
    clearTeacherProfile()

    token.value = response.accessToken
    user.value = response.user
    hydrated.value = true

    if (isTeacherRole(response.user.role)) {
      setTeacherInfo({
        id: response.user.userId,
        fullName: response.user.fullName,
        role: response.user.role,
      })
    }

    return response.user
  }

  async function logout(options: { redirect?: boolean } = {}) {
    clearSession()

    if (options.redirect !== false) {
      await navigateTo('/login')
    }
  }

  return {
    token,
    user,
    hydrated,
    isAuthenticated,
    fetchMe,
    login,
    logout,
    clearSession,
    getPortalPath: getPortalPathForRole,
    formatRoleLabel: formatUserRoleLabel,
    isStudentRole,
    isTeacherRole,
  }
}
