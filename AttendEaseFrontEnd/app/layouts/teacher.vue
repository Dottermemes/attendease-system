<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import AppSidebar from '~/components/common/AppSidebar.vue'
import AppHeader from '~/components/common/AppHeader.vue'
import type {
  EarlyWarningRegisterResponse,
  TeachingLoadResponse,
} from '~/types'

const route = useRoute()
const { get } = useApi()
const { profile, setTeacherInfo, setActiveWarningsCount } = useTeacherProfile()

const pageTitles: Record<string, string> = {
  '/teacher': 'Dashboard',
  '/teacher/class-management': 'Class Management',
  '/teacher/attendance': 'Attendance',
  '/teacher/subjects': 'Subjects',
  '/teacher/calendar': 'Calendar',
  '/teacher/early-warning': 'Early Warning',
  '/teacher/concerns': 'Concerns',
}

function resolvePageTitle(path: string): string {
  const normalized = path.replace(/\/+$/, '') || '/'
  return pageTitles[normalized] ?? 'Dashboard'
}

const activePage = ref(resolvePageTitle(route.path))
const isDark = ref(false)

const userName = computed(() => profile.value?.fullName ?? 'Faculty')
const warningCount = computed(() => profile.value?.activeWarningsCount ?? 0)

watch(
  () => route.path,
  (path) => {
    activePage.value = resolvePageTitle(path)
  },
  { immediate: true },
)

onMounted(async () => {
  if (profile.value && profile.value.id > 0) return

  const [loadResult, warningsResult] = await Promise.allSettled([
    get<TeachingLoadResponse>('/teacher/subjects'),
    get<EarlyWarningRegisterResponse>('/teacher/early-warnings'),
  ])

  if (loadResult.status === 'fulfilled') {
    setTeacherInfo(loadResult.value.teacher)
  }

  if (warningsResult.status === 'fulfilled') {
    setActiveWarningsCount(warningsResult.value.summary.activeWarnings)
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
  <div class="teacher-layout" :class="{ 'dark-mode': isDark }">
    <AppSidebar
      role="teacher"
      :active-page="activePage"
      :warning-count="warningCount"
      @navigate="handleNavigate"
    />

    <div class="teacher-main">
      <AppHeader
        :page-title="activePage"
        role="teacher"
        :user-name="userName"
        :is-dark="isDark"
        @toggle-theme="toggleTheme"
      />

      <main class="teacher-content">
        <slot />
      </main>
    </div>
  </div>
</template>
