type ApiFetchOptions = Omit<NonNullable<Parameters<typeof $fetch>[1]>, 'baseURL'>

function getHttpStatus(error: unknown): number | undefined {
  if (!error || typeof error !== 'object') return undefined
  const errObj = error as {
    response?: { status?: number }
    statusCode?: number
    status?: number
  }
  return errObj.response?.status ?? errObj.statusCode ?? errObj.status
}

export function useApi() {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase
  const route = useRoute()
  const { token, clearSession } = useAuth()

  async function apiFetch<T>(
    path: string,
    options: ApiFetchOptions = {},
  ): Promise<T> {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`

    const headers = new Headers(options.headers as HeadersInit | undefined)
    if (token.value && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token.value}`)
    }

    try {
      return (await $fetch<T>(normalizedPath, {
        ...options,
        baseURL: apiBase,
        headers,
      })) as T
    } catch (error: unknown) {
      if (getHttpStatus(error) === 401 && normalizedPath !== '/auth/login') {
        clearSession()
        if (route.path !== '/login') {
          await navigateTo('/login')
        }
      }
      throw error
    }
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
