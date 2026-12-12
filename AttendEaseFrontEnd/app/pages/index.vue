<template>
  <main class="portal-landing">
    <section class="portal-card">
      <div class="portal-header">
        <h1>AttendEase</h1>
        <p>Select a portal to continue.</p>
      </div>

      <div class="portal-links">
        <NuxtLink to="/student" class="portal-link">
          Go to Student Portal
        </NuxtLink>

        <NuxtLink to="/teacher" class="portal-link secondary">
          Go to Teacher Portal
        </NuxtLink>
      </div>
    </section>
  </main>
</template>

<style scoped>
.portal-landing {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: var(--background);
}

.portal-card {
  width: 100%;
  max-width: 420px;
  padding: 32px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 6px;
  text-align: center;
}

.portal-header h1 {
  margin: 0 0 8px;
  color: var(--text);
  font-size: 28px;
  font-weight: 700;
}

.portal-header p {
  margin: 0 0 24px;
  color: var(--muted);
  font-size: 14px;
}

.portal-links {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.portal-link {
  display: block;
  padding: 12px 16px;
  border-radius: 4px;
  background: var(--primary);
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
  border: 1px solid var(--primary);
}

.portal-link.secondary {
  background: var(--pale-blue);
  color: var(--sidebar);
  border-color: var(--border);
}

.portal-link:hover {
  opacity: 0.92;
}
</style>
