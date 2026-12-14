<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import type {
  AllClassSessionsResponse,
  AssignedSubjectItem,
  AssignedSubjectsResponse,
  CreateSessionResponse,
  EarlyWarningRegisterResponse,
  ManagedClassSessionItem,
  MarkNoClassResponse,
  RestoreSessionResponse,
  UpdateSessionResponse,
} from '~/types'

definePageMeta({
  layout: 'teacher',
})

const { get, post, patch } = useApi()
const { setActiveWarningsCount } = useTeacherProfile()

const subjects = ref<AssignedSubjectItem[]>([])
const sessionsData = ref<AllClassSessionsResponse | null>(null)
const subjectFilter = ref<string>('all')
const statusFilter = ref<'all' | 'scheduled' | 'held' | 'no_class'>('all')

const loading = ref(true)
const errorMessage = ref('')
const feedbackMessage = ref('')

// Add session modal
const showAddModal = ref(false)
const addSubjectId = ref<string>('')
const addDate = ref('')
const addStartTime = ref('')
const addEndTime = ref('')
const addSaving = ref(false)
const addError = ref('')

// Reschedule / edit session modal
const editingSession = ref<ManagedClassSessionItem | null>(null)
const editDate = ref('')
const editStartTime = ref('')
const editEndTime = ref('')
const editRoom = ref('')
const editSaving = ref(false)
const editError = ref('')

// No Class modal
const noClassSession = ref<ManagedClassSessionItem | null>(null)
const noClassReason = ref('')
const confirmExistingRecords = ref(false)
const noClassSaving = ref(false)
const noClassError = ref('')

const restoringId = ref<number | null>(null)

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

async function loadSubjects() {
  try {
    const res = await get<AssignedSubjectsResponse>('/teacher/calendar/subjects')
    subjects.value = Array.isArray(res?.assignedSubjects)
      ? res.assignedSubjects
      : []
  } catch {
    // Non-blocking filter load
  }
}

async function loadSessions() {
  loading.value = true
  errorMessage.value = ''

  try {
    const query: Record<string, string | number> = {}
    if (subjectFilter.value !== 'all') {
      query.subjectId = Number(subjectFilter.value)
    }
    if (statusFilter.value !== 'all') {
      query.status = statusFilter.value
    }

    sessionsData.value = await get<AllClassSessionsResponse>(
      '/teacher/calendar/all-sessions',
      query,
    )
  } catch (error: unknown) {
    errorMessage.value = extractErrorMessage(
      error,
      'Unable to load class sessions from the server.',
    )
  } finally {
    loading.value = false
  }
}

const sessions = computed<ManagedClassSessionItem[]>(() =>
  Array.isArray(sessionsData.value?.sessions) ? sessionsData.value.sessions : [],
)

const totalClasses = computed(
  () => sessionsData.value?.summary.totalSessions ?? 0,
)
const scheduledClasses = computed(
  () => sessionsData.value?.summary.scheduledSessions ?? 0,
)
const heldClasses = computed(
  () => sessionsData.value?.summary.heldSessions ?? 0,
)
const noClassCount = computed(
  () => sessionsData.value?.summary.noClassSessions ?? 0,
)

function formatDate(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

function formatTime12h(time24: string): string {
  const [hourStr, minuteStr] = time24.split(':')
  const hourNum = Number(hourStr)
  if (Number.isNaN(hourNum) || !minuteStr) return time24
  const period = hourNum >= 12 ? 'PM' : 'AM'
  const hour12 = hourNum % 12 === 0 ? 12 : hourNum % 12
  return `${hour12}:${minuteStr} ${period}`
}

function formatSessionTime(item: ManagedClassSessionItem): string {
  if (item.startTime && item.endTime) {
    return `${formatTime12h(item.startTime)} – ${formatTime12h(item.endTime)}`
  }
  if (item.startTime) {
    return formatTime12h(item.startTime)
  }
  return item.schedule
}

function openAddModal() {
  addSubjectId.value = subjects.value[0] ? String(subjects.value[0].id) : ''
  addDate.value = ''
  addStartTime.value = ''
  addEndTime.value = ''
  addError.value = ''
  showAddModal.value = true
}

function closeAddModal() {
  showAddModal.value = false
  addError.value = ''
}

async function submitAddSession() {
  if (!addSubjectId.value || !addDate.value) {
    addError.value = 'Please select a subject and class date.'
    return
  }

  if (addStartTime.value && addEndTime.value && addStartTime.value >= addEndTime.value) {
    addError.value = 'End time must be later than start time.'
    return
  }

  addSaving.value = true
  addError.value = ''
  feedbackMessage.value = ''

  try {
    const res = await post<CreateSessionResponse>('/teacher/calendar/sessions', {
      subjectId: Number(addSubjectId.value),
      sessionDate: addDate.value,
      ...(addStartTime.value ? { startTime: addStartTime.value } : {}),
      ...(addEndTime.value ? { endTime: addEndTime.value } : {}),
    })

    feedbackMessage.value = res.message
    closeAddModal()
    await loadSessions()
  } catch (error: unknown) {
    addError.value = extractErrorMessage(
      error,
      'Unable to create class session.',
    )
  } finally {
    addSaving.value = false
  }
}

function openReschedule(item: ManagedClassSessionItem) {
  editingSession.value = item
  editDate.value = item.date
  editStartTime.value = item.startTime ?? ''
  editEndTime.value = item.endTime ?? ''
  editRoom.value = item.room ?? ''
  editError.value = ''
  feedbackMessage.value = ''
}

function closeReschedule() {
  editingSession.value = null
  editError.value = ''
}

async function saveReschedule() {
  if (!editingSession.value || !editDate.value) {
    editError.value = 'Please select a valid class date.'
    return
  }

  if (editStartTime.value && editEndTime.value && editStartTime.value >= editEndTime.value) {
    editError.value = 'End time must be later than start time.'
    return
  }

  editSaving.value = true
  editError.value = ''
  feedbackMessage.value = ''

  try {
    const res = await patch<UpdateSessionResponse>(
      `/teacher/calendar/sessions/${editingSession.value.sessionId}`,
      {
        sessionDate: editDate.value,
        startTime: editStartTime.value || null,
        endTime: editEndTime.value || null,
        room: editRoom.value.trim() || null,
      },
    )

    feedbackMessage.value = res.message
    closeReschedule()
    await loadSessions()
    if (res.earlyWarningsSynced) {
      await syncWarningBadge()
    }
  } catch (error: unknown) {
    editError.value = extractErrorMessage(
      error,
      'Unable to update class session schedule.',
    )
  } finally {
    editSaving.value = false
  }
}

function openNoClassModal(item: ManagedClassSessionItem) {
  noClassSession.value = item
  noClassReason.value = item.cancellationReason ?? ''
  confirmExistingRecords.value = false
  noClassError.value = ''
  feedbackMessage.value = ''
}

function closeNoClassModal() {
  noClassSession.value = null
  noClassError.value = ''
}

async function submitMarkNoClass() {
  if (!noClassSession.value) return

  const trimmedReason = noClassReason.value.trim()
  if (!trimmedReason) {
    noClassError.value = 'Please provide a reason for marking No Class.'
    return
  }

  if (noClassSession.value.recordedCount > 0 && !confirmExistingRecords.value) {
    noClassError.value =
      'Please confirm that you want to cancel a session with recorded attendance.'
    return
  }

  noClassSaving.value = true
  noClassError.value = ''
  feedbackMessage.value = ''

  try {
    const res = await post<MarkNoClassResponse>('/teacher/calendar/no-class', {
      subjectId: noClassSession.value.subjectId,
      classDate: noClassSession.value.date,
      reason: trimmedReason,
      ...(noClassSession.value.recordedCount > 0
        ? { confirmExistingRecords: true }
        : {}),
    })

    feedbackMessage.value = res.message
    closeNoClassModal()
    await loadSessions()
    if (res.data.earlyWarningsSynced) {
      await syncWarningBadge()
    }
  } catch (error: unknown) {
    noClassError.value = extractErrorMessage(
      error,
      'Unable to mark session as No Class.',
    )
  } finally {
    noClassSaving.value = false
  }
}

async function restoreSession(item: ManagedClassSessionItem) {
  restoringId.value = item.sessionId
  errorMessage.value = ''
  feedbackMessage.value = ''

  try {
    const res = await patch<RestoreSessionResponse>(
      `/teacher/calendar/sessions/${item.sessionId}/restore`,
    )
    feedbackMessage.value = res.message
    await loadSessions()
    if (res.data.earlyWarningsSynced) {
      await syncWarningBadge()
    }
  } catch (error: unknown) {
    errorMessage.value = extractErrorMessage(
      error,
      'Unable to restore class session.',
    )
  } finally {
    restoringId.value = null
  }
}

watch([subjectFilter, statusFilter], () => {
  loadSessions()
})

onMounted(async () => {
  await Promise.all([loadSubjects(), loadSessions()])
})
</script>

<template>
  <div class="class-management">
    <section class="page-heading">
      <div>
        <h1>Class Management</h1>
        <p>Schedule, update, cancel, and restore your class sessions across assigned subjects.</p>
      </div>

      <button type="button" class="primary-button" @click="openAddModal">
        + Add Class Session
      </button>
    </section>

    <div v-if="errorMessage" class="feedback-banner error-banner">
      <span>{{ errorMessage }}</span>
      <button type="button" class="retry-button" @click="loadSessions">
        Retry
      </button>
    </div>

    <div v-if="feedbackMessage" class="feedback-banner success-banner">
      <span>{{ feedbackMessage }}</span>
      <button type="button" class="dismiss-button" @click="feedbackMessage = ''">
        ×
      </button>
    </div>

    <section class="summary-grid">
      <div class="summary-card">
        <span>Total Sessions</span>
        <strong>{{ totalClasses }}</strong>
        <p>Matching class sessions</p>
      </div>

      <div class="summary-card">
        <span>Scheduled</span>
        <strong>{{ scheduledClasses }}</strong>
        <p>Upcoming or pending attendance</p>
      </div>

      <div class="summary-card">
        <span>Held</span>
        <strong>{{ heldClasses }}</strong>
        <p>Conducted class sessions</p>
      </div>

      <div class="summary-card">
        <span>No Class</span>
        <strong>{{ noClassCount }}</strong>
        <p>Excluded from attendance totals</p>
      </div>
    </section>

    <section class="classes-section">
      <div class="section-heading">
        <div>
          <h2>Class Sessions</h2>
          <p>Manage session dates, times, cancellation reasons, and default rooms.</p>
        </div>

        <div class="filter-bar">
          <select v-model="subjectFilter" aria-label="Filter by subject">
            <option value="all">All Subjects</option>
            <option
              v-for="subj in subjects"
              :key="subj.id"
              :value="String(subj.id)"
            >
              {{ subj.code }} - {{ subj.name }}
            </option>
          </select>

          <select v-model="statusFilter" aria-label="Filter by status">
            <option value="all">All Statuses</option>
            <option value="scheduled">Scheduled</option>
            <option value="held">Held</option>
            <option value="no_class">No Class</option>
          </select>
        </div>
      </div>

      <div v-if="loading && sessions.length === 0" class="empty-state">
        Loading class sessions...
      </div>

      <div v-else class="table-wrapper">
        <table class="classes-table">
          <thead>
            <tr>
              <th>Subject</th>
              <th>Section</th>
              <th>Date</th>
              <th>Time / Schedule</th>
              <th>Room</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            <tr v-for="item in sessions" :key="item.sessionId">
              <td>
                <div class="subject-name">
                  {{ item.subjectCode }} - {{ item.subjectName }}
                </div>
                <small v-if="item.cancellationReason" class="sub-note">
                  Reason: {{ item.cancellationReason }}
                </small>
                <small v-else-if="item.recordedCount > 0" class="sub-note">
                  {{ item.recordedCount }} attendance record(s)
                </small>
              </td>
              <td>{{ item.section }}</td>
              <td>{{ formatDate(item.date) }}</td>
              <td>{{ formatSessionTime(item) }}</td>
              <td>{{ item.room || 'TBA' }}</td>

              <td>
                <span
                  class="status-badge"
                  :class="item.sessionStatus.replace('_', '-')"
                >
                  {{ item.displayStatus }}
                </span>
                <small v-if="item.isLocked" class="locked-tag">Locked</small>
              </td>

              <td>
                <div class="action-buttons">
                  <button
                    type="button"
                    class="action-button reschedule-button"
                    :disabled="item.sessionStatus === 'no_class' || item.isLocked"
                    @click="openReschedule(item)"
                  >
                    Reschedule
                  </button>

                  <button
                    v-if="item.sessionStatus !== 'no_class'"
                    type="button"
                    class="action-button no-class-button"
                    :disabled="item.isLocked"
                    @click="openNoClassModal(item)"
                  >
                    No Class
                  </button>

                  <button
                    v-else
                    type="button"
                    class="action-button restore-button"
                    :disabled="item.isLocked || restoringId === item.sessionId"
                    @click="restoreSession(item)"
                  >
                    {{ restoringId === item.sessionId ? 'Restoring...' : 'Restore Schedule' }}
                  </button>
                </div>
              </td>
            </tr>

            <tr v-if="!loading && sessions.length === 0">
              <td colspan="7" class="empty-state">
                No class sessions found for the selected filters.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Add Class Session Modal -->
    <div v-if="showAddModal" class="modal-overlay" @click.self="closeAddModal">
      <section class="modal-card">
        <div class="modal-heading">
          <div>
            <h2>Add Class Session</h2>
            <p>Create a new scheduled class session for one of your subjects.</p>
          </div>
          <button type="button" class="close-button" @click="closeAddModal">×</button>
        </div>

        <form class="modal-form" @submit.prevent="submitAddSession">
          <div class="form-group">
            <label for="add-subject">Subject</label>
            <select id="add-subject" v-model="addSubjectId" required>
              <option value="" disabled>Select a subject</option>
              <option
                v-for="subj in subjects"
                :key="subj.id"
                :value="String(subj.id)"
              >
                {{ subj.code }} - {{ subj.name }} ({{ subj.section }})
              </option>
            </select>
          </div>

          <div class="form-group">
            <label for="add-date">Class Date</label>
            <input id="add-date" v-model="addDate" type="date" required />
          </div>

          <div class="time-row">
            <div class="form-group">
              <label for="add-start">Start Time (optional)</label>
              <input id="add-start" v-model="addStartTime" type="time" />
            </div>

            <div class="form-group">
              <label for="add-end">End Time (optional)</label>
              <input id="add-end" v-model="addEndTime" type="time" />
            </div>
          </div>

          <p v-if="addError" class="error-text">{{ addError }}</p>

          <div class="form-actions">
            <button type="button" class="cancel-button" @click="closeAddModal">
              Cancel
            </button>
            <button type="submit" class="save-button" :disabled="addSaving">
              {{ addSaving ? 'Creating...' : 'Create Session' }}
            </button>
          </div>
        </form>
      </section>
    </div>

    <!-- Reschedule Session Modal -->
    <div
      v-if="editingSession"
      class="modal-overlay"
      @click.self="closeReschedule"
    >
      <section class="modal-card">
        <div class="modal-heading">
          <div>
            <h2>Reschedule Session</h2>
            <p>
              {{ editingSession.subjectCode }} - {{ editingSession.subjectName }}
              ({{ editingSession.section }})
            </p>
          </div>
          <button type="button" class="close-button" @click="closeReschedule">×</button>
        </div>

        <form class="modal-form" @submit.prevent="saveReschedule">
          <div class="form-group">
            <label for="edit-date">Session Date</label>
            <input id="edit-date" v-model="editDate" type="date" required />
          </div>

          <div class="time-row">
            <div class="form-group">
              <label for="edit-start">Start Time</label>
              <input id="edit-start" v-model="editStartTime" type="time" />
            </div>

            <div class="form-group">
              <label for="edit-end">End Time</label>
              <input id="edit-end" v-model="editEndTime" type="time" />
            </div>
          </div>

          <div class="form-group">
            <label for="edit-room">Subject Room</label>
            <input
              id="edit-room"
              v-model="editRoom"
              type="text"
              maxlength="50"
              placeholder="e.g. CL 201"
            />
            <small class="field-hint">
              Room is stored on the subject record; updating it applies to all sessions of {{ editingSession.subjectCode }}.
            </small>
          </div>

          <p v-if="editError" class="error-text">{{ editError }}</p>

          <div class="form-actions">
            <button type="button" class="cancel-button" @click="closeReschedule">
              Cancel
            </button>
            <button type="submit" class="save-button" :disabled="editSaving">
              {{ editSaving ? 'Saving...' : 'Save Schedule' }}
            </button>
          </div>
        </form>
      </section>
    </div>

    <!-- Mark No Class Modal -->
    <div
      v-if="noClassSession"
      class="modal-overlay"
      @click.self="closeNoClassModal"
    >
      <section class="modal-card">
        <div class="modal-heading">
          <div>
            <h2>Mark Session as No Class</h2>
            <p>
              {{ noClassSession.subjectCode }} · {{ formatDate(noClassSession.date) }}
            </p>
          </div>
          <button type="button" class="close-button" @click="closeNoClassModal">×</button>
        </div>

        <form class="modal-form" @submit.prevent="submitMarkNoClass">
          <div class="form-group">
            <label for="no-class-reason">Cancellation Reason</label>
            <textarea
              id="no-class-reason"
              v-model="noClassReason"
              rows="3"
              maxlength="255"
              placeholder="e.g. Department seminar, Holiday, Weather suspension..."
              required
            ></textarea>
          </div>

          <label v-if="noClassSession.recordedCount > 0" class="checkbox-row">
            <input v-model="confirmExistingRecords" type="checkbox" />
            <span>
              This session already has {{ noClassSession.recordedCount }} attendance record(s). Confirm marking as No Class and recalculating early warnings.
            </span>
          </label>

          <p v-if="noClassError" class="error-text">{{ noClassError }}</p>

          <div class="form-actions">
            <button type="button" class="cancel-button" @click="closeNoClassModal">
              Cancel
            </button>
            <button type="submit" class="danger-button" :disabled="noClassSaving">
              {{ noClassSaving ? 'Saving...' : 'Confirm No Class' }}
            </button>
          </div>
        </form>
      </section>
    </div>
  </div>
</template>

<style scoped>
.class-management {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.page-heading,
.section-heading,
.modal-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.page-heading h1,
.section-heading h2,
.modal-heading h2 {
  margin: 0 0 6px;
  color: var(--text);
}

.page-heading p,
.section-heading p,
.modal-heading p {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

.primary-button {
  padding: 10px 14px;
  border: 1px solid var(--primary);
  border-radius: 4px;
  background: var(--primary);
  color: #ffffff;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
}

.primary-button:hover {
  opacity: 0.92;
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
.classes-section,
.modal-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 4px;
}

.summary-card {
  padding: 20px;
}

.summary-card span {
  display: block;
  color: var(--muted);
  font-size: 13px;
}

.summary-card strong {
  display: block;
  margin: 12px 0 6px;
  color: var(--text);
  font-size: 28px;
}

.summary-card p {
  margin: 0;
  color: var(--muted);
  font-size: 12px;
}

.classes-section {
  padding: 20px;
}

.filter-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.filter-bar select {
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--background);
  color: var(--text);
  font: inherit;
  font-size: 13px;
}

.table-wrapper {
  width: 100%;
  overflow-x: auto;
  margin-top: 20px;
}

.classes-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
  white-space: nowrap;
}

.classes-table th,
.classes-table td {
  padding: 14px 12px;
  border-bottom: 1px solid var(--border);
  font-size: 13px;
}

.classes-table th {
  color: var(--muted);
  font-weight: 600;
}

.classes-table td {
  color: var(--text);
}

.subject-name {
  font-weight: 600;
}

.sub-note {
  display: block;
  margin-top: 3px;
  color: var(--muted);
  font-size: 11px;
  white-space: normal;
  max-width: 260px;
}

.status-badge {
  display: inline-block;
  padding: 5px 9px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 600;
}

.status-badge.scheduled {
  background: #edf4ff;
  color: #1e59cb;
}

.status-badge.held {
  background: #dcfce7;
  color: #14532d;
}

.status-badge.no-class {
  background: #f1f3f5;
  color: #667085;
}

.locked-tag {
  margin-left: 6px;
  color: var(--muted);
  font-size: 11px;
}

.action-buttons {
  display: flex;
  gap: 6px;
}

.action-button,
.save-button,
.cancel-button,
.danger-button {
  padding: 8px 11px;
  border: 1px solid transparent;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 600;
}

.reschedule-button,
.save-button {
  background: var(--primary);
  color: #ffffff;
}

.restore-button {
  background: #edf4ff;
  color: #1e59cb;
  border-color: #bfd6ff;
}

.no-class-button {
  background: var(--background);
  color: var(--text);
  border-color: var(--border);
}

.danger-button {
  background: #b42318;
  color: #ffffff;
}

.action-button:disabled,
.save-button:disabled,
.danger-button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.cancel-button {
  background: var(--surface);
  color: var(--text);
  border-color: var(--border);
}

.empty-state {
  padding: 28px;
  color: var(--muted);
  text-align: center;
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
  background: rgba(15, 23, 42, 0.55);
}

.modal-card {
  width: 100%;
  max-width: 520px;
  max-height: 90vh;
  overflow-y: auto;
  padding: 24px;
}

.modal-heading {
  margin-bottom: 20px;
}

.close-button {
  border: none;
  background: transparent;
  color: var(--muted);
  font-size: 26px;
  line-height: 1;
}

.modal-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.time-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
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

.form-group input,
.form-group select,
.form-group textarea {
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

.form-group input:focus,
.form-group select:focus,
.form-group textarea:focus {
  border-color: var(--primary);
}

.field-hint {
  color: var(--muted);
  font-size: 11px;
  line-height: 1.4;
}

.checkbox-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 12px;
  color: var(--text);
  line-height: 1.5;
}

.checkbox-row input {
  width: auto;
  margin-top: 2px;
}

.error-text {
  margin: 0;
  color: #b42318;
  font-size: 12px;
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 4px;
}

@media (max-width: 1000px) {
  .summary-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .section-heading {
    flex-direction: column;
    align-items: flex-start;
  }
}

@media (max-width: 600px) {
  .page-heading {
    flex-direction: column;
    align-items: flex-start;
  }

  .summary-grid,
  .time-row {
    grid-template-columns: 1fr;
  }

  .classes-section {
    padding: 14px;
  }
}
</style>
