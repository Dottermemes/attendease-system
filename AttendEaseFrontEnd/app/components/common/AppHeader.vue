<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  pageTitle: string
  role: 'teacher' | 'student'
  roleLabel?: string
  termLabel?: string
  userName: string
  isDark: boolean
}>()

defineEmits<{
  toggleTheme: []
  logout: []
}>()

const displayRole = computed(
  () => props.roleLabel || (props.role === 'teacher' ? 'Teacher' : 'Student'),
)
const displayTerm = computed(() => props.termLabel || '1st Semester 2026-2027')
</script>

<template>
  <header class="topbar">
    <div class="page-heading">
      <h1>{{ pageTitle }}</h1>
    </div>

    <div class="topbar-right">
      <span class="semester">
        {{ displayTerm }}
      </span>

      <div class="user-info">
        <strong>{{ userName }}</strong>
        <span>{{ displayRole }}</span>
      </div>

      <div class="topbar-actions">
        <button
          type="button"
          class="theme-toggle"
          :aria-label="isDark ? 'Switch to light mode' : 'Switch to dark mode'"
          @click="$emit('toggleTheme')"
        >
          {{ isDark ? '☀' : '☾' }}
        </button>

        <button
          type="button"
          class="logout-button"
          @click="$emit('logout')"
        >
          Logout
        </button>
      </div>
    </div>
  </header>
</template>

<style scoped>
.topbar {
  width: 100%;
  min-height: 76px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 12px 24px;
  background: var(--surface);
  border-bottom: 1px solid var(--border);
}

.page-heading h1 {
  margin: 0;
  color: var(--text);
  font-size: 22px;
  font-weight: 700;
}

.topbar-right {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 24px;
}

.semester {
  color: var(--muted);
  font-size: 13px;
  white-space: nowrap;
}

.user-info {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 120px;
}

.user-info strong {
  color: var(--text);
  font-size: 13px;
  font-weight: 600;
}

.user-info span {
  color: var(--muted);
  font-size: 12px;
}

.topbar-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.theme-toggle {
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--surface);
  color: var(--text);
  font-size: 18px;
}

.theme-toggle:hover {
  background: var(--pale-blue);
  color: var(--sidebar);
}

.logout-button {
  height: 36px;
  padding: 0 12px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--surface);
  color: var(--text);
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
}

.logout-button:hover {
  border-color: var(--absent);
  color: var(--absent);
  background: rgba(180, 35, 24, 0.06);
}

@media (max-width: 768px) {
  .topbar {
    align-items: flex-start;
    flex-direction: column;
    gap: 12px;
    padding: 16px;
  }

  .topbar-right {
    width: 100%;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px;
  }

  .page-heading h1 {
    font-size: 20px;
  }
}
</style>
