<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import type {
  StudentActionCenterResponse,
  StudentActionMutationResponse,
  StudentAppointmentItem,
  StudentExcuseRequestItem,
} from '~/types'

definePageMeta({
  layout: 'student',
})

const { get, post, patch, del } = useApi()

const data = ref<StudentActionCenterResponse | null>(null)
const loading = ref(true)
const errorMessage = ref('')
const feedbackMessage = ref('')

const activeTab = ref<'excuses' | 'appointments'>('excuses')
const searchQuery = ref('')
const excuseStatusFilter = ref<'All' | 'Pending' | 'Approved' | 'Rejected'>('All')
const appointmentStatusFilter = ref<'All' | 'Pending' | 'Confirmed' | 'Completed' | 'Cancelled'>('All')

// Submit Excuse Request modal
const showExcuseModal = ref(false)
const selectedAttendanceRecordId = ref('')
const excuseReason = ref('')
const excuseAttachmentUrl = ref('')
const excuseSubmitting = ref(false)
const excuseFormError = ref('')

// Request Consultation modal
const showAppointmentModal = ref(false)
const selectedAdviserId = ref('')
const selectedWarningId = ref('')
const scheduledAtLocal = ref('')
const appointmentPurpose = ref('')
const appointmentSubmitting = ref(false)
const appointmentFormError = ref('')

// Detail modals
const selectedExcuse = ref<StudentExcuseRequestItem | null>(null)
const selectedAppointment = ref<StudentAppointmentItem | null>(null)
const cancellingKey = ref<string | null>(null)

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

async function loadActionCenter() {
  loading.value = true
  errorMessage.value = ''

  try {
    data.value = await get<StudentActionCenterResponse>('/student/action-center')
  } catch (error: unknown) {
    errorMessage.value = extractErrorMessage(
      error,
      'Unable to load Action Center data from the server.',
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
const eligibleRecords = computed(() =>
  Array.isArray(data.value?.eligibleAttendanceRecords)
    ? data.value.eligibleAttendanceRecords
    : [],
)
const facultyContacts = computed(() =>
  Array.isArray(data.value?.facultyContacts) ? data.value.facultyContacts : [],
)
const openWarnings = computed(() =>
  Array.isArray(data.value?.openWarnings) ? data.value.openWarnings : [],
)

const summary = computed(() => ({
  totalSubmissions: data.value?.summary.totalSubmissions ?? 0,
  pendingCount: data.value?.summary.pendingCount ?? 0,
  approvedOrConfirmedCount: data.value?.summary.approvedOrConfirmedCount ?? 0,
  closedCount: data.value?.summary.closedCount ?? 0,
}))

const filteredExcuses = computed(() => {
  const query = searchQuery.value.toLowerCase().trim()

  return excuseRequests.value.filter((item) => {
    const matchesSearch =
      !query ||
      item.subjectCode.toLowerCase().includes(query) ||
      item.subjectName.toLowerCase().includes(query) ||
      item.reason.toLowerCase().includes(query) ||
      item.facultyName.toLowerCase().includes(query)

    const matchesStatus =
      excuseStatusFilter.value === 'All' ||
      item.displayStatus === excuseStatusFilter.value

    return matchesSearch && matchesStatus
  })
})

const filteredAppointments = computed(() => {
  const query = searchQuery.value.toLowerCase().trim()

  return appointments.value.filter((item) => {
    const matchesSearch =
      !query ||
      item.adviserName.toLowerCase().includes(query) ||
      item.purpose.toLowerCase().includes(query) ||
      (item.earlyWarningSubjectCode ?? '').toLowerCase().includes(query)

    const matchesStatus =
      appointmentStatusFilter.value === 'All' ||
      item.status === appointmentStatusFilter.value

    return matchesSearch && matchesStatus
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

function openExcuseModal() {
  const firstAvailable = eligibleRecords.value.find((r) => !r.hasPendingExcuse)
  selectedAttendanceRecordId.value = firstAvailable
    ? String(firstAvailable.attendanceRecordId)
    : ''
  excuseReason.value = ''
  excuseAttachmentUrl.value = ''
  excuseFormError.value = ''
  showExcuseModal.value = true
}

async function submitExcuseRequest() {
  if (!selectedAttendanceRecordId.value || !excuseReason.value.trim()) {
    excuseFormError.value = 'Please select an attendance record and explain your absence or lateness.'
    return
  }

  excuseSubmitting.value = true
  excuseFormError.value = ''
  feedbackMessage.value = ''

  try {
    const res = await post<StudentActionMutationResponse>(
      '/student/action-center/excuse-requests',
      {
        attendanceRecordId: Number(selectedAttendanceRecordId.value),
        reason: excuseReason.value.trim(),
        ...(excuseAttachmentUrl.value.trim()
          ? { attachmentUrl: excuseAttachmentUrl.value.trim() }
          : {}),
      },
    )

    showExcuseModal.value = false
    activeTab.value = 'excuses'
    feedbackMessage.value = res.message
    await loadActionCenter()
  } catch (error: unknown) {
    excuseFormError.value = extractErrorMessage(
      error,
      'Unable to submit excuse request.',
    )
  } finally {
    excuseSubmitting.value = false
  }
}

async function cancelExcuse(excuseId: number) {
  if (!window.confirm('Cancel this pending excuse request?')) return

  cancellingKey.value = `excuse-${excuseId}`
  errorMessage.value = ''
  feedbackMessage.value = ''

  try {
    const res = await del<StudentActionMutationResponse>(
      `/student/action-center/excuse-requests/${excuseId}`,
    )
    feedbackMessage.value = res.message
    await loadActionCenter()
  } catch (error: unknown) {
    errorMessage.value = extractErrorMessage(
      error,
      'Unable to cancel excuse request.',
    )
  } finally {
    cancellingKey.value = null
  }
}

function openAppointmentModal() {
  selectedAdviserId.value = facultyContacts.value[0]
    ? String(facultyContacts.value[0].facultyId)
    : ''
  selectedWarningId.value = ''
  scheduledAtLocal.value = ''
  appointmentPurpose.value = ''
  appointmentFormError.value = ''
  showAppointmentModal.value = true
}

function onSelectWarning() {
  if (!selectedWarningId.value) return
  const warning = openWarnings.value.find(
    (w) => String(w.warningId) === selectedWarningId.value,
  )
  if (warning) {
    selectedAdviserId.value = String(warning.facultyId)
  }
}

async function submitAppointment() {
  if (
    !selectedAdviserId.value ||
    !scheduledAtLocal.value ||
    !appointmentPurpose.value.trim()
  ) {
    appointmentFormError.value =
      'Please select an instructor, preferred date/time, and purpose.'
    return
  }

  const parsedDate = new Date(scheduledAtLocal.value)
  if (Number.isNaN(parsedDate.getTime())) {
    appointmentFormError.value = 'Please enter a valid consultation date and time.'
    return
  }

  appointmentSubmitting.value = true
  appointmentFormError.value = ''
  feedbackMessage.value = ''

  try {
    const res = await post<StudentActionMutationResponse>(
      '/student/action-center/appointments',
      {
        adviserId: Number(selectedAdviserId.value),
        scheduledAt: parsedDate.toISOString(),
        purpose: appointmentPurpose.value.trim(),
        ...(selectedWarningId.value
          ? { earlyWarningId: Number(selectedWarningId.value) }
          : {}),
      },
    )

    showAppointmentModal.value = false
    activeTab.value = 'appointments'
    feedbackMessage.value = res.message
    await loadActionCenter()
  } catch (error: unknown) {
    appointmentFormError.value = extractErrorMessage(
      error,
      'Unable to submit consultation request.',
    )
  } finally {
    appointmentSubmitting.value = false
  }
}

async function cancelAppointment(appointmentId: number) {
  if (!window.confirm('Cancel this pending consultation request?')) return

  cancellingKey.value = `appt-${appointmentId}`
  errorMessage.value = ''
  feedbackMessage.value = ''

  try {
    const res = await patch<StudentActionMutationResponse>(
      `/student/action-center/appointments/${appointmentId}/cancel`,
    )
    feedbackMessage.value = res.message
    await loadActionCenter()
  } catch (error: unknown) {
    errorMessage.value = extractErrorMessage(
      error,
      'Unable to cancel consultation request.',
    )
  } finally {
    cancellingKey.value = null
  }
}

onMounted(loadActionCenter)
</script>

<template>
  <div class="action-page">
    <div class="page-heading">
      <div>
        <h1>Student Action Center</h1>
        <p>Submit attendance excuse requests and schedule consultations with your instructors.</p>
      </div>

      <div class="heading-actions">
        <button type="button" class="primary-button" @click="openExcuseModal">
          + Submit Excuse Request
        </button>
        <button type="button" class="secondary-action-button" @click="openAppointmentModal">
          + Request Consultation
        </button>
      </div>
    </div>

    <div v-if="errorMessage" class="feedback-banner error-banner">
      <span>{{ errorMessage }}</span>
      <button type="button" class="retry-button" @click="loadActionCenter">
        Retry
      </button>
    </div>

    <div v-if="feedbackMessage" class="feedback-banner success-banner">
      <span>{{ feedbackMessage }}</span>
      <button type="button" class="dismiss-button" @click="feedbackMessage = ''">
        ×
      </button>
    </div>

    <section class="warning-banner">
      <div class="warning-mark">!</div>
      <div>
        <h3>Take Action on Your Attendance</h3>
        <p>
          Submit an excuse request linked to a specific Absent or Late class session, or book a
          consultation with your instructor/adviser to discuss an Early Warning notice.
        </p>
      </div>
    </section>

    <div class="summary-grid">
      <div class="summary-card">
        <span>Total Submissions</span>
        <strong>{{ summary.totalSubmissions }}</strong>
        <small>Excuse requests &amp; consultations</small>
      </div>

      <div class="summary-card">
        <span>Pending</span>
        <strong class="pending-text">{{ summary.pendingCount }}</strong>
        <small>Awaiting instructor review</small>
      </div>

      <div class="summary-card">
        <span>Approved / Confirmed</span>
        <strong class="completed-text">{{ summary.approvedOrConfirmedCount }}</strong>
        <small>Approved excuses &amp; confirmed slots</small>
      </div>

      <div class="summary-card">
        <span>Closed</span>
        <strong>{{ summary.closedCount }}</strong>
        <small>Reviewed, completed, or cancelled</small>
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
        <input
          v-model="searchQuery"
          type="text"
          :placeholder="
            activeTab === 'excuses'
              ? 'Search subject, instructor, or reason...'
              : 'Search instructor, subject, or purpose...'
          "
        />

        <select v-if="activeTab === 'excuses'" v-model="excuseStatusFilter">
          <option value="All">All Statuses</option>
          <option value="Pending">Pending</option>
          <option value="Approved">Approved</option>
          <option value="Rejected">Rejected</option>
        </select>

        <select v-else v-model="appointmentStatusFilter">
          <option value="All">All Statuses</option>
          <option value="Pending">Pending</option>
          <option value="Confirmed">Confirmed</option>
          <option value="Completed">Completed</option>
          <option value="Cancelled">Cancelled</option>
        </select>
      </div>

      <div v-if="loading && !data" class="empty-state">
        Loading your submissions...
      </div>

      <!-- Excuse Requests Table -->
      <div v-else-if="activeTab === 'excuses'" class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Subject</th>
              <th>Class Date</th>
              <th>Record Status</th>
              <th>Date Submitted</th>
              <th>Request Status</th>
              <th>Action</th>
            </tr>
          </thead>

          <tbody>
            <tr v-for="item in filteredExcuses" :key="item.id">
              <td class="action-name">
                {{ item.subjectCode }} - {{ item.subjectName }}
                <small class="sub-line">{{ item.facultyName }}</small>
              </td>
              <td>{{ formatDate(item.sessionDate) }}</td>
              <td>{{ item.attendanceStatus }}</td>
              <td>{{ formatDate(item.submittedAt) }}</td>
              <td>
                <span
                  class="status-badge"
                  :class="item.displayStatus.toLowerCase()"
                >
                  {{ item.displayStatus }}
                </span>
              </td>
              <td>
                <div class="row-actions">
                  <button
                    type="button"
                    class="view-button"
                    @click="selectedExcuse = item"
                  >
                    View
                  </button>
                  <button
                    v-if="item.status === 'pending'"
                    type="button"
                    class="cancel-button"
                    :disabled="cancellingKey === `excuse-${item.id}`"
                    @click="cancelExcuse(item.id)"
                  >
                    {{ cancellingKey === `excuse-${item.id}` ? 'Cancelling...' : 'Cancel' }}
                  </button>
                </div>
              </td>
            </tr>

            <tr v-if="filteredExcuses.length === 0">
              <td colspan="6" class="empty-state">
                No excuse requests found. Use “+ Submit Excuse Request” for an Absent or Late session.
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Consultation Appointments Table -->
      <div v-else class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Instructor / Adviser</th>
              <th>Scheduled Date &amp; Time</th>
              <th>Purpose</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>

          <tbody>
            <tr v-for="appt in filteredAppointments" :key="appt.id">
              <td class="action-name">
                {{ appt.adviserName }}
                <small v-if="appt.earlyWarningSubjectCode" class="sub-line">
                  Linked warning: {{ appt.earlyWarningSubjectCode }}
                </small>
              </td>
              <td>{{ formatDateTime(appt.scheduledAt) }}</td>
              <td class="purpose-cell">{{ appt.purpose }}</td>
              <td>
                <span
                  class="status-badge"
                  :class="appt.status.toLowerCase()"
                >
                  {{ appt.status }}
                </span>
              </td>
              <td>
                <div class="row-actions">
                  <button
                    type="button"
                    class="view-button"
                    @click="selectedAppointment = appt"
                  >
                    View
                  </button>
                  <button
                    v-if="appt.status === 'Pending'"
                    type="button"
                    class="cancel-button"
                    :disabled="cancellingKey === `appt-${appt.id}`"
                    @click="cancelAppointment(appt.id)"
                  >
                    {{ cancellingKey === `appt-${appt.id}` ? 'Cancelling...' : 'Cancel' }}
                  </button>
                </div>
              </td>
            </tr>

            <tr v-if="filteredAppointments.length === 0">
              <td colspan="5" class="empty-state">
                No consultation requests found. Use “+ Request Consultation” to schedule a session.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Submit Excuse Request Modal -->
    <div v-if="showExcuseModal" class="modal-overlay" @click.self="showExcuseModal = false">
      <section class="modal-card">
        <div class="modal-heading">
          <div>
            <h2>Submit Excuse Request</h2>
            <p>Link your explanation to a specific Absent or Late attendance record.</p>
          </div>
          <button type="button" class="close-button" @click="showExcuseModal = false">×</button>
        </div>

        <form @submit.prevent="submitExcuseRequest">
          <div class="form-group">
            <label for="attendanceRecord">Attendance Record</label>
            <select
              id="attendanceRecord"
              v-model="selectedAttendanceRecordId"
              required
            >
              <option value="" disabled>Select an Absent or Late session</option>
              <option
                v-for="rec in eligibleRecords"
                :key="rec.attendanceRecordId"
                :value="String(rec.attendanceRecordId)"
                :disabled="rec.hasPendingExcuse"
              >
                {{ rec.subjectCode }} · {{ formatDate(rec.sessionDate) }} ({{ rec.status }})
                {{ rec.hasPendingExcuse ? ' — Pending request exists' : '' }}
              </option>
            </select>
            <small v-if="eligibleRecords.length === 0" class="field-hint">
              You currently have no Absent or Late attendance records eligible for an excuse request.
            </small>
          </div>

          <div class="form-group">
            <label for="excuseReason">Explanation / Reason ({{ excuseReason.length }}/255)</label>
            <textarea
              id="excuseReason"
              v-model="excuseReason"
              rows="4"
              maxlength="255"
              placeholder="Explain why you were absent or late..."
              required
            ></textarea>
          </div>

          <div class="form-group">
            <label for="attachmentUrl">Supporting Document URL (optional)</label>
            <input
              id="attachmentUrl"
              v-model="excuseAttachmentUrl"
              type="url"
              maxlength="255"
              placeholder="https://drive.google.com/..."
            />
          </div>

          <p v-if="excuseFormError" class="error-message">{{ excuseFormError }}</p>

          <div class="modal-actions">
            <button type="button" class="secondary-button" @click="showExcuseModal = false">
              Cancel
            </button>
            <button
              type="submit"
              class="primary-button"
              :disabled="excuseSubmitting || eligibleRecords.length === 0"
            >
              {{ excuseSubmitting ? 'Submitting...' : 'Submit Excuse' }}
            </button>
          </div>
        </form>
      </section>
    </div>

    <!-- Request Consultation Modal -->
    <div
      v-if="showAppointmentModal"
      class="modal-overlay"
      @click.self="showAppointmentModal = false"
    >
      <section class="modal-card">
        <div class="modal-heading">
          <div>
            <h2>Request Consultation</h2>
            <p>Book a consultation slot with one of your instructors or class adviser.</p>
          </div>
          <button
            type="button"
            class="close-button"
            @click="showAppointmentModal = false"
          >
            ×
          </button>
        </div>

        <form @submit.prevent="submitAppointment">
          <div v-if="openWarnings.length > 0" class="form-group">
            <label for="linkedWarning">Link to Open Early Warning (optional)</label>
            <select
              id="linkedWarning"
              v-model="selectedWarningId"
              @change="onSelectWarning"
            >
              <option value="">General consultation (no warning linked)</option>
              <option
                v-for="w in openWarnings"
                :key="w.warningId"
                :value="String(w.warningId)"
              >
                {{ w.subjectCode }} - {{ w.subjectName }} ({{ w.rangeLabel }})
              </option>
            </select>
          </div>

          <div class="form-group">
            <label for="adviserSelect">Instructor / Adviser</label>
            <select id="adviserSelect" v-model="selectedAdviserId" required>
              <option value="" disabled>Select an instructor</option>
              <option
                v-for="fac in facultyContacts"
                :key="fac.facultyId"
                :value="String(fac.facultyId)"
              >
                {{ fac.fullName }} ({{ fac.subjects.join(', ') }})
              </option>
            </select>
          </div>

          <div class="form-group">
            <label for="scheduledAt">Preferred Date &amp; Time</label>
            <input
              id="scheduledAt"
              v-model="scheduledAtLocal"
              type="datetime-local"
              required
            />
          </div>

          <div class="form-group">
            <label for="appointmentPurpose">Purpose ({{ appointmentPurpose.length }}/255)</label>
            <textarea
              id="appointmentPurpose"
              v-model="appointmentPurpose"
              rows="4"
              maxlength="255"
              placeholder="Describe what you would like to discuss..."
              required
            ></textarea>
          </div>

          <p v-if="appointmentFormError" class="error-message">
            {{ appointmentFormError }}
          </p>

          <div class="modal-actions">
            <button
              type="button"
              class="secondary-button"
              @click="showAppointmentModal = false"
            >
              Cancel
            </button>
            <button
              type="submit"
              class="primary-button"
              :disabled="appointmentSubmitting || facultyContacts.length === 0"
            >
              {{ appointmentSubmitting ? 'Submitting...' : 'Submit Consultation' }}
            </button>
          </div>
        </form>
      </section>
    </div>

    <!-- Excuse Request Details Modal -->
    <div
      v-if="selectedExcuse"
      class="modal-overlay"
      @click.self="selectedExcuse = null"
    >
      <section class="modal-card">
        <div class="modal-heading">
          <div>
            <h2>Excuse Request Details</h2>
            <p>Review your excuse submission and instructor decision.</p>
          </div>
          <button type="button" class="close-button" @click="selectedExcuse = null">×</button>
        </div>

        <div class="detail-list">
          <div>
            <span>Subject</span>
            <strong>{{ selectedExcuse.subjectCode }} - {{ selectedExcuse.subjectName }}</strong>
          </div>
          <div>
            <span>Class Date</span>
            <strong>{{ formatDate(selectedExcuse.sessionDate) }}</strong>
          </div>
          <div>
            <span>Current Record</span>
            <strong>{{ selectedExcuse.attendanceStatus }}</strong>
          </div>
          <div>
            <span>Request Status</span>
            <strong>{{ selectedExcuse.displayStatus }}</strong>
          </div>
        </div>

        <div class="description-box">
          <span>Your Explanation</span>
          <p>{{ selectedExcuse.reason }}</p>
          <p v-if="selectedExcuse.attachmentUrl" class="attachment-line">
            Attachment:
            <a :href="selectedExcuse.attachmentUrl" target="_blank" rel="noopener noreferrer">
              {{ selectedExcuse.attachmentUrl }}
            </a>
          </p>
        </div>

        <div class="response-box">
          <span>
            Instructor Response
            <template v-if="selectedExcuse.reviewerName">
              · {{ selectedExcuse.reviewerName }}
            </template>
          </span>
          <p v-if="selectedExcuse.teacherResponse">
            {{ selectedExcuse.teacherResponse }}
          </p>
          <p v-else class="no-response">
            No instructor response yet. Please check again later.
          </p>
        </div>

        <div class="modal-actions">
          <button type="button" class="primary-button" @click="selectedExcuse = null">
            Close
          </button>
        </div>
      </section>
    </div>

    <!-- Consultation Details Modal -->
    <div
      v-if="selectedAppointment"
      class="modal-overlay"
      @click.self="selectedAppointment = null"
    >
      <section class="modal-card">
        <div class="modal-heading">
          <div>
            <h2>Consultation Details</h2>
            <p>Review your consultation schedule and adviser notes.</p>
          </div>
          <button
            type="button"
            class="close-button"
            @click="selectedAppointment = null"
          >
            ×
          </button>
        </div>

        <div class="detail-list">
          <div>
            <span>Instructor / Adviser</span>
            <strong>{{ selectedAppointment.adviserName }}</strong>
          </div>
          <div>
            <span>Scheduled Date &amp; Time</span>
            <strong>{{ formatDateTime(selectedAppointment.scheduledAt) }}</strong>
          </div>
          <div>
            <span>Status</span>
            <strong>{{ selectedAppointment.status }}</strong>
          </div>
          <div>
            <span>Linked Warning</span>
            <strong>{{ selectedAppointment.earlyWarningSubjectCode || 'None' }}</strong>
          </div>
        </div>

        <div class="description-box">
          <span>Purpose</span>
          <p>{{ selectedAppointment.purpose }}</p>
        </div>

        <div class="response-box">
          <span>Instructor / Adviser Notes</span>
          <p v-if="selectedAppointment.notes">{{ selectedAppointment.notes }}</p>
          <p v-else class="no-response">No notes added yet.</p>
        </div>

        <div class="modal-actions">
          <button
            type="button"
            class="primary-button"
            @click="selectedAppointment = null"
          >
            Close
          </button>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.action-page {
  display: flex;
  flex-direction: column;
  gap: 22px;
  color: var(--text);
}

.page-heading,
.section-heading,
.modal-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 15px;
}

.heading-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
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

.primary-button,
.secondary-action-button,
.secondary-button,
.cancel-button,
.view-button {
  border: 1px solid var(--primary);
  border-radius: 4px;
  padding: 9px 13px;
  font-size: 12px;
  font-weight: 600;
}

.primary-button {
  background: var(--primary);
  color: #ffffff;
}

.secondary-action-button {
  background: var(--pale-blue);
  color: var(--sidebar);
  border-color: var(--border);
}

.secondary-button {
  background: var(--surface);
  color: var(--text);
  border-color: var(--border);
}

.primary-button:disabled,
.cancel-button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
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
  background: #ecfdf3;
  border: 1px solid #a7d7b5;
  color: #14532d;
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

.warning-banner {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  padding: 18px;
  background: #fff8e8;
  border: 1px solid #f2d69b;
  border-radius: 4px;
}

.warning-mark {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 27px;
  height: 27px;
  border-radius: 50%;
  background: #fde7b0;
  color: #854d0e;
  font-weight: 700;
}

.warning-banner h3 {
  margin: 0 0 5px;
  color: #854d0e;
  font-size: 14px;
}

.warning-banner p {
  margin: 0;
  color: #78551d;
  font-size: 12px;
  line-height: 1.6;
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 15px;
}

.summary-card,
.content-card,
.modal-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 4px;
}

.summary-card {
  display: flex;
  flex-direction: column;
  gap: 9px;
  padding: 18px;
}

.summary-card span,
.detail-list span,
.description-box span,
.response-box span {
  color: var(--muted);
  font-size: 12px;
}

.summary-card strong {
  font-size: 27px;
}

.summary-card small {
  color: var(--muted);
  font-size: 11px;
}

.pending-text {
  color: #b42318;
}

.completed-text {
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
  grid-template-columns: minmax(200px, 1fr) 190px;
  gap: 12px;
  margin-bottom: 18px;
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
  min-width: 720px;
  border-collapse: collapse;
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

.action-name {
  font-weight: 600;
}

.sub-line {
  display: block;
  margin-top: 3px;
  color: var(--muted);
  font-size: 11px;
  font-weight: 400;
}

.purpose-cell {
  max-width: 280px;
  white-space: normal;
  line-height: 1.45;
}

.status-badge {
  display: inline-block;
  padding: 5px 9px;
  border-radius: 4px;
  font-size: 10px;
  font-weight: 600;
  white-space: nowrap;
}

.status-badge.pending {
  background: #fef3c7;
  color: #92400e;
}

.status-badge.approved,
.status-badge.confirmed,
.status-badge.completed {
  background: #dcfce7;
  color: #14532d;
}

.status-badge.rejected,
.status-badge.cancelled {
  background: #fee4e2;
  color: #b42318;
}

.row-actions {
  display: flex;
  align-items: center;
  gap: 7px;
}

.view-button {
  background: #edf4ff;
  color: #245fc5;
}

.cancel-button {
  background: var(--surface);
  color: #b42318;
  border-color: #fecaca;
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
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  overflow-y: auto;
  background: rgba(15, 23, 42, 0.55);
}

.modal-card {
  width: 100%;
  max-width: 580px;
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

.form-group {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin-bottom: 16px;
}

.form-group label {
  font-size: 12px;
  font-weight: 600;
}

.field-hint {
  color: var(--muted);
  font-size: 11px;
}

textarea {
  resize: vertical;
}

.error-message {
  color: #b42318;
  font-size: 12px;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 20px;
}

.detail-list {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  padding: 16px;
  background: var(--background);
  border: 1px solid var(--border);
  border-radius: 4px;
}

.detail-list div {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.detail-list strong {
  font-size: 12px;
}

.description-box,
.response-box {
  margin-top: 16px;
  padding: 15px;
  border: 1px solid var(--border);
  border-radius: 4px;
}

.description-box p,
.response-box p {
  margin: 8px 0 0;
  font-size: 12px;
  line-height: 1.6;
}

.response-box {
  background: var(--background);
}

.attachment-line a {
  color: var(--primary);
  word-break: break-all;
}

.no-response {
  color: var(--muted);
}

@media (max-width: 900px) {
  .summary-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 600px) {
  .page-heading,
  .section-heading {
    align-items: flex-start;
    flex-direction: column;
  }

  .filters,
  .detail-list {
    grid-template-columns: 1fr;
  }

  .content-card,
  .modal-card {
    padding: 16px;
  }
}
</style>
