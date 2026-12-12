<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import AppSidebar from '~/components/common/AppSidebar.vue'
import AppHeader from '~/components/common/AppHeader.vue'
import type { StudentDashboardOverviewResponse } from '~/types'

const route = useRoute()
const { get } = useApi()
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
const isDark = ref(false)

const userName = computed(() => profile.value?.fullName ?? 'Student')
const warningCount = computed(() => profile.value?.activeWarningsCount ?? 0)

watch(
  () => route.path,
  (path) => {
    activePage.value = resolvePageTitle(path)
  },
  { immediate: true },
)

onMounted(async () => {
  if (profile.value) return

  try {
    const data = await get<StudentDashboardOverviewResponse>(
      '/student/dashboard/overview',
      { month: '2026-09' },
    )
    setStudentProfile(data.student)
  } catch {
    // Keep graceful fallback values if API is unreachable or token is unset
  }
})

const handleNavigate = (page: string) => {
  activePage.value = page
}

const toggleTheme = () => {
  isDark.value = !isDark.value
}
</script>

<template>
  <div class="student-layout" :class="{ 'dark-mode': isDark }">
    <AppSidebar
      role="student"
      :active-page="activePage"
      :warning-count="warningCount"
      @navigate="handleNavigate"
    />

    <div class="student-main">
      <AppHeader
        :page-title="activePage"
        role="student"
        :user-name="userName"
        :is-dark="isDark"
        @toggle-theme="toggleTheme"
      />

      <main class="student-content">
        <slot />
      </main>
    </div>
  </div>
</template>
