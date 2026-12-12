<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import StatusBadge from '~/components/common/StatusBadge.vue'
import type {
  StudentEarlyWarningDetailResponse,
  StudentEarlyWarningItem,
  StudentEarlyWarningsListResponse,
  StudentWarningRiskLevelValue,
} from '~/types'

definePageMeta({
  layout: 'student',
})

const { get } = useApi()
const { setStudentProfile } = useStudentProfile()

const listData = ref<StudentEarlyWarningsListResponse | null>(null)
const selectedDetail = ref<StudentEarlyWarningDetailResponse | null>(null)
const loading = ref(true)
const detailLoading = ref(false)
const errorMessage = ref('')
const detailError = ref('')
const modalOpen = ref(false)

const statusFilter = ref<string>('open')
const riskFilter = ref<string>('all')

async function loadWarnings() {
  loading.value = true
  errorMessage.value = ''

  try {
    const query: Record<string, string> = {}
    if (statusFilter.value !== 'open') {
      query.status = statusFilter.value
    }
    if (riskFilter.value !== 'all') {
      query.riskLevel = riskFilter.value
    }

    const data = await get<StudentEarlyWarningsListResponse>(
      '/student/early-warnings',
      query,
    )

    listData.value = data
    setStudentProfile(data.student)
  } catch (error: unknown) {
    errorMessage.value =
      error instanceof Error
        ? error.message
        : 'Unable to load early warnings from the server.'
  } finally {
    loading.value = false
  }
}

async function openDetails(warning: StudentEarlyWarningItem) {
  modalOpen.value = true
  detailLoading.value = true
  detailError.value = ''
  selectedDetail.value = null

  try {
    const detail = await get<StudentEarlyWarningDetailResponse>(
      `/student/early-warnings/${warning.warningId}`,
    )
    selectedDetail.value = detail
  } catch (error: unknown) {
    detailError.value =
      error instanceof Error
        ? error.message
        : 'Unable to load warning details.'
  } finally {
    detailLoading.value = false
  }
}

function closeDetails() {
  modalOpen.value = false
  selectedDetail.value = null
  detailError.value = ''
}

const warnings = computed(() =>
  Array.isArray(listData.value?.warnings) ? listData.value.warnings : [],
)
const adviserBanner = computed(() => listData.value?.adviserBanner ?? null)
const summary = computed(() => listData.value?.summary)

const bannerToneClass = computed(() => {
  if (!adviserBanner.value) return 'no-warning'
  if (adviserBanner.value.standing === 'Critical') return 'high-risk'
  if (adviserBanner.value.standing === 'Under monitoring') return 'monitoring'
  return 'at-risk'
})

function formatRiskLabel(level: StudentWarningRiskLevelValue) {
  switch (level) {
    case 'high':
      return 'High Risk'
    case 'moderate':
      return 'Moderate Risk'
    case 'low':
      return 'Low Risk'
  }
}

function getRiskClass(level: StudentWarningRiskLevelValue) {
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
    month: 'long',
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

watch([statusFilter, riskFilter], () => {
  loadWarnings()
})

onMounted(() => {
  loadWarnings()
})
</script>

<template>
  <div class="student-warning-page">
    <div class="page-heading">
      <div>
        <h1>Early Warning</h1>
        <p>Monitor your attendance standing and review subjects that need your attention (view-only).</p>
      </div>
    </div>

    <div v-if="errorMessage" class="feedback-banner error-banner">
      <span>{{ errorMessage }}</span>
      <button type="button" class="retry-button" @click="loadWarnings">
        Retry
      </button>
    </div>

    <!-- Adviser Banner / Overall Attendance Status -->
    <section class="overall-warning" :class="bannerToneClass">
      <div v-if="adviserBanner" class="overall-content">
        <span class="eyebrow">
          ADVISER NOTICE · {{ adviserBanner.standing.toUpperCase() }} ({{ adviserBanner.warningStatus.toUpperCase() }})
        </span>
        <h2>{{ adviserBanner.headline }}</h2>
        <p>{{ adviserBanner.message }}</p>
        <p class="banner-meta">
          {{ adviserBanner.subjectCode }} - {{ adviserBanner.subjectName }} · Instructor: {{ adviserBanner.facultyName }}
        </p>
      </div>

      <div v-else class="overall-content">
        <span class="eyebrow">YOUR CURRENT ATTENDANCE STATUS</span>
        <h2>{{ loading ? 'Checking status...' : 'Good Standing' }}</h2>
        <p v-if="!loading">
          You currently have no active attendance warnings. Continue maintaining your attendance.
        </p>
      </div>
    </section>

    <!-- Tiered Summary Cards -->
    <div class="summary-grid">
      <div class="summary-card">
        <p>Active Warnings</p>
        <h2>{{ summary?.activeWarnings ?? 0 }}</h2>
        <span>Subjects requiring attention</span>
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
        <span>Early sign watchlist</span>
      </div>
    </div>

    <div v-if="listData?.countingRule" class="counting-rule">
      <strong>Counting Rule:</strong> {{ listData.countingRule }}
    </div>

    <!-- Warnings List -->
    <section class="warning-section">
      <div class="section-header">
        <div>
          <h2>Your Attendance Concerns</h2>
          <p>Review tiered risk assessments, monitoring progress, and session history.</p>
        </div>

        <div class="filters">
          <select v-model="statusFilter" aria-label="Filter by status">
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
      </div>

      <div v-if="loading && !listData" class="empty-state">
        <h3>Loading warnings...</h3>
        <p>Fetching your early warning records.</p>
      </div>

      <div v-else-if="warnings.length > 0" class="warning-list">
        <article
          v-for="warning in warnings"
          :key="warning.warningId"
          class="warning-card"
        >
          <div class="warning-card-top">
            <div>
              <span class="subject-code">
                {{ warning.subjectCode }} · {{ warning.section }} · {{ warning.facultyName }}
              </span>
              <h3>{{ warning.subjectName }}</h3>
            </div>

            <div class="badge-group">
              <span
                class="risk-badge"
                :class="getRiskClass(warning.riskAssessment.level)"
              >
                {{ formatRiskLabel(warning.riskAssessment.level) }}
              </span>
              <span class="status-pill">
                {{ warning.standing }} · {{ warning.warningStatus }}
              </span>
            </div>
          </div>

          <div class="warning-information">
            <div>
              <span>Risk Tier</span>
              <strong>{{ warning.riskAssessment.rangeLabel }}</strong>
            </div>

            <div>
              <span>Consecutive Absences</span>
              <strong>{{ warning.riskAssessment.consecutiveAbsences }}</strong>
            </div>

            <div>
              <span>Total Absences</span>
              <strong>
                {{ warning.riskAssessment.totalAbsences }} / {{ warning.riskAssessment.heldSessionsCount }}
                ({{ warning.riskAssessment.absenceRatePercent }}%)
              </strong>
            </div>

            <div>
              <span>Latest Absence</span>
              <strong>{{ formatDate(warning.riskAssessment.latestAbsenceDate) }}</strong>
            </div>

            <div v-if="warning.monitoring.nextReviewDate">
              <span>Next Review Date</span>
              <strong>{{ formatDate(warning.monitoring.nextReviewDate) }}</strong>
            </div>

            <div v-if="warning.monitoring.recoveryStreak > 0">
              <span>Recovery Streak</span>
              <strong>{{ warning.monitoring.recoveryStreak }} sessions</strong>
            </div>
          </div>

          <p class="recommendation">
            {{ warning.riskAssessment.basis }}
          </p>

          <button
            type="button"
            class="details-button"
            @click="openDetails(warning)"
          >
            View Attendance Details
          </button>
        </article>
      </div>

      <div v-else class="empty-state">
        <h3>No Matching Warnings</h3>
        <p>You have no attendance warnings matching the selected filters.</p>
      </div>
    </section>

    <section class="action-guide">
      <div class="section-header">
        <div>
          <h2>What Should You Do?</h2>
          <p>Follow these steps if you receive an attendance warning.</p>
        </div>
      </div>

      <div class="steps-grid">
        <article class="step-card">
          <span class="step-number">01</span>
          <h3>Review Your Attendance</h3>
          <p>Check your session sequence and verify dates where absences were recorded.</p>
        </article>

        <article class="step-card">
          <span class="step-number">02</span>
          <h3>Contact Your Instructor</h3>
          <p>Explain your situation and coordinate directly with your subject instructor.</p>
        </article>

        <article class="step-card">
          <span class="step-number">03</span>
          <h3>Follow Your Recovery Plan</h3>
          <p>Maintain consecutive present sessions to build your recovery streak during monitoring.</p>
        </article>

        <article class="step-card">
          <span class="step-number">04</span>
          <h3>Monitor Review Dates</h3>
          <p>Check your monitoring timeline and upcoming review dates regularly.</p>
        </article>
      </div>
    </section>

    <!-- View-Only Attendance & Monitoring Details Modal -->
    <div v-if="modalOpen" class="modal-overlay" @click.self="closeDetails">
      <section class="details-modal">
        <div class="modal-header">
          <div>
            <h2>Early Warning Details</h2>
            <p v-if="selectedDetail">
              {{ selectedDetail.warning.subjectCode }} - {{ selectedDetail.warning.subjectName }}
              · {{ selectedDetail.warning.facultyName }}
            </p>
          </div>

          <button type="button" class="close-button" @click="closeDetails">×</button>
        </div>

        <div v-if="detailLoading" class="empty-state">
          <h3>Loading details...</h3>
          <p>Fetching session sequence, monitoring timeline, and next steps.</p>
        </div>

        <div v-else-if="detailError" class="feedback-banner error-banner">
          <span>{{ detailError }}</span>
        </div>

        <template v-else-if="selectedDetail">
          <div class="modal-summary">
            <div>
              <span>Standing &amp; Status</span>
              <strong>
                {{ selectedDetail.warning.standing }} ({{ selectedDetail.warning.warningStatus }})
              </strong>
            </div>

            <div>
              <span>Risk Assessment</span>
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
              <span>Recovery Streak</span>
              <strong>
                {{ selectedDetail.warning.monitoring.recoveryStreak }} sessions
                <template v-if="selectedDetail.warning.monitoring.nextReviewDate">
                  · Review: {{ formatDate(selectedDetail.warning.monitoring.nextReviewDate) }}
                </template>
              </strong>
            </div>
          </div>

          <div class="modal-recommendation">
            <strong>Risk Basis</strong>
            <p>{{ selectedDetail.warning.riskAssessment.basis }}</p>
          </div>

          <!-- Session Sequence -->
          <div class="history-section">
            <h3>Session Sequence</h3>

            <div
              v-for="item in selectedDetail.sessionSequence"
              :key="item.sessionId"
              class="history-row"
            >
              <div class="history-left">
                <strong>{{ formatDate(item.date) }}</strong>
                <small>{{ item.effectOnWarning }}</small>
                <small v-if="item.reason" class="reason-note">Reason: {{ item.reason }}</small>
              </div>

              <StatusBadge :status="formatStatusBadge(item.status)" />
            </div>

            <p v-if="selectedDetail.sessionSequence.length === 0" class="muted-note">
              No session sequence entries recorded yet.
            </p>
          </div>

          <!-- Student-Safe Monitoring Timeline -->
          <div class="history-section">
            <h3>Monitoring Timeline</h3>

            <div
              v-for="log in selectedDetail.monitoringTimeline"
              :key="log.logId"
              class="history-row"
            >
              <div class="history-left">
                <strong>{{ log.actionTaken }}</strong>
                <small>By {{ log.monitoredByName }}</small>
              </div>
              <span class="timeline-date">{{ formatDateTime(log.createdAt) }}</span>
            </div>

            <p v-if="selectedDetail.monitoringTimeline.length === 0" class="muted-note">
              No monitoring check-ins logged yet.
            </p>

            <div
              v-if="selectedDetail.warning.monitoring.resolutionNotes"
              class="modal-recommendation"
            >
              <strong>Resolution Notes</strong>
              <p>{{ selectedDetail.warning.monitoring.resolutionNotes }}</p>
            </div>
          </div>

          <!-- Next Steps -->
          <div class="modal-recommendation">
            <strong>Next Steps</strong>
            <p>{{ selectedDetail.nextSteps.primaryInstruction }}</p>
            <p v-if="selectedDetail.nextSteps.nextScheduledDate">
              <strong>Next Scheduled Class:</strong>
              {{ formatDate(selectedDetail.nextSteps.nextScheduledDate) }}
              ({{ selectedDetail.nextSteps.schedule }}<template v-if="selectedDetail.nextSteps.room">, {{ selectedDetail.nextSteps.room }}</template>)
            </p>
            <p><strong>Recovery Rule:</strong> {{ selectedDetail.nextSteps.recoveryRule }}</p>
            <p v-if="selectedDetail.nextSteps.monitoringNote">
              <strong>Monitoring Note:</strong> {{ selectedDetail.nextSteps.monitoringNote }}
            </p>
            <p>{{ selectedDetail.nextSteps.disputeNote }}</p>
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
.student-warning-page {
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

.feedback-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 4px;
  font-size: 13px;
}

.error-banner {
  background: #FEE2E2;
  border-color: #FECACA;
  color: #B42318;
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

.overall-warning {
  padding: 22px;
  border: 1px solid var(--border);
  border-left: 4px solid #3478f6;
  border-radius: 4px;
  background: var(--surface);
}

.overall-warning.high-risk {
  border-left-color: #b42318;
}

.overall-warning.at-risk {
  border-left-color: #a16207;
}

.overall-warning.monitoring {
  border-left-color: #1d4ed8;
}

.overall-warning.no-warning {
  border-left-color: #176b45;
}

.eyebrow {
  font-size: 10px;
  font-weight: 700;
  color: var(--muted);
  letter-spacing: 0.5px;
}

.overall-content h2 {
  font-size: 22px;
  margin: 8px 0;
}

.overall-warning.high-risk h2 {
  color: #b42318;
}

.overall-warning.at-risk h2 {
  color: #a16207;
}

.overall-warning.monitoring h2 {
  color: #1d4ed8;
}

.overall-warning.no-warning h2 {
  color: #176b45;
}

.overall-content p {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--muted);
  line-height: 1.6;
  max-width: 780px;
}

.banner-meta {
  font-size: 12px !important;
  font-weight: 500;
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}

.summary-card,
.warning-section,
.action-guide,
.counting-rule {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 4px;
}

.counting-rule {
  padding: 12px 16px;
  font-size: 12px;
  color: var(--muted);
  line-height: 1.5;
}

.counting-rule strong {
  color: var(--text);
}

.summary-card {
  padding: 18px;
}

.summary-card p {
  margin: 0;
  font-size: 13px;
  color: var(--muted);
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

.warning-section,
.action-guide {
  padding: 20px;
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 18px;
}

.section-header h2 {
  font-size: 17px;
  font-weight: 700;
  margin: 0 0 5px;
}

.filters {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.filters select {
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--surface);
  color: var(--text);
  font-family: inherit;
  font-size: 12px;
}

.warning-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.warning-card {
  padding: 17px;
  border: 1px solid var(--border);
  border-radius: 4px;
}

.warning-card-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}

.subject-code {
  font-size: 11px;
  font-weight: 700;
  color: var(--muted);
}

.warning-card h3 {
  font-size: 15px;
  margin: 5px 0 0;
}

.badge-group {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.risk-badge {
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
  padding: 5px 9px;
  border-radius: 3px;
  font-size: 11px;
  font-weight: 600;
  background: var(--background);
  border: 1px solid var(--border);
  color: var(--muted);
  white-space: nowrap;
}

.warning-information {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  margin: 18px 0;
}

.warning-information span,
.warning-information strong {
  display: block;
}

.warning-information span {
  font-size: 11px;
  color: var(--muted);
  margin-bottom: 5px;
}

.warning-information strong {
  font-size: 13px;
}

.recommendation {
  margin: 0;
  padding: 12px;
  background: var(--background);
  border: 1px solid var(--border);
  border-radius: 4px;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.6;
}

.details-button {
  margin-top: 14px;
  padding: 9px 13px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--surface);
  color: var(--text);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.details-button:hover,
.close-modal-button:hover {
  background: var(--background);
}

.empty-state {
  padding: 30px 15px;
  text-align: center;
  border: 1px dashed var(--border);
  border-radius: 4px;
}

.empty-state h3 {
  font-size: 15px;
  margin: 0 0 6px;
}

.empty-state p {
  margin: 0;
  color: var(--muted);
  font-size: 12px;
}

.steps-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.step-card {
  padding: 16px;
  border: 1px solid var(--border);
  border-radius: 4px;
}

.step-number {
  font-size: 12px;
  font-weight: 700;
  color: #3478f6;
}

.step-card h3 {
  font-size: 14px;
  margin: 10px 0 6px;
}

.step-card p {
  margin: 0;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.6;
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
  max-width: 620px;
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
  margin-bottom: 20px;
}

.modal-header h2 {
  font-size: 18px;
  margin: 0 0 5px;
}

.modal-header p {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}

.close-button {
  border: none;
  background: transparent;
  color: var(--text);
  font-size: 25px;
  cursor: pointer;
}

.modal-summary {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  padding: 15px;
  background: var(--background);
  border: 1px solid var(--border);
  border-radius: 4px;
}

.modal-summary span,
.modal-summary strong {
  display: block;
}

.modal-summary span {
  font-size: 11px;
  color: var(--muted);
  margin-bottom: 6px;
}

.modal-summary strong {
  font-size: 13px;
}

.history-section {
  margin-top: 22px;
}

.history-section h3 {
  font-size: 14px;
  margin: 0 0 12px;
}

.history-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 11px 0;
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

.reason-note {
  color: var(--text) !important;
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

.modal-recommendation {
  margin-top: 18px;
  padding: 14px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--background);
}

.modal-recommendation strong {
  font-size: 12px;
}

.modal-recommendation p {
  margin: 7px 0 0;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.6;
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
  .warning-section,
  .action-guide {
    padding: 12px;
  }

  .steps-grid {
    grid-template-columns: 1fr;
  }

  .warning-card-top {
    flex-direction: column;
  }

  .warning-information {
    gap: 18px;
  }

  .modal-summary {
    grid-template-columns: 1fr;
  }
}
</style>
