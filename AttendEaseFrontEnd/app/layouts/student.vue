<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import AppSidebar from '~/components/common/AppSidebar.vue'
import AppHeader from '~/components/common/AppHeader.vue'
import type { StudentDashboardOverviewResponse } from '~/types'

const route = useRoute()
const { get } = useApi()
const { user, logout, formatRoleLabel } = useAuth()
const { isDark, toggleTheme } = useTheme()
const { defaultMonth } = useDefaultDates()
const { profile, setStudentProfile } = useStudentProfile()

const pageTitles: Record<string, string> = {
  '/student': 'Dashboard',
  '/student/attendance': 'Attendance',
  '/student/subjects': 'Subjects',
  '/student/calendar': 'Calendar',
  '/student/early-warning': 'Early Warning',
  '/student/action-center': 'Action Center',
}

function resolvePageTitle(path: string): string {
  const normalized = path.replace(/\/+$/, '') || '/'
  return pageTitles[normalized] ?? 'Dashboard'
}

const activePage = ref(resolvePageTitle(route.path))

const userName = computed(
  () => user.value?.fullName ?? profile.value?.fullName ?? 'Student',
)
const roleLabel = computed(() => formatRoleLabel(user.value?.role) || 'Student')
const sectionLabel = computed(
  () =>
    profile.value?.section ||
    user.value?.section ||
    user.value?.sections?.[0] ||
    'Enrolled',
)
const termLabel = computed(() => {
  const sem = profile.value?.semester || '1st Semester'
  const ay = profile.value?.academicYear || '2026-2027'
  return `${sem} ${ay}`
})
const warningCount = computed(() => profile.value?.activeWarningsCount ?? 0)

watch(
  () => route.path,
  (path) => {
    activePage.value = resolvePageTitle(path)
  },
  { immediate: true },
)

onMounted(async () => {
  if (profile.value && profile.value.semester) return

  try {
    const data = await get<StudentDashboardOverviewResponse>(
      '/student/dashboard/overview',
      { month: defaultMonth },
    )
    setStudentProfile(data.student, data.academicTerm)
  } catch {
    // Keep graceful fallback values if API is unreachable
  }
})

const handleNavigate = (page: string) => {
  activePage.value = page
}

const handleLogout = async () => {
  await logout()
}
</script>

<template>
  <div class="student-layout" :class="{ 'dark-mode': isDark }">
    <AppSidebar
      role="student"
      :active-page="activePage"
      :warning-count="warningCount"
      :section-label="sectionLabel"
      role-subtitle="View-only access"
      @navigate="handleNavigate"
    />

    <div class="student-main">
      <AppHeader
        :page-title="activePage"
        role="student"
        :role-label="roleLabel"
        :term-label="termLabel"
        :user-name="userName"
        :is-dark="isDark"
        @toggle-theme="toggleTheme"
        @logout="handleLogout"
      />

      <main class="student-content">
        <slot />
      </main>
    </div>
  </div>
</template>
