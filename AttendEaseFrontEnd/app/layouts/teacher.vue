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
const { user, logout, formatRoleLabel } = useAuth()
const { isDark, toggleTheme } = useTheme()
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

const userName = computed(
  () => user.value?.fullName ?? profile.value?.fullName ?? 'Faculty',
)
const roleLabel = computed(() => {
  if (user.value?.role) {
    return formatRoleLabel(user.value.role)
  }
  if (profile.value?.role === 'adviser') return 'Class Adviser'
  return 'Faculty'
})
const sectionLabel = computed(() => {
  const sections =
    profile.value?.sections && profile.value.sections.length > 0
      ? profile.value.sections
      : user.value?.sections ?? []
  if (sections.length > 0) return sections.join(', ')
  return user.value?.section || 'Assigned Sections'
})
const roleSubtitle = computed(() => {
  const r = user.value?.role ?? profile.value?.role
  return r === 'adviser' ? 'Class adviser' : 'Faculty'
})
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
  const needsTeachingLoad = !profile.value || !profile.value.semester
  const [loadResult, warningsResult] = await Promise.allSettled([
    needsTeachingLoad
      ? get<TeachingLoadResponse>('/teacher/subjects')
      : Promise.resolve(null),
    get<EarlyWarningRegisterResponse>('/teacher/early-warnings'),
  ])

  if (loadResult.status === 'fulfilled' && loadResult.value) {
    setTeacherInfo(loadResult.value.teacher, {
      semester: loadResult.value.academicTerm.semester,
      academicYear: loadResult.value.academicTerm.academicYear,
      sections: loadResult.value.summary.sections,
    })
  }

  if (warningsResult.status === 'fulfilled') {
    setActiveWarningsCount(warningsResult.value.summary.activeWarnings)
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
  <div class="teacher-layout" :class="{ 'dark-mode': isDark }">
    <AppSidebar
      role="teacher"
      :active-page="activePage"
      :warning-count="warningCount"
      :section-label="sectionLabel"
      :role-subtitle="roleSubtitle"
      @navigate="handleNavigate"
    />

    <div class="teacher-main">
      <AppHeader
        :page-title="activePage"
        role="teacher"
        :role-label="roleLabel"
        :term-label="termLabel"
        :user-name="userName"
        :is-dark="isDark"
        @toggle-theme="toggleTheme"
        @logout="handleLogout"
      />

      <main class="teacher-content">
        <slot />
      </main>
    </div>
  </div>
</template>
