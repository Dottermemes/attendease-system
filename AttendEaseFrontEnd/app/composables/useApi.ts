type ApiFetchOptions = Omit<NonNullable<Parameters<typeof $fetch>[1]>, 'baseURL'>

export function useApi() {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase
  const devStudentToken = config.public.devStudentToken
  const devTeacherToken = config.public.devTeacherToken

  function resolveDevToken(path: string): string | undefined {
    const normalized = path.startsWith('/') ? path : `/${path}`

    if (normalized === '/student' || normalized.startsWith('/student/')) {
      return devStudentToken || undefined
    }

    if (normalized === '/teacher' || normalized.startsWith('/teacher/')) {
      return devTeacherToken || undefined
    }

    return undefined
  }

  function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`
    const token = resolveDevToken(normalizedPath)

    const headers = new Headers(options.headers as HeadersInit | undefined)
    if (token && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`)
    }

    return $fetch<T>(normalizedPath, {
      ...options,
      baseURL: apiBase,
      headers,
    }) as Promise<T>
  }

  return {
    apiBase,
    apiFetch,
    get: <T>(
      path: string,
      query?: ApiFetchOptions['query'],
      options: ApiFetchOptions = {},
    ) => apiFetch<T>(path, { ...options, method: 'GET', query }),
    post: <T>(
      path: string,
      body?: ApiFetchOptions['body'],
      options: ApiFetchOptions = {},
    ) => apiFetch<T>(path, { ...options, method: 'POST', body }),
    patch: <T>(
      path: string,
      body?: ApiFetchOptions['body'],
      options: ApiFetchOptions = {},
    ) => apiFetch<T>(path, { ...options, method: 'PATCH', body }),
    put: <T>(
      path: string,
      body?: ApiFetchOptions['body'],
      options: ApiFetchOptions = {},
    ) => apiFetch<T>(path, { ...options, method: 'PUT', body }),
    del: <T>(path: string, options: ApiFetchOptions = {}) =>
      apiFetch<T>(path, { ...options, method: 'DELETE' }),
  }
}
