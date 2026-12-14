<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import type {
  DerivedConcernPriority,
  EarlyWarningRegisterResponse,
  ReviewExcuseResponse,
  TeacherAppointmentItem,
  TeacherConcernsResponse,
  TeacherExcuseRequestItem,
  UpdateAppointmentResponse,
} from '~/types'

definePageMeta({
  layout: 'teacher',
})

const { get, patch } = useApi()
const { setActiveWarningsCount } = useTeacherProfile()

const data = ref<TeacherConcernsResponse | null>(null)
const loading = ref(true)
const errorMessage = ref('')
const feedbackMessage = ref('')

const activeTab = ref<'excuses' | 'appointments'>('excuses')
const searchQuery = ref('')
const excuseStatusFilter = ref<'All' | 'Pending' | 'Approved' | 'Rejected'>('All')
const appointmentStatusFilter = ref<'All' | 'Pending' | 'Confirmed' | 'Completed' | 'Cancelled'>('All')
const priorityFilter = ref<'All' | DerivedConcernPriority>('All')

// Review Excuse Modal
const selectedExcuse = ref<TeacherExcuseRequestItem | null>(null)
const excuseDecision = ref<'approved' | 'rejected'>('approved')
const excuseResponseText = ref('')
const excuseSaving = ref(false)
const excuseModalError = ref('')

// Manage Appointment Modal
const selectedAppointment = ref<TeacherAppointmentItem | null>(null)
const appointmentStatus = ref<'Pending' | 'Confirmed' | 'Completed' | 'Cancelled'>('Confirmed')
const appointmentScheduledLocal = ref('')
const appointmentNotes = ref('')
const appointmentSaving = ref(false)
const appointmentModalError = ref('')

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

async function syncWarningBadge() {
  try {
    const warnings = await get<EarlyWarningRegisterResponse>(
      '/teacher/early-warnings',
    )
    setActiveWarningsCount(warnings.summary.activeWarnings)
  } catch {
    // Non-blocking badge refresh
  }
}

async function loadConcerns() {
  loading.value = true
  errorMessage.value = ''

  try {
    data.value = await get<TeacherConcernsResponse>('/teacher/concerns')
  } catch (error: unknown) {
    errorMessage.value = extractErrorMessage(
      error,
      'Unable to load student concerns from the server.',
    )
  } finally {
    loading.value = false
  }
}

const excuseRequests = computed(() =>
  Array.isArray(data.value?.excuseRequests) ? data.value.excuseRequests : [],
)
const appointments = computed(() =>
  Array.isArray(data.value?.appointments) ? data.value.appointments : [],
)

const summary = computed(() => ({
  totalItems: data.value?.summary.totalItems ?? 0,
  pendingExcuses: data.value?.summary.pendingExcuses ?? 0,
  pendingAppointments: data.value?.summary.pendingAppointments ?? 0,
  completedItems: data.value?.summary.completedItems ?? 0,
}))

const filteredExcuses = computed(() => {
  const query = searchQuery.value.toLowerCase().trim()

  return excuseRequests.value.filter((item) => {
    const matchesSearch =
      !query ||
      item.studentName.toLowerCase().includes(query) ||
      item.studentNumber.toLowerCase().includes(query) ||
      item.subjectCode.toLowerCase().includes(query) ||
      item.subjectName.toLowerCase().includes(query) ||
      item.reason.toLowerCase().includes(query)

    const matchesStatus =
      excuseStatusFilter.value === 'All' ||
      item.displayStatus === excuseStatusFilter.value

    const matchesPriority =
      priorityFilter.value === 'All' ||
      item.priority === priorityFilter.value

    return matchesSearch && matchesStatus && matchesPriority
  })
})

const filteredAppointments = computed(() => {
  const query = searchQuery.value.toLowerCase().trim()

  return appointments.value.filter((item) => {
    const matchesSearch =
      !query ||
      item.studentName.toLowerCase().includes(query) ||
      item.studentNumber.toLowerCase().includes(query) ||
      item.purpose.toLowerCase().includes(query) ||
      (item.earlyWarningSubjectCode ?? '').toLowerCase().includes(query)

    const matchesStatus =
      appointmentStatusFilter.value === 'All' ||
      item.status === appointmentStatusFilter.value

    const matchesPriority =
      priorityFilter.value === 'All' ||
      item.priority === priorityFilter.value

    return matchesSearch && matchesStatus && matchesPriority
  })
})

function formatDate(dateStr: string) {
  const parsed = dateStr.includes('T')
    ? new Date(dateStr)
    : new Date(`${dateStr}T00:00:00`)
  return parsed.toLocaleDateString('en-US', {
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

function toDateTimeLocalInput(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  const hours = String(d.getHours()).padStart(2, '0')
  const minutes = String(d.getMinutes()).padStart(2, '0')
  return `${year}-${month}-${day}T${hours}:${minutes}`
}

function openExcuseModal(item: TeacherExcuseRequestItem) {
  selectedExcuse.value = item
  excuseDecision.value = item.status === 'rejected' ? 'rejected' : 'approved'
  excuseResponseText.value = item.teacherResponse ?? ''
  excuseModalError.value = ''
}

function closeExcuseModal() {
  selectedExcuse.value = null
  excuseModalError.value = ''
}

async function submitExcuseReview() {
  if (!selectedExcuse.value) return

  excuseSaving.value = true
  excuseModalError.value = ''
  feedbackMessage.value = ''

  try {
    const res = await patch<ReviewExcuseResponse>(
      `/teacher/concerns/excuse-requests/${selectedExcuse.value.id}`,
      {
        status: excuseDecision.value,
        ...(excuseResponseText.value.trim()
          ? { responseNote: excuseResponseText.value.trim() }
          : {}),
      },
    )

    feedbackMessage.value = res.message
    closeExcuseModal()
    await loadConcerns()
    if (res.data.earlyWarningSynced) {
      await syncWarningBadge()
    }
  } catch (error: unknown) {
    excuseModalError.value = extractErrorMessage(
      error,
      'Unable to save excuse request review.',
    )
  } finally {
    excuseSaving.value = false
  }
}

function openAppointmentModal(item: TeacherAppointmentItem) {
  selectedAppointment.value = item
  appointmentStatus.value = (
    ['Pending', 'Confirmed', 'Completed', 'Cancelled'].includes(item.status)
      ? item.status
      : 'Pending'
  ) as 'Pending' | 'Confirmed' | 'Completed' | 'Cancelled'
  appointmentScheduledLocal.value = toDateTimeLocalInput(item.scheduledAt)
  appointmentNotes.value = item.notes ?? ''
  appointmentModalError.value = ''
}

function closeAppointmentModal() {
  selectedAppointment.value = null
  appointmentModalError.value = ''
}

async function submitAppointmentUpdate() {
  if (!selectedAppointment.value) return

  let scheduledAtIso: string | undefined
  if (appointmentScheduledLocal.value) {
    const parsed = new Date(appointmentScheduledLocal.value)
    if (Number.isNaN(parsed.getTime())) {
      appointmentModalError.value = 'Please enter a valid schedule date and time.'
      return
    }
    scheduledAtIso = parsed.toISOString()
  }

  appointmentSaving.value = true
  appointmentModalError.value = ''
  feedbackMessage.value = ''

  try {
    const res = await patch<UpdateAppointmentResponse>(
      `/teacher/concerns/appointments/${selectedAppointment.value.id}`,
      {
        status: appointmentStatus.value,
        notes: appointmentNotes.value.trim() || null,
        ...(scheduledAtIso ? { scheduledAt: scheduledAtIso } : {}),
      },
    )

    feedbackMessage.value = res.message
    closeAppointmentModal()
    await loadConcerns()
  } catch (error: unknown) {
    appointmentModalError.value = extractErrorMessage(
      error,
      'Unable to update consultation appointment.',
    )
  } finally {
    appointmentSaving.value = false
  }
}

onMounted(loadConcerns)
</script>

<template>
  <div class="concerns-page">
    <div class="page-heading">
      <div>
        <h1>Student Concerns</h1>
        <p>
          Review student excuse requests and manage consultation appointments for your classes.
        </p>
      </div>
    </div>

    <div v-if="errorMessage" class="feedback-banner error-banner">
      <span>{{ errorMessage }}</span>
      <button type="button" class="retry-button" @click="loadConcerns">
        Retry
      </button>
    </div>

    <div v-if="feedbackMessage" class="feedback-banner success-banner">
      <span>{{ feedbackMessage }}</span>
      <button type="button" class="dismiss-button" @click="feedbackMessage = ''">
        ×
      </button>
    </div>

    <div class="summary-grid">
      <div class="summary-card">
        <span>Total Submissions</span>
        <strong>{{ summary.totalItems }}</strong>
        <small>All excuses &amp; consultations</small>
      </div>

      <div class="summary-card">
        <span>Pending Excuses</span>
        <strong class="pending-text">{{ summary.pendingExcuses }}</strong>
        <small>Awaiting attendance review</small>
      </div>

      <div class="summary-card">
        <span>Pending Consultations</span>
        <strong class="review-text">{{ summary.pendingAppointments }}</strong>
        <small>Awaiting confirmation</small>
      </div>

      <div class="summary-card">
        <span>Completed / Closed</span>
        <strong class="resolved-text">{{ summary.completedItems }}</strong>
        <small>Reviewed or completed items</small>
      </div>
    </div>

    <section class="content-card">
      <div class="section-heading">
        <div class="tab-bar">
          <button
            type="button"
            class="tab-button"
            :class="{ active: activeTab === 'excuses' }"
            @click="activeTab = 'excuses'"
          >
            Excuse Requests ({{ excuseRequests.length }})
          </button>
          <button
            type="button"
            class="tab-button"
            :class="{ active: activeTab === 'appointments' }"
            @click="activeTab = 'appointments'"
          >
            Consultations ({{ appointments.length }})
          </button>
        </div>

        <span class="record-count">
          {{
            activeTab === 'excuses'
              ? `${filteredExcuses.length} excuse(s)`
              : `${filteredAppointments.length} consultation(s)`
          }}
        </span>
      </div>

      <div class="filters">
        <div class="search-box">
          <span>Search</span>
          <input
            v-model="searchQuery"
            type="text"
            placeholder="Search student, ID, subject, or reason..."
          />
        </div>

        <div class="filter-control">
          <label for="statusFilter">Status</label>
          <select
            v-if="activeTab === 'excuses'"
            id="statusFilter"
            v-model="excuseStatusFilter"
          >
            <option value="All">All</option>
            <option value="Pending">Pending</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
          </select>

          <select
            v-else
            id="statusFilter"
            v-model="appointmentStatusFilter"
          >
            <option value="All">All</option>
            <option value="Pending">Pending</option>
            <option value="Confirmed">Confirmed</option>
            <option value="Completed">Completed</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>

        <div class="filter-control">
          <label for="priorityFilter">Risk Priority</label>
          <select id="priorityFilter" v-model="priorityFilter">
            <option value="All">All</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
        </div>
      </div>

      <div v-if="loading && !data" class="empty-state">
        Loading student concerns...
      </div>

      <!-- Excuse Requests Table -->
      <div v-else-if="activeTab === 'excuses'" class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Student</th>
              <th>Subject &amp; Session</th>
              <th>Reason</th>
              <th>Priority</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>

          <tbody>
            <tr v-for="item in filteredExcuses" :key="item.id">
              <td>
                <div class="student-name">{{ item.studentName }}</div>
                <small>{{ item.studentNumber }}</small>
              </td>
              <td>
                <div class="subject-code">{{ item.subjectCode }}</div>
                <small>{{ formatDate(item.sessionDate) }} · {{ item.attendanceStatus }}</small>
              </td>
              <td class="reason-cell">{{ item.reason }}</td>
              <td>
                <span class="priority-badge" :class="item.priority.toLowerCase()">
                  {{ item.priority }}
                </span>
              </td>
              <td>
                <span class="status-badge" :class="item.displayStatus.toLowerCase()">
                  {{ item.displayStatus }}
                </span>
              </td>
              <td>
                <button
                  type="button"
                  class="view-button"
                  @click="openExcuseModal(item)"
                >
                  Review
                </button>
              </td>
            </tr>

            <tr v-if="filteredExcuses.length === 0">
              <td colspan="6" class="empty-state">
                No student excuse requests found matching your filters.
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Consultations Table -->
      <div v-else class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Student</th>
              <th>Scheduled Slot</th>
              <th>Purpose</th>
              <th>Priority</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>

          <tbody>
            <tr v-for="appt in filteredAppointments" :key="appt.id">
              <td>
                <div class="student-name">{{ appt.studentName }}</div>
                <small>{{ appt.studentNumber }}</small>
              </td>
              <td>
                <div class="subject-code">{{ formatDateTime(appt.scheduledAt) }}</div>
                <small v-if="appt.earlyWarningSubjectCode">
                  Warning: {{ appt.earlyWarningSubjectCode }}
                </small>
              </td>
              <td class="reason-cell">{{ appt.purpose }}</td>
              <td>
                <span class="priority-badge" :class="appt.priority.toLowerCase()">
                  {{ appt.priority }}
                </span>
              </td>
              <td>
                <span class="status-badge" :class="appt.status.toLowerCase()">
                  {{ appt.status }}
                </span>
              </td>
              <td>
                <button
                  type="button"
                  class="view-button"
                  @click="openAppointmentModal(appt)"
                >
                  Manage
                </button>
              </td>
            </tr>

            <tr v-if="filteredAppointments.length === 0">
              <td colspan="6" class="empty-state">
                No consultation requests found matching your filters.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Review Excuse Request Modal -->
    <div
      v-if="selectedExcuse"
      class="modal-overlay"
      @click.self="closeExcuseModal"
    >
      <section class="modal-card">
        <div class="modal-heading">
          <div>
            <h2>Review Excuse Request</h2>
            <p>Approve or decline this excuse submission and notify the student.</p>
          </div>
          <button type="button" class="close-button" @click="closeExcuseModal">×</button>
        </div>

        <div class="detail-grid">
          <div>
            <span>Student</span>
            <strong>{{ selectedExcuse.studentName }} ({{ selectedExcuse.studentNumber }})</strong>
          </div>
          <div>
            <span>Subject</span>
            <strong>{{ selectedExcuse.subjectCode }} - {{ selectedExcuse.subjectName }}</strong>
          </div>
          <div>
            <span>Class Date</span>
            <strong>{{ formatDate(selectedExcuse.sessionDate) }}</strong>
          </div>
          <div>
            <span>Current Attendance</span>
            <strong>{{ selectedExcuse.attendanceStatus }}</strong>
          </div>
        </div>

        <div class="concern-description">
          <span>Student Explanation</span>
          <p>{{ selectedExcuse.reason }}</p>
          <p v-if="selectedExcuse.attachmentUrl" class="attachment-line">
            Attachment:
            <a
              :href="selectedExcuse.attachmentUrl"
              target="_blank"
              rel="noopener noreferrer"
            >
              {{ selectedExcuse.attachmentUrl }}
            </a>
          </p>
        </div>

        <form @submit.prevent="submitExcuseReview">
          <div class="form-group">
            <label for="excuseDecision">Decision</label>
            <select id="excuseDecision" v-model="excuseDecision">
              <option value="approved">Approve (marks attendance Excused &amp; syncs Early Warnings)</option>
              <option value="rejected">Reject</option>
            </select>
            <small v-if="selectedExcuse.isSessionLocked" class="field-hint">
              Note: This class session is finalized and locked for manual edits, but approving this excuse request will still update the student's attendance to Excused and log an entry in the attendance audit trail.
            </small>
          </div>

          <div class="form-group">
            <label for="excuseResponse">Instructor Response ({{ excuseResponseText.length }}/220)</label>
            <textarea
              id="excuseResponse"
              v-model="excuseResponseText"
              rows="3"
              maxlength="220"
              placeholder="Write a brief note for the student..."
            ></textarea>
          </div>

          <p v-if="excuseModalError" class="error-text">{{ excuseModalError }}</p>

          <div class="modal-actions">
            <button type="button" class="cancel-button" @click="closeExcuseModal">
              Cancel
            </button>
            <button type="submit" class="save-button" :disabled="excuseSaving">
              {{ excuseSaving ? 'Saving...' : 'Save Decision' }}
            </button>
          </div>
        </form>
      </section>
    </div>

    <!-- Manage Consultation Modal -->
    <div
      v-if="selectedAppointment"
      class="modal-overlay"
      @click.self="closeAppointmentModal"
    >
      <section class="modal-card">
        <div class="modal-heading">
          <div>
            <h2>Manage Consultation</h2>
            <p>Update consultation status, adjust the schedule, or send adviser notes.</p>
          </div>
          <button
            type="button"
            class="close-button"
            @click="closeAppointmentModal"
          >
            ×
          </button>
        </div>

        <div class="detail-grid">
          <div>
            <span>Student</span>
            <strong>
              {{ selectedAppointment.studentName }} ({{ selectedAppointment.studentNumber }})
            </strong>
          </div>
          <div>
            <span>Requested On</span>
            <strong>{{ formatDate(selectedAppointment.createdAt) }}</strong>
          </div>
          <div>
            <span>Linked Warning</span>
            <strong>
              {{
                selectedAppointment.earlyWarningSubjectCode
                  ? `${selectedAppointment.earlyWarningSubjectCode} - ${selectedAppointment.earlyWarningSubjectName}`
                  : 'None'
              }}
            </strong>
          </div>
          <div>
            <span>Risk Priority</span>
            <strong>{{ selectedAppointment.priority }}</strong>
          </div>
        </div>

        <div class="concern-description">
          <span>Student Purpose</span>
          <p>{{ selectedAppointment.purpose }}</p>
        </div>

        <form @submit.prevent="submitAppointmentUpdate">
          <div class="form-group">
            <label for="apptStatus">Consultation Status</label>
            <select id="apptStatus" v-model="appointmentStatus">
              <option value="Pending">Pending</option>
              <option value="Confirmed">Confirmed</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>

          <div class="form-group">
            <label for="apptDateTime">Scheduled Date &amp; Time</label>
            <input
              id="apptDateTime"
              v-model="appointmentScheduledLocal"
              type="datetime-local"
              required
            />
          </div>

          <div class="form-group">
            <label for="apptNotes">Adviser Notes / Response ({{ appointmentNotes.length }}/255)</label>
            <textarea
              id="apptNotes"
              v-model="appointmentNotes"
              rows="3"
              maxlength="255"
              placeholder="Add meeting location, link, or follow-up notes..."
            ></textarea>
          </div>

          <p v-if="appointmentModalError" class="error-text">
            {{ appointmentModalError }}
          </p>

          <div class="modal-actions">
            <button
              type="button"
              class="cancel-button"
              @click="closeAppointmentModal"
            >
              Cancel
            </button>
            <button type="submit" class="save-button" :disabled="appointmentSaving">
              {{ appointmentSaving ? 'Saving...' : 'Save Update' }}
            </button>
          </div>
        </form>
      </section>
    </div>
  </div>
</template>

<style scoped>
.concerns-page {
  display: flex;
  flex-direction: column;
  gap: 24px;
  color: var(--text);
}

.page-heading,
.section-heading,
.modal-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.page-heading h1 {
  margin: 0;
  font-size: 25px;
  font-weight: 700;
}

.page-heading p,
.modal-heading p {
  margin: 6px 0 0;
  color: var(--muted);
  font-size: 13px;
}

.feedback-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-radius: 4px;
  font-size: 13px;
}

.error-banner {
  background: #fee2e2;
  border: 1px solid #fecaca;
  color: #b42318;
}

.success-banner {
  background: #edf4ff;
  border: 1px solid #bfd6ff;
  color: #1e59cb;
}

.retry-button {
  padding: 6px 12px;
  border: 1px solid #b42318;
  border-radius: 4px;
  background: #ffffff;
  color: #b42318;
  font-size: 12px;
  font-weight: 600;
}

.dismiss-button {
  border: none;
  background: transparent;
  color: inherit;
  font-size: 18px;
  line-height: 1;
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
}

.summary-card,
.content-card,
.modal-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 4px;
}

.summary-card {
  padding: 19px;
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.summary-card span,
.detail-grid span,
.concern-description > span {
  color: var(--muted);
  font-size: 12px;
}

.summary-card strong {
  font-size: 27px;
}

.summary-card small,
td small {
  color: var(--muted);
  font-size: 11px;
}

.pending-text {
  color: #b42318;
}

.review-text {
  color: #a16207;
}

.resolved-text {
  color: #14532d;
}

.content-card {
  padding: 20px;
}

.section-heading {
  margin-bottom: 18px;
}

.tab-bar {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.tab-button {
  padding: 8px 14px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--background);
  color: var(--muted);
  font-size: 13px;
  font-weight: 600;
}

.tab-button.active {
  background: var(--primary);
  border-color: var(--primary);
  color: #ffffff;
}

.record-count {
  color: var(--muted);
  font-size: 12px;
}

.filters {
  display: grid;
  grid-template-columns: minmax(200px, 1fr) 180px 160px;
  gap: 12px;
  margin-bottom: 18px;
}

.search-box,
.filter-control,
.form-group {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.search-box span,
.filter-control label,
.form-group label {
  font-size: 12px;
  font-weight: 600;
}

input,
select,
textarea {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--background);
  color: var(--text);
  font: inherit;
  font-size: 13px;
  outline: none;
}

input:focus,
select:focus,
textarea:focus {
  border-color: var(--primary);
}

.table-wrapper {
  width: 100%;
  overflow-x: auto;
}

table {
  width: 100%;
  border-collapse: collapse;
  min-width: 820px;
  text-align: left;
}

th {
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

.student-name,
.subject-code {
  font-weight: 600;
  margin-bottom: 4px;
}

.reason-cell {
  max-width: 280px;
  white-space: normal;
  line-height: 1.45;
}

.priority-badge,
.status-badge {
  display: inline-block;
  padding: 5px 9px;
  border-radius: 4px;
  font-size: 10px;
  font-weight: 600;
  white-space: nowrap;
}

.priority-badge.low {
  color: #475569;
  background: #f1f5f9;
}

.priority-badge.medium {
  color: #92400e;
  background: #fef3c7;
}

.priority-badge.high {
  color: #b42318;
  background: #fee4e2;
}

.status-badge.pending {
  color: #92400e;
  background: #fef3c7;
}

.status-badge.approved,
.status-badge.confirmed,
.status-badge.completed {
  color: #14532d;
  background: #dcfce7;
}

.status-badge.rejected,
.status-badge.cancelled {
  color: #b42318;
  background: #fee4e2;
}

.view-button,
.save-button,
.cancel-button {
  padding: 8px 11px;
  border: 1px solid var(--primary);
  border-radius: 4px;
  font-size: 11px;
  font-weight: 600;
}

.view-button {
  background: #edf4ff;
  color: #245fc5;
}

.save-button {
  background: var(--primary);
  color: #ffffff;
}

.save-button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.cancel-button {
  background: var(--surface);
  color: var(--text);
  border-color: var(--border);
}

.empty-state {
  padding: 30px;
  text-align: center;
  color: var(--muted);
  font-size: 13px;
}

.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 100;
  background: rgba(15, 23, 42, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  overflow-y: auto;
}

.modal-card {
  width: 100%;
  max-width: 640px;
  max-height: 90vh;
  overflow-y: auto;
  padding: 24px;
}

.modal-heading {
  margin-bottom: 20px;
}

.modal-heading h2 {
  margin: 0;
  font-size: 18px;
}

.close-button {
  border: none;
  background: transparent;
  color: var(--muted);
  font-size: 26px;
}

.detail-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  padding: 16px;
  background: var(--background);
  border: 1px solid var(--border);
  border-radius: 4px;
}

.detail-grid div {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.detail-grid strong {
  font-size: 12px;
}

.concern-description {
  margin: 18px 0;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--border);
}

.concern-description p {
  margin: 8px 0 0;
  color: var(--text);
  font-size: 13px;
  line-height: 1.65;
}

.attachment-line a {
  color: var(--primary);
  word-break: break-all;
}

.form-group {
  margin-top: 16px;
}

.field-hint {
  color: var(--muted);
  font-size: 11px;
  line-height: 1.4;
}

textarea {
  resize: vertical;
}

.error-text {
  margin: 12px 0 0;
  color: #b42318;
  font-size: 12px;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 20px;
}

@media (max-width: 900px) {
  .summary-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .filters {
    grid-template-columns: 1fr 1fr;
  }

  .search-box {
    grid-column: 1 / -1;
  }
}

@media (max-width: 600px) {
  .section-heading {
    flex-direction: column;
    align-items: flex-start;
  }

  .filters,
  .detail-grid {
    grid-template-columns: 1fr;
  }

  .search-box {
    grid-column: auto;
  }

  .content-card,
  .modal-card {
    padding: 16px;
  }
}
</style>
