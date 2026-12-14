<script setup lang="ts">
import { ref } from 'vue'

definePageMeta({
  layout: false,
})

const { login, clearSession, getPortalPath } = useAuth()
const { isDark, toggleTheme } = useTheme()

const identifier = ref('')
const password = ref('')
const showPassword = ref(false)
const submitting = ref(false)
const errorMessage = ref('')

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object') {
    const errObj = error as {
      data?: { message?: string | string[] }
      message?: string
    }
    const apiMessage = errObj.data?.message
    if (Array.isArray(apiMessage) && apiMessage.length > 0) {
      return apiMessage.join(' ')
    }
    if (typeof apiMessage === 'string' && apiMessage.trim().length > 0) {
      return apiMessage
    }
    if (typeof errObj.message === 'string' && errObj.message.trim().length > 0) {
      return errObj.message
    }
  }
  return fallback
}

async function handleSubmit() {
  errorMessage.value = ''

  const trimmedIdentifier = identifier.value.trim()
  if (!trimmedIdentifier || !password.value) {
    errorMessage.value = 'Please enter your email or ID number and password.'
    return
  }

  submitting.value = true

  try {
    const loggedInUser = await login(trimmedIdentifier, password.value)
    const targetPath = getPortalPath(loggedInUser.role)

    if (targetPath === '/login') {
      clearSession()
      errorMessage.value = 'Your account role does not have an assigned portal yet.'
      return
    }

    await navigateTo(targetPath)
  } catch (error: unknown) {
    errorMessage.value = extractErrorMessage(
      error,
      'Unable to sign in. Please check your credentials and try again.',
    )
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <main class="login-page" :class="{ 'dark-mode': isDark }">
    <div class="login-shell">
      <div class="login-topbar">
        <div class="brand-lockup">
          <span class="brand-badge">AE</span>
          <div>
            <strong>AttendEase</strong>
            <span>COLLEGE ATTENDANCE SYSTEM</span>
          </div>
        </div>

        <button
          type="button"
          class="theme-toggle"
          :aria-label="isDark ? 'Switch to light mode' : 'Switch to dark mode'"
          @click="toggleTheme"
        >
          {{ isDark ? '☀' : '☾' }}
        </button>
      </div>

      <section class="login-card">
        <header class="card-header">
          <h1>Sign in to AttendEase</h1>
          <p>
            Use your institutional email address or ID number to access your
            Student or Teacher portal.
          </p>
        </header>

        <div v-if="errorMessage" class="error-banner" role="alert">
          {{ errorMessage }}
        </div>

        <form class="login-form" @submit.prevent="handleSubmit">
          <div class="form-group">
            <label for="identifier">Email or ID Number</label>
            <input
              id="identifier"
              v-model="identifier"
              type="text"
              autocomplete="username"
              placeholder="e.g. maria.santos@attendease.edu or 2025-0142"
              :disabled="submitting"
              required
            />
          </div>

          <div class="form-group">
            <label for="password">Password</label>
            <div class="password-field">
              <input
                id="password"
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="current-password"
                placeholder="Enter your password"
                :disabled="submitting"
                required
              />
              <button
                type="button"
                class="toggle-password"
                :disabled="submitting"
                @click="showPassword = !showPassword"
              >
                {{ showPassword ? 'Hide' : 'Show' }}
              </button>
            </div>
          </div>

          <button type="submit" class="submit-button" :disabled="submitting">
            {{ submitting ? 'Signing in...' : 'Sign In' }}
          </button>
        </form>

        <footer class="card-footer">
          <p>
            You will be redirected automatically to your assigned portal based
            on your account role.
          </p>
        </footer>
      </section>
    </div>
  </main>
</template>

<style scoped>
.login-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: var(--background);
  color: var(--text);
}

.login-shell {
  width: 100%;
  max-width: 440px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.login-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.brand-lockup {
  display: flex;
  align-items: center;
  gap: 12px;
}

.brand-badge {
  width: 38px;
  height: 38px;
  border-radius: 6px;
  background: var(--sidebar);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.5px;
}

.brand-lockup > div {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.brand-lockup strong {
  font-size: 18px;
  font-weight: 700;
  color: var(--text);
  line-height: 1.1;
}

.brand-lockup > div span {
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.8px;
  color: var(--muted);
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
  border-color: var(--primary);
}

.login-card {
  width: 100%;
  padding: 32px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 6px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.card-header h1 {
  margin: 0 0 8px;
  font-size: 22px;
  font-weight: 700;
  color: var(--text);
}

.card-header p {
  margin: 0;
  font-size: 13px;
  line-height: 1.55;
  color: var(--muted);
}

.error-banner {
  padding: 12px 14px;
  border-radius: 4px;
  background: #fee2e2;
  border: 1px solid #fecaca;
  color: #b42318;
  font-size: 13px;
  line-height: 1.45;
}

.dark-mode .error-banner {
  background: rgba(180, 35, 24, 0.18);
  border-color: rgba(248, 113, 113, 0.35);
  color: #fca5a5;
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.form-group label {
  font-size: 13px;
  font-weight: 600;
  color: var(--text);
}

.form-group input {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--background);
  color: var(--text);
  font: inherit;
  font-size: 14px;
  outline: none;
}

.form-group input:focus {
  border-color: var(--primary);
}

.form-group input:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

.password-field {
  position: relative;
  display: flex;
  align-items: center;
}

.password-field input {
  padding-right: 64px;
}

.toggle-password {
  position: absolute;
  right: 8px;
  padding: 4px 8px;
  border: none;
  background: transparent;
  color: var(--primary);
  font-size: 12px;
  font-weight: 600;
}

.toggle-password:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.submit-button {
  width: 100%;
  margin-top: 4px;
  padding: 11px 16px;
  border: 1px solid var(--primary);
  border-radius: 4px;
  background: var(--primary);
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
}

.submit-button:hover:not(:disabled) {
  opacity: 0.92;
}

.submit-button:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

.card-footer {
  padding-top: 14px;
  border-top: 1px solid var(--border);
}

.card-footer p {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--muted);
  text-align: center;
}

@media (max-width: 480px) {
  .login-card {
    padding: 24px 20px;
  }
}
</style>
