<script setup lang="ts">
defineProps<{
  title: string
  value: string | number
  description?: string
  icon?: string
}>()
</script>

<template>
  <div class="stat-card">
    <div class="stat-card-header">
      <span class="stat-title">{{ title }}</span>
      <span v-if="icon" class="stat-icon">{{ icon }}</span>
    </div>

    <div class="stat-value">
      {{ value }}
    </div>

    <p v-if="description" class="stat-description">
      {{ description }}
    </p>
  </div>
</template>


<style scoped>
.stat-card {
  min-width: 0;
  padding: 20px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 4px;
}

.stat-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.stat-title {
  color: var(--muted);
  font-size: 14px;
  font-weight: 500;
}

.stat-icon {
  display: none;
}

.stat-value {
  margin-bottom: 8px;
  color: var(--text);
  font-size: 28px;
  font-weight: 700;
}

.stat-description {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}
</style>
