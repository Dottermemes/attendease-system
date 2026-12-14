<script setup lang="ts">
const props = defineProps<{
  role: 'teacher' | 'student'
  activePage: string
  warningCount?: number
  sectionLabel?: string
  roleSubtitle?: string
}>()

const emit = defineEmits<{
  navigate: [page: string]
}>()

const route = useRoute()
const router = useRouter()

const teacherMenu = [
  { name: 'Dashboard', icon: '⌂', path: '/teacher' },
  { name: 'Class Management', icon: '▤', path: '/teacher/class-management' },
  { name: 'Attendance', icon: '✓', path: '/teacher/attendance' },
  { name: 'Subjects', icon: '...', path: '/teacher/subjects' },
  { name: 'Calendar', icon: '▦', path: '/teacher/calendar' },
  { name: 'Early Warning', icon: '⚠', path: '/teacher/early-warning' },
  { name: 'Concerns', icon: '!', path: '/teacher/concerns' }
]

const studentMenu = [
  { name: 'Dashboard', icon: '⌂', path: '/student' },
  { name: 'Attendance', icon: '✓', path: '/student/attendance' },
  { name: 'Subjects', icon: '...', path: '/student/subjects' },
  { name: 'Calendar', icon: '▦', path: '/student/calendar' },
  { name: 'Early Warning', icon: '⚠', path: '/student/early-warning' },
  { name: 'Action Center', icon: '!', path: '/student/action-center' }
]

const menu = computed(() =>
  props.role === 'teacher' ? teacherMenu : studentMenu
)

function navigateToPage(item: { name: string; path?: string }) {
  emit('navigate', item.name)

  if (item.path) {
    router.push(item.path)
  }
}

function isActive(item: { name: string; path?: string }) {
  if (item.path) {
    const normalizedRoute = route.path.replace(/\/+$/, '') || '/'
    const normalizedItem = item.path.replace(/\/+$/, '') || '/'
    return normalizedRoute === normalizedItem
  }

  return props.activePage === item.name
}

const footerSubtitle = computed(() => {
  const section = props.sectionLabel || 'BSIT 2A'
  const detail =
    props.roleSubtitle ||
    (props.role === 'teacher' ? 'Faculty' : 'View-only access')
  return `${section} · ${detail}`
})
</script>

<template>
  <aside class="sidebar">
    <div class="brand">
      <h2>AttendEase</h2>
      <span>COLLEGE ATTENDANCE SYSTEM</span>
    </div>

    <div class="portal-label">
      {{ role.toUpperCase() }} PORTAL
    </div>

    <nav class="navigation">
      <button
        v-for="item in menu"
        :key="item.name"
        class="nav-item"
        :class="{ active: isActive(item) }"
        @click="navigateToPage(item)"
      >
        <span class="nav-icon">{{ item.icon }}</span>
        <span>{{ item.name }}</span>

        <span
          v-if="item.name === 'Early Warning' && warningCount"
          class="warning-count"
        >
          {{ warningCount }}
        </span>
      </button>
    </nav>

    <div class="sidebar-footer">
      <strong>College of Computing</strong>
      <span>{{ footerSubtitle }}</span>
    </div>
  </aside>
</template>

<style scoped>
.sidebar {
  width: 240px;
  min-width: 240px;
  height: 100vh;
  position: sticky;
  top: 0;
  align-self: flex-start;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  padding: 24px 16px;
  background: #1E59CB;
  color: #FFFFFF;
  overflow-y: auto;
}

.brand {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 32px;
}

.brand h2 {
  margin: 0;
  font-size: 24px;
  font-weight: 700;
}

.brand span {
  font-size: 10px;
  letter-spacing: 0.8px;
  opacity: 0.8;
}

.portal-label {
  margin-bottom: 12px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 1px;
  opacity: 0.8;
}

.navigation {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.nav-item {
  width: 100%;
  min-height: 42px;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border: 1px solid transparent;
  border-radius: 4px;
  background: transparent;
  color: #FFFFFF;
  text-align: left;
  font-size: 14px;
  transition: background 0.2s;
  cursor: pointer;
}

.nav-item:hover {
  background: rgba(255, 255, 255, 0.12);
}

.nav-item.active {
  background: #EDF4FF;
  color: #1E59CB;
  font-weight: 600;
}

.nav-icon {
  width: 20px;
  text-align: center;
}

.warning-count {
  margin-left: auto;
  padding: 2px 7px;
  border-radius: 10px;
  background: #B42318;
  color: #FFFFFF;
  font-size: 11px;
}

.sidebar-footer {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin-top: auto;
  padding-top: 20px;
  font-size: 12px;
}

.sidebar-footer span {
  opacity: 0.8;
}

@media (max-width: 768px) {
  .sidebar {
    position: static;
    width: 100%;
    min-width: 0;
    height: auto;
    min-height: auto;
    padding: 16px;
    overflow-y: visible;
  }

  .sidebar-footer {
    display: none;
  }
}
</style>
