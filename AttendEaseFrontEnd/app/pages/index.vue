<script setup lang="ts">
import { onMounted } from 'vue'

definePageMeta({
  layout: false,
})

const { token, user, fetchMe, getPortalPath } = useAuth()

onMounted(async () => {
  if (token.value && !user.value) {
    await fetchMe()
  }

  const destination = user.value ? getPortalPath(user.value.role) : '/login'
  await navigateTo(destination, { replace: true })
})
</script>

<template>
  <main class="portal-redirect">
    <section class="redirect-card">
      <h1>AttendEase</h1>
      <p>Redirecting to your portal...</p>
    </section>
  </main>
</template>

<style scoped>
.portal-redirect {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: var(--background);
}

.redirect-card {
  width: 100%;
  max-width: 360px;
  padding: 28px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 6px;
  text-align: center;
}

.redirect-card h1 {
  margin: 0 0 8px;
  color: var(--text);
  font-size: 24px;
  font-weight: 700;
}

.redirect-card p {
  margin: 0;
  color: var(--muted);
  font-size: 14px;
}
</style>
