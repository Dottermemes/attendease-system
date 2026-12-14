export default defineNuxtRouteMiddleware(async (to) => {
  const path = to.path.replace(/\/+$/, '') || '/'
  const {
    token,
    user,
    fetchMe,
    getPortalPath,
    isStudentRole,
    isTeacherRole,
  } = useAuth()

  if (token.value && !user.value) {
    await fetchMe()
  }

  const currentUser = user.value

  if (path === '/login') {
    if (currentUser) {
      const target = getPortalPath(currentUser.role)
      if (target !== '/login') {
        return navigateTo(target)
      }
    }
    return
  }

  if (!currentUser) {
    return navigateTo('/login')
  }

  if (path === '/') {
    return navigateTo(getPortalPath(currentUser.role))
  }

  if (path === '/student' || path.startsWith('/student/')) {
    if (!isStudentRole(currentUser.role)) {
      return navigateTo(getPortalPath(currentUser.role))
    }
    return
  }

  if (path === '/teacher' || path.startsWith('/teacher/')) {
    if (!isTeacherRole(currentUser.role)) {
      return navigateTo(getPortalPath(currentUser.role))
    }
    return
  }
})
