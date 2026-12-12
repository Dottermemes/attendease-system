
<script setup lang="ts">
defineProps<{
  pageTitle: string
  role: 'teacher' | 'student'
  userName: string
  isDark: boolean
}>()

defineEmits<{
  toggleTheme: []
}>()
</script>

<template>
  <header class="topbar">
    <div class="page-heading">
      <h1>{{ pageTitle }}</h1>
    </div>

    <div class="topbar-right">
      <span class="semester">
        1st Semester 2026-2027
      </span>

      <div class="user-info">
        <strong>{{ userName }}</strong>
        <span>{{ role === 'teacher' ? 'Teacher' : 'Student' }}</span>
      </div>

      <button
        class="theme-toggle"
        @click="$emit('toggleTheme')"
        :aria-label="isDark ? 'Switch to light mode' : 'Switch to dark mode'"
      >
        {{ isDark ? '☀' : '☾' }}
      </button>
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
