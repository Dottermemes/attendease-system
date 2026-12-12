<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import StatusBadge from '~/components/common/StatusBadge.vue'
import type {
  AssignedSubjectItem,
  AssignedSubjectsResponse,
  CreateMonitoringLogResponse,
  EarlyWarningDetailResponse,
  EarlyWarningRegisterItem,
  EarlyWarningRegisterResponse,
  UpdateWarningStatusResponse,
  WarningRiskLevelValue,
} from '~/types'

definePageMeta({
  layout: 'teacher',
})

const { get, post, patch } = useApi()
const { setActiveWarningsCount } = useTeacherProfile()

const subjects = ref<AssignedSubjectItem[]>([])
const registerData = ref<EarlyWarningRegisterResponse | null>(null)
const loading = ref(true)
const errorMessage = ref('')

// Filters
const searchQuery = ref('')
const subjectFilter = ref<string>('all')
const statusFilter = ref<string>('open')
const riskFilter = ref<string>('all')

// Detail modal state
const modalOpen = ref(false)
const detailLoading = ref(false)
const detailError = ref('')
const selectedDetail = ref<EarlyWarningDetailResponse | null>(null)
const activeActionTab = ref<'verify' | 'monitor' | 'log' | 'resolve' | 'status'>('verify')
const actionSubmitting = ref(false)
const actionFeedback = ref('')
const actionError = ref('')

// Faculty workflow form fields
const verifyNotes = ref('')
const verifyStartMonitoring = ref(false)
const verifyNextReviewDate = ref('')

const monitorNextReviewDate = ref('')
const monitorActionTaken = ref('')
const monitorNotes = ref('')

const logActionTaken = ref('')
const logNotes = ref('')
const logNextReviewDate = ref('')

const resolveNotes = ref('')
const quickStatus = ref<'acknowledged' | 'resolved'>('acknowledged')

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object') {
    const errObj = error as {
      data?: { message?: string | string[] }
      message?: string
    }
    const apiMsg = errObj.data?.message
    if (Array.isArray(apiMsg) && apiMsg.length > 0) return apiMsg.join(' ')
    if (typeof apiMsg === 'string' && apiMsg.trim().length > 0) return apiMsg
    if (typeof errObj.message === 'string' && errObj.message.trim().length > 0) {
      return errObj.message
    }
  }
  return fallback
}

async function loadWarnings() {
  loading.value = true
  errorMessage.value = ''

  try {
    const query: Record<string, string | number> = {}
    if (subjectFilter.value !== 'all') {
      query.subjectId = Number(subjectFilter.value)
    }
    if (searchQuery.value.trim()) {
      query.search = searchQuery.value.trim()
    }
    if (statusFilter.value !== 'open') {
      query.status = statusFilter.value
    }
    if (riskFilter.value !== 'all') {
      query.riskLevel = riskFilter.value
    }

    const data = await get<EarlyWarningRegisterResponse>(
      '/teacher/early-warnings',
      query,
    )
    registerData.value = data
    setActiveWarningsCount(data.summary.activeWarnings)
  } catch (error: unknown) {
    errorMessage.value = extractErrorMessage(
      error,
      'Unable to load early warning records from the server.',
    )
  } finally {
    loading.value = false
  }
}

async function loadSubjects() {
  try {
    const res = await get<AssignedSubjectsResponse>(
      '/teacher/early-warnings/subjects',
    )
    subjects.value = Array.isArray(res?.assignedSubjects)
      ? res.assignedSubjects
      : []
  } catch {
    // Non-blocking filter options load
  }
}

function resetActionForms(detail: EarlyWarningDetailResponse) {
  const w = detail.warning
  verifyNotes.value = w.monitoring.verificationNotes ?? ''
  verifyStartMonitoring.value = false
  verifyNextReviewDate.value = w.monitoring.nextReviewDate ?? ''

  monitorNextReviewDate.value = w.monitoring.nextReviewDate ?? ''
  monitorActionTaken.value = ''
  monitorNotes.value = ''

  logActionTaken.value = ''
  logNotes.value = ''
  logNextReviewDate.value = ''

  resolveNotes.value = ''
  quickStatus.value = w.warningStatus === 'acknowledged' ? 'resolved' : 'acknowledged'

  if (w.warningStatus === 'active') {
    activeActionTab.value = 'verify'
  } else if (w.warningStatus === 'acknowledged') {
    activeActionTab.value = 'monitor'
  } else if (w.warningStatus === 'monitoring' || w.warningStatus === 'escalated') {
    activeActionTab.value = 'log'
  } else {
    activeActionTab.value = 'status'
  }
}

async function fetchWarningDetail(warningId: number, resetForms = true) {
  detailLoading.value = true
  detailError.value = ''

  try {
    const detail = await get<EarlyWarningDetailResponse>(
      `/teacher/early-warnings/${warningId}`,
    )
    selectedDetail.value = detail
    if (resetForms) {
      resetActionForms(detail)
    }
  } catch (error: unknown) {
    detailError.value = extractErrorMessage(
      error,
      'Unable to load warning details.',
    )
  } finally {
    detailLoading.value = false
  }
}

async function openDetails(warning: EarlyWarningRegisterItem) {
  modalOpen.value = true
  selectedDetail.value = null
  actionFeedback.value = ''
  actionError.value = ''
  await fetchWarningDetail(warning.warningId, true)
}

function closeDetails() {
  modalOpen.value = false
  selectedDetail.value = null
  detailError.value = ''
  actionFeedback.value = ''
  actionError.value = ''
}

async function runVerify() {
  if (!selectedDetail.value) return
  actionSubmitting.value = true
  actionError.value = ''
  actionFeedback.value = ''

  try {
    const payload: Record<string, unknown> = {}
    if (verifyNotes.value.trim()) {
      payload.verificationNotes = verifyNotes.value.trim()
    }
    if (verifyStartMonitoring.value) {
      payload.startMonitoring = true
      if (verifyNextReviewDate.value) {
        payload.nextReviewDate = verifyNextReviewDate.value
      }
    }

    const res = await patch<UpdateWarningStatusResponse>(
      `/teacher/early-warnings/${selectedDetail.value.warning.warningId}/verify`,
      payload,
    )

    actionFeedback.value = res.message
    await Promise.all([
      fetchWarningDetail(selectedDetail.value.warning.warningId, true),
      loadWarnings(),
    ])
  } catch (error: unknown) {
    actionError.value = extractErrorMessage(error, 'Failed to verify warning.')
  } finally {
    actionSubmitting.value = false
  }
}

async function runStartMonitoring() {
  if (!selectedDetail.value) return
  if (!monitorNextReviewDate.value) {
    actionError.value = 'Next review date (YYYY-MM-DD) is required to start monitoring.'
    return
  }

  actionSubmitting.value = true
  actionError.value = ''
  actionFeedback.value = ''

  try {
    const payload: Record<string, unknown> = {
      nextReviewDate: monitorNextReviewDate.value,
    }
    if (monitorActionTaken.value.trim()) {
      payload.actionTaken = monitorActionTaken.value.trim()
    }
    if (monitorNotes.value.trim()) {
      payload.notes = monitorNotes.value.trim()
    }

    const res = await patch<UpdateWarningStatusResponse>(
      `/teacher/early-warnings/${selectedDetail.value.warning.warningId}/monitor`,
      payload,
    )

    actionFeedback.value = res.message
    await Promise.all([
      fetchWarningDetail(selectedDetail.value.warning.warningId, true),
      loadWarnings(),
    ])
  } catch (error: unknown) {
    actionError.value = extractErrorMessage(error, 'Failed to start monitoring.')
  } finally {
    actionSubmitting.value = false
  }
}

async function runAddMonitoringLog() {
  if (!selectedDetail.value) return
  if (!logActionTaken.value.trim()) {
    actionError.value = 'Action taken is required when adding a monitoring log.'
    return
  }

  actionSubmitting.value = true
  actionError.value = ''
  actionFeedback.value = ''

  try {
    const payload: Record<string, unknown> = {
      actionTaken: logActionTaken.value.trim(),
    }
    if (logNotes.value.trim()) {
      payload.notes = logNotes.value.trim()
    }
    if (logNextReviewDate.value) {
      payload.nextReviewDate = logNextReviewDate.value
    }

    const res = await post<CreateMonitoringLogResponse>(
      `/teacher/early-warnings/${selectedDetail.value.warning.warningId}/monitoring-logs`,
      payload,
    )

    actionFeedback.value = res.message
    logActionTaken.value = ''
    logNotes.value = ''
    logNextReviewDate.value = ''
    await Promise.all([
      fetchWarningDetail(selectedDetail.value.warning.warningId, false),
      loadWarnings(),
    ])
  } catch (error: unknown) {
    actionError.value = extractErrorMessage(error, 'Failed to record monitoring log.')
  } finally {
    actionSubmitting.value = false
  }
}

async function runResolveWarning() {
  if (!selectedDetail.value) return
  if (!resolveNotes.value.trim()) {
    actionError.value = 'Resolution notes are required to resolve a warning.'
    return
  }

  actionSubmitting.value = true
  actionError.value = ''
  actionFeedback.value = ''

  try {
    const res = await patch<UpdateWarningStatusResponse>(
      `/teacher/early-warnings/${selectedDetail.value.warning.warningId}/resolve`,
      { resolutionNotes: resolveNotes.value.trim() },
    )

    actionFeedback.value = res.message
    await Promise.all([
      fetchWarningDetail(selectedDetail.value.warning.warningId, true),
      loadWarnings(),
    ])
  } catch (error: unknown) {
    actionError.value = extractErrorMessage(error, 'Failed to resolve warning.')
  } finally {
    actionSubmitting.value = false
  }
}

async function runQuickStatusUpdate() {
  if (!selectedDetail.value) return
  actionSubmitting.value = true
  actionError.value = ''
  actionFeedback.value = ''

  try {
    const res = await patch<UpdateWarningStatusResponse>(
      `/teacher/early-warnings/${selectedDetail.value.warning.warningId}/status`,
      { status: quickStatus.value },
    )

    actionFeedback.value = res.message
    await Promise.all([
      fetchWarningDetail(selectedDetail.value.warning.warningId, true),
      loadWarnings(),
    ])
  } catch (error: unknown) {
    actionError.value = extractErrorMessage(error, 'Failed to update warning status.')
  } finally {
    actionSubmitting.value = false
  }
}

const warnings = computed(() =>
  Array.isArray(registerData.value?.warnings) ? registerData.value.warnings : [],
)
const summary = computed(() => registerData.value?.summary)

function formatRiskLabel(level: WarningRiskLevelValue) {
  if (level === 'high') return 'High Risk'
  if (level === 'moderate') return 'Moderate Risk'
  return 'Low Risk'
}

function getRiskClass(level: WarningRiskLevelValue) {
  if (level === 'high') return 'high-risk'
  if (level === 'moderate') return 'at-risk'
  return 'low-risk'
}

function formatStatusBadge(
  status: string,
): 'Present' | 'Absent' | 'Late' | 'Excused' | 'No Class' | 'Not Recorded' {
  const normalized = status.trim().toLowerCase()
  if (normalized === 'present') return 'Present'
  if (normalized === 'absent') return 'Absent'
  if (normalized === 'late') return 'Late'
  if (normalized === 'excused') return 'Excused'
  if (normalized === 'no class' || normalized === 'no_class') return 'No Class'
  return 'Not Recorded'
}

function formatDate(date: string | null) {
  if (!date) return '—'
  const iso = date.includes('T') ? date : `${date}T00:00:00`
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

let searchTimer: ReturnType<typeof setTimeout> | null = null
watch(searchQuery, () => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    loadWarnings()
  }, 250)
})

watch([subjectFilter, statusFilter, riskFilter], () => {
  loadWarnings()
})

onMounted(async () => {
  await Promise.all([loadSubjects(), loadWarnings()])
})
</script>

<template>
  <div class="early-warning-page">
    <div class="page-heading">
      <div>
        <h1>Early Warning Register</h1>
        <p>Monitor tiered student attendance warnings, verify cases, log follow-ups, and resolve cases.</p>
      </div>
    </div>

    <div v-if="registerData?.countingRule" class="warning-notice">
      <strong>Early Warning Rule</strong>
      <p>{{ registerData.countingRule }}</p>
    </div>

    <div v-if="errorMessage" class="feedback-banner error-banner">
      <span>{{ errorMessage }}</span>
      <button type="button" class="retry-button" @click="loadWarnings">
        Retry
      </button>
    </div>

    <!-- Tiered Summary Cards -->
    <div class="summary-grid">
      <div class="summary-card">
        <p>Active Warnings</p>
        <h2>{{ summary?.activeWarnings ?? 0 }}</h2>
        <span>
          Active: {{ summary?.byStatus.active ?? 0 }} · Monitoring: {{ summary?.byStatus.monitoring ?? 0 }}
        </span>
      </div>

      <div class="summary-card">
        <p>High Risk</p>
        <h2 class="high-risk-number">{{ summary?.byRiskLevel.high ?? 0 }}</h2>
        <span>Critical intervention tier</span>
      </div>

      <div class="summary-card">
        <p>Moderate Risk</p>
        <h2 class="at-risk-number">{{ summary?.byRiskLevel.moderate ?? 0 }}</h2>
        <span>At-risk warning tier</span>
      </div>

      <div class="summary-card">
        <p>Low Risk</p>
        <h2 class="low-risk-number">{{ summary?.byRiskLevel.low ?? 0 }}</h2>
        <span>
          Acknowledged: {{ summary?.byStatus.acknowledged ?? 0 }} · Escalated: {{ summary?.byStatus.escalated ?? 0 }}
        </span>
      </div>
    </div>

    <section class="warning-section">
      <div class="section-header">
        <div>
          <h2>Students Requiring Attention</h2>
          <p>Review tiered risk assessments and manage post-verification monitoring.</p>
        </div>

        <span class="record-count">
          {{ warnings.length }} Records
        </span>
      </div>

      <div class="filters">
        <input
          v-model="searchQuery"
          type="text"
          placeholder="Search student name, ID, or subject..."
        />

        <select v-model="subjectFilter" aria-label="Filter by subject">
          <option value="all">All Subjects</option>
          <option v-for="subj in subjects" :key="subj.id" :value="String(subj.id)">
            {{ subj.code }} - {{ subj.name }}
          </option>
        </select>

        <select v-model="statusFilter" aria-label="Filter by workflow status">
          <option value="open">Open Warnings</option>
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="acknowledged">Acknowledged</option>
          <option value="monitoring">Monitoring</option>
          <option value="escalated">Escalated</option>
          <option value="resolved">Resolved</option>
        </select>

        <select v-model="riskFilter" aria-label="Filter by risk level">
          <option value="all">All Risk Levels</option>
          <option value="high">High Risk</option>
          <option value="moderate">Moderate Risk</option>
          <option value="low">Low Risk</option>
        </select>
      </div>

      <div class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Student</th>
              <th>Subject</th>
              <th>Absences / Rate</th>
              <th>Standing</th>
              <th>Workflow Status</th>
              <th>Risk Level</th>
              <th>Action</th>
            </tr>
          </thead>

          <tbody>
            <tr v-if="loading && warnings.length === 0">
              <td colspan="7" class="empty-row">
                Loading early warning records...
              </td>
            </tr>

            <tr
              v-for="warning in warnings"
              :key="warning.warningId"
            >
              <td>
                <strong>{{ warning.studentName }}</strong>
                <small>{{ warning.studentNumber }}</small>
              </td>

              <td>
                <strong>{{ warning.subjectCode }}</strong>
                <small>{{ warning.subjectName }} · {{ warning.section }}</small>
              </td>

              <td>
                <strong>{{ warning.riskAssessment.consecutiveAbsences }} consecutive</strong>
                <small>
                  {{ warning.riskAssessment.totalAbsences }}/{{ warning.riskAssessment.heldSessionsCount }}
                  ({{ warning.riskAssessment.absenceRatePercent }}%) ·
                  Last: {{ formatDate(warning.riskAssessment.latestAbsenceDate) }}
                </small>
              </td>

              <td>
                <strong>{{ warning.standing }}</strong>
                <small>{{ warning.riskAssessment.rangeLabel }}</small>
              </td>

              <td>
                <span class="status-pill" :class="`ws-${warning.warningStatus}`">
                  {{ warning.warningStatus }}
                </span>
                <small v-if="warning.monitoring.nextReviewDate">
                  Review: {{ formatDate(warning.monitoring.nextReviewDate) }}
                </small>
              </td>

              <td>
                <span
                  class="risk-badge"
                  :class="getRiskClass(warning.riskAssessment.level)"
                >
                  {{ formatRiskLabel(warning.riskAssessment.level) }}
                </span>
              </td>

              <td>
                <button type="button" class="view-button" @click="openDetails(warning)">
                  Manage / Details
                </button>
              </td>
            </tr>

            <tr v-if="!loading && warnings.length === 0">
              <td colspan="7" class="empty-row">
                No warning records found matching your filters.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Warning Detail & Faculty Workflow Modal -->
    <div
      v-if="modalOpen"
      class="modal-overlay"
      @click.self="closeDetails"
    >
      <section class="details-modal">
        <div class="modal-header">
          <div>
            <h2>Early Warning Case Details</h2>
            <p v-if="selectedDetail">
              {{ selectedDetail.warning.studentName }} ({{ selectedDetail.warning.studentNumber }})
              · {{ selectedDetail.warning.subjectCode }} - {{ selectedDetail.warning.subjectName }}
            </p>
          </div>

          <button type="button" class="close-button" @click="closeDetails">×</button>
        </div>

        <div v-if="detailLoading && !selectedDetail" class="empty-row">
          Loading case details...
        </div>

        <div v-else-if="detailError" class="feedback-banner error-banner">
          <span>{{ detailError }}</span>
        </div>

        <template v-else-if="selectedDetail">
          <div class="student-details">
            <div>
              <span>Standing &amp; Status</span>
              <strong>
                {{ selectedDetail.warning.standing }} ({{ selectedDetail.warning.warningStatus }})
              </strong>
            </div>

            <div>
              <span>Risk Tier</span>
              <strong :class="`${getRiskClass(selectedDetail.warning.riskAssessment.level)}-text`">
                {{ selectedDetail.warning.riskAssessment.rangeLabel }}
              </strong>
            </div>

            <div>
              <span>Absences / Rate</span>
              <strong>
                {{ selectedDetail.warning.riskAssessment.consecutiveAbsences }} consecutive ·
                {{ selectedDetail.warning.riskAssessment.totalAbsences }}/{{ selectedDetail.warning.riskAssessment.heldSessionsCount }}
                ({{ selectedDetail.warning.riskAssessment.absenceRatePercent }}%)
              </strong>
            </div>

            <div>
              <span>Recovery Streak / Next Review</span>
              <strong>
                {{ selectedDetail.warning.monitoring.recoveryStreak }} sessions
                · {{ formatDate(selectedDetail.warning.monitoring.nextReviewDate) }}
              </strong>
            </div>
          </div>

          <div class="basis-box">
            <strong>Trigger Basis</strong>
            <p>{{ selectedDetail.warning.riskAssessment.basis }}</p>
            <p v-if="selectedDetail.warning.monitoring.verificationNotes">
              <strong>Verification Notes:</strong> {{ selectedDetail.warning.monitoring.verificationNotes }}
            </p>
            <p v-if="selectedDetail.warning.monitoring.resolutionNotes">
              <strong>Resolution Notes:</strong> {{ selectedDetail.warning.monitoring.resolutionNotes }}
            </p>
          </div>

          <!-- Faculty Action Controls -->
          <div class="workflow-section">
            <h3>Faculty Actions</h3>

            <div v-if="actionFeedback" class="feedback-banner success-banner">
              <span>{{ actionFeedback }}</span>
            </div>

            <div v-if="actionError" class="feedback-banner error-banner">
              <span>{{ actionError }}</span>
            </div>

            <div v-if="selectedDetail.warning.warningStatus === 'resolved'" class="resolved-note">
              This warning has been resolved on {{ formatDate(selectedDetail.warning.resolvedAt) }}.
            </div>

            <template v-else>
              <div class="action-tabs">
                <button
                  type="button"
                  class="tab-btn"
                  :class="{ active: activeActionTab === 'verify' }"
                  @click="activeActionTab = 'verify'"
                >
                  Verify
                </button>
                <button
                  type="button"
                  class="tab-btn"
                  :class="{ active: activeActionTab === 'monitor' }"
                  @click="activeActionTab = 'monitor'"
                >
                  Start Monitoring
                </button>
                <button
                  type="button"
                  class="tab-btn"
                  :class="{ active: activeActionTab === 'log' }"
                  @click="activeActionTab = 'log'"
                >
                  Add Log
                </button>
                <button
                  type="button"
                  class="tab-btn"
                  :class="{ active: activeActionTab === 'resolve' }"
                  @click="activeActionTab = 'resolve'"
                >
                  Resolve
                </button>
                <button
                  type="button"
                  class="tab-btn"
                  :class="{ active: activeActionTab === 'status' }"
                  @click="activeActionTab = 'status'"
                >
                  Quick Status
                </button>
              </div>

              <!-- Verify Form -->
              <form
                v-if="activeActionTab === 'verify'"
                class="action-form"
                @submit.prevent="runVerify"
              >
                <div class="form-group">
                  <label for="verify-notes">Verification Notes (optional)</label>
                  <textarea
                    id="verify-notes"
                    v-model="verifyNotes"
                    rows="2"
                    maxlength="500"
                    placeholder="Notes after reviewing attendance records..."
                  ></textarea>
                </div>

                <label class="inline-checkbox">
                  <input v-model="verifyStartMonitoring" type="checkbox" />
                  <span>Move directly into active monitoring</span>
                </label>

                <div v-if="verifyStartMonitoring" class="form-group">
                  <label for="verify-next-review">Next Review Date (optional)</label>
                  <input
                    id="verify-next-review"
                    v-model="verifyNextReviewDate"
                    type="date"
                  />
                </div>

                <button type="submit" class="primary-action-btn" :disabled="actionSubmitting">
                  {{ actionSubmitting ? 'Saving...' : 'Verify Warning' }}
                </button>
              </form>

              <!-- Start Monitoring Form -->
              <form
                v-else-if="activeActionTab === 'monitor'"
                class="action-form"
                @submit.prevent="runStartMonitoring"
              >
                <div class="form-group">
                  <label for="monitor-date">Next Review Date (required)</label>
                  <input
                    id="monitor-date"
                    v-model="monitorNextReviewDate"
                    type="date"
                    required
                  />
                </div>

                <div class="form-group">
                  <label for="monitor-action">Action Taken (optional)</label>
                  <input
                    id="monitor-action"
                    v-model="monitorActionTaken"
                    type="text"
                    maxlength="100"
                    placeholder="e.g. Initial student consultation"
                  />
                </div>

                <div class="form-group">
                  <label for="monitor-notes">Monitoring Notes (optional)</label>
                  <textarea
                    id="monitor-notes"
                    v-model="monitorNotes"
                    rows="2"
                    maxlength="500"
                    placeholder="Follow-up plan or intervention notes..."
                  ></textarea>
                </div>

                <button type="submit" class="primary-action-btn" :disabled="actionSubmitting">
                  {{ actionSubmitting ? 'Saving...' : 'Start Monitoring' }}
                </button>
              </form>

              <!-- Add Monitoring Log Form -->
              <form
                v-else-if="activeActionTab === 'log'"
                class="action-form"
                @submit.prevent="runAddMonitoringLog"
              >
                <div class="form-group">
                  <label for="log-action">Action Taken (required)</label>
                  <input
                    id="log-action"
                    v-model="logActionTaken"
                    type="text"
                    maxlength="100"
                    placeholder="e.g. Follow-up check-in, parent/adviser notified"
                    required
                  />
                </div>

                <div class="form-group">
                  <label for="log-notes">Notes (optional)</label>
                  <textarea
                    id="log-notes"
                    v-model="logNotes"
                    rows="2"
                    maxlength="500"
                    placeholder="Details from the follow-up..."
                  ></textarea>
                </div>

                <div class="form-group">
                  <label for="log-next-review">Update Next Review Date (optional)</label>
                  <input
                    id="log-next-review"
                    v-model="logNextReviewDate"
                    type="date"
                  />
                </div>

                <button type="submit" class="primary-action-btn" :disabled="actionSubmitting">
                  {{ actionSubmitting ? 'Saving...' : 'Add Monitoring Log' }}
                </button>
              </form>

              <!-- Resolve Warning Form -->
              <form
                v-else-if="activeActionTab === 'resolve'"
                class="action-form"
                @submit.prevent="runResolveWarning"
              >
                <div class="form-group">
                  <label for="resolve-notes">Resolution Notes (required)</label>
                  <textarea
                    id="resolve-notes"
                    v-model="resolveNotes"
                    rows="3"
                    maxlength="500"
                    placeholder="Explain how this attendance warning was resolved..."
                    required
                  ></textarea>
                </div>

                <button type="submit" class="primary-action-btn" :disabled="actionSubmitting">
                  {{ actionSubmitting ? 'Resolving...' : 'Resolve Warning' }}
                </button>
              </form>

              <!-- Quick Status Update Form -->
              <form
                v-else-if="activeActionTab === 'status'"
                class="action-form"
                @submit.prevent="runQuickStatusUpdate"
              >
                <div class="form-group">
                  <label for="quick-status">Set Warning Status</label>
                  <select id="quick-status" v-model="quickStatus">
                    <option value="acknowledged">Acknowledged</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </div>

                <button type="submit" class="primary-action-btn" :disabled="actionSubmitting">
                  {{ actionSubmitting ? 'Updating...' : 'Update Status' }}
                </button>
              </form>
            </template>
          </div>

          <!-- Session Sequence -->
          <div class="history-section">
            <h3>Session Sequence</h3>

            <div
              v-for="record in selectedDetail.sessionSequence"
              :key="record.sessionId"
              class="history-row"
            >
              <div class="history-left">
                <strong>{{ formatDate(record.date) }}</strong>
                <small>{{ record.label }}</small>
                <small v-if="record.reason">Note: {{ record.reason }}</small>
              </div>

              <StatusBadge :status="formatStatusBadge(record.status)" />
            </div>

            <p v-if="selectedDetail.sessionSequence.length === 0" class="muted-note">
              No session sequence entries recorded.
            </p>
          </div>

          <!-- Monitoring Logs -->
          <div class="history-section">
            <h3>Monitoring Logs</h3>

            <div
              v-for="log in selectedDetail.monitoringLogs"
              :key="log.logId"
              class="history-row"
            >
              <div class="history-left">
                <strong>{{ log.actionTaken }}</strong>
                <small v-if="log.notes">{{ log.notes }}</small>
                <small>Logged by {{ log.monitoredBy.fullName }}</small>
              </div>
              <span class="timeline-date">{{ formatDateTime(log.createdAt) }}</span>
            </div>

            <p v-if="selectedDetail.monitoringLogs.length === 0" class="muted-note">
              No monitoring logs recorded yet.
            </p>
          </div>
        </template>

        <div class="modal-footer">
          <button type="button" class="close-modal-button" @click="closeDetails">
            Close
          </button>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.early-warning-page {
  display: flex;
  flex-direction: column;
  gap: 20px;
  color: var(--text);
}

.page-heading h1 {
  font-size: 24px;
  font-weight: 700;
  margin: 0 0 5px;
}

.page-heading p,
.section-header p {
  margin: 0;
  font-size: 13px;
  color: var(--muted);
}

.warning-notice {
  padding: 16px 18px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-left: 4px solid #3478f6;
  border-radius: 4px;
}

.warning-notice strong {
  font-size: 14px;
}

.warning-notice p {
  font-size: 12px;
  color: var(--muted);
  margin: 5px 0 0;
  line-height: 1.6;
}

.feedback-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  border-radius: 4px;
  font-size: 12px;
  border: 1px solid var(--border);
  margin-bottom: 10px;
}

.error-banner {
  background: #FEE2E2;
  border-color: #FECACA;
  color: #B42318;
}

.success-banner {
  background: #DCFCE7;
  border-color: #BBF7D0;
  color: #14532D;
}

.retry-button {
  padding: 6px 12px;
  border: 1px solid #B42318;
  border-radius: 4px;
  background: #FFFFFF;
  color: #B42318;
  font-size: 12px;
  font-weight: 600;
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}

.summary-card,
.warning-section {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 4px;
}

.summary-card {
  padding: 18px;
}

.summary-card p {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

.summary-card h2 {
  font-size: 27px;
  margin: 8px 0 5px;
}

.summary-card span {
  font-size: 12px;
  color: var(--muted);
}

.high-risk-number,
.high-risk-text {
  color: #b42318;
}

.at-risk-number,
.at-risk-text {
  color: #a16207;
}

.low-risk-number,
.low-risk-text {
  color: #1d4ed8;
}

.warning-section {
  padding: 20px;
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 18px;
}

.section-header h2 {
  font-size: 17px;
  font-weight: 700;
  margin: 0 0 5px;
}

.record-count {
  color: var(--muted);
  font-size: 12px;
}

.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 16px;
}

.filters input,
.filters select {
  height: 38px;
  padding: 0 12px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--surface);
  color: var(--text);
  font-family: inherit;
  font-size: 13px;
}

.filters input {
  flex: 1;
  min-width: 180px;
}

.filters select {
  min-width: 150px;
}

.table-wrapper {
  width: 100%;
  overflow-x: auto;
}

table {
  width: 100%;
  border-collapse: collapse;
  min-width: 820px;
}

th {
  text-align: left;
  padding: 12px;
  background: var(--background);
  color: var(--muted);
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}

td {
  padding: 14px 12px;
  border-bottom: 1px solid var(--border);
  font-size: 12px;
  vertical-align: middle;
}

td strong,
td small {
  display: block;
}

td strong {
  font-size: 12px;
  font-weight: 600;
}

td small {
  color: var(--muted);
  margin-top: 4px;
  font-size: 11px;
}

.risk-badge,
.status-pill {
  display: inline-block;
  padding: 5px 9px;
  border-radius: 3px;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}

.risk-badge.high-risk {
  color: #b42318;
  background: #feeceb;
}

.risk-badge.at-risk {
  color: #a16207;
  background: #fff3d6;
}

.risk-badge.low-risk {
  color: #1d4ed8;
  background: #dbeafe;
}

.status-pill {
  text-transform: capitalize;
  background: var(--background);
  border: 1px solid var(--border);
  color: var(--text);
}

.status-pill.ws-active {
  background: #FEE2E2;
  border-color: #FECACA;
  color: #B42318;
}

.status-pill.ws-monitoring {
  background: #DBEAFE;
  border-color: #BFDBFE;
  color: #1D4ED8;
}

.status-pill.ws-acknowledged {
  background: #FEF3C7;
  border-color: #FDE68A;
  color: #A16207;
}

.status-pill.ws-escalated {
  background: #F3E8FF;
  border-color: #E9D5FF;
  color: #7E22CE;
}

.status-pill.ws-resolved {
  background: #DCFCE7;
  border-color: #BBF7D0;
  color: #14532D;
}

.view-button {
  padding: 7px 11px;
  border: 1px solid #3478F6;
  border-radius: 4px;
  background: #EDF4FF;
  color: #1E59CB;
  cursor: pointer;
  font-size: 11px;
  font-weight: 600;
}

.empty-row {
  text-align: center;
  color: var(--muted);
  padding: 30px;
}

.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(0, 0, 0, 0.45);
}

.details-modal {
  width: 100%;
  max-width: 660px;
  max-height: 90vh;
  overflow-y: auto;
  padding: 22px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--surface);
  color: var(--text);
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 18px;
}

.modal-header h2 {
  font-size: 18px;
  margin: 0 0 5px;
}

.modal-header p {
  margin: 0;
  color: var(--muted);
  font-size: 12px;
}

.close-button {
  border: none;
  background: transparent;
  color: var(--text);
  font-size: 25px;
  cursor: pointer;
}

.student-details {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
  padding: 14px;
  background: var(--background);
  border: 1px solid var(--border);
  border-radius: 4px;
}

.student-details span,
.student-details strong {
  display: block;
}

.student-details span {
  color: var(--muted);
  font-size: 11px;
  margin-bottom: 4px;
}

.student-details strong {
  font-size: 12px;
}

.basis-box {
  margin-top: 14px;
  padding: 12px 14px;
  background: var(--background);
  border: 1px solid var(--border);
  border-radius: 4px;
  font-size: 12px;
}

.basis-box p {
  margin: 6px 0 0;
  color: var(--muted);
  line-height: 1.5;
}

.workflow-section {
  margin-top: 20px;
  padding: 16px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--background);
}

.workflow-section h3 {
  margin: 0 0 12px;
  font-size: 14px;
}

.resolved-note {
  padding: 10px 12px;
  border-radius: 4px;
  background: #DCFCE7;
  color: #14532D;
  font-size: 12px;
  font-weight: 600;
}

.action-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 14px;
}

.tab-btn {
  padding: 7px 11px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--surface);
  color: var(--text);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.tab-btn.active {
  background: #3478F6;
  border-color: #3478F6;
  color: #FFFFFF;
}

.action-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.form-group label {
  font-size: 12px;
  font-weight: 600;
}

.form-group input,
.form-group select,
.form-group textarea {
  width: 100%;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--surface);
  color: var(--text);
  font-family: inherit;
  font-size: 12px;
}

.inline-checkbox {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
}

.primary-action-btn {
  align-self: flex-start;
  padding: 8px 14px;
  border: 1px solid #3478F6;
  border-radius: 4px;
  background: #3478F6;
  color: #FFFFFF;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.primary-action-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.history-section {
  margin-top: 20px;
}

.history-section h3 {
  font-size: 14px;
  margin: 0 0 10px;
}

.history-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid var(--border);
  font-size: 12px;
}

.history-left {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.history-left small {
  color: var(--muted);
  font-size: 11px;
}

.timeline-date {
  color: var(--muted);
  font-size: 11px;
  white-space: nowrap;
}

.muted-note {
  margin: 0;
  color: var(--muted);
  font-size: 12px;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  margin-top: 20px;
}

.close-modal-button {
  padding: 9px 18px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--surface);
  color: var(--text);
  cursor: pointer;
}

@media (max-width: 900px) {
  .summary-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 600px) {
  .student-details {
    grid-template-columns: 1fr;
  }
}
</style>
