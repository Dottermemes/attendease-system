<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import StatusBadge from '~/components/common/StatusBadge.vue'
import type {
  AssignedSubjectItem,
  AssignedSubjectsResponse,
  CalendarDisplayStatus,
  CalendarSessionItem,
  CalendarSessionsResponse,
  EarlyWarningRegisterResponse,
  MarkNoClassResponse,
  RestoreSessionResponse,
} from '~/types'

definePageMeta({
  layout: 'teacher',
})

const { get, post, patch } = useApi()
const { defaultCalendarDate, getDefaultMonthStartDate } = useDefaultDates()
const { setActiveWarningsCount } = useTeacherProfile()

const currentDate = ref(getDefaultMonthStartDate())
const selectedDate = ref(defaultCalendarDate)

const subjects = ref<AssignedSubjectItem[]>([])
const selectedSubjectId = ref<number | null>(null)
const calendarData = ref<CalendarSessionsResponse | null>(null)

const loading = ref(true)
const actionLoading = ref(false)
const message = ref('')
const errorMessage = ref('')

// Mark No Class form state
const showNoClassForm = ref(false)
const noClassReason = ref('')
const confirmExistingRecords = ref(false)
const noClassFormError = ref('')

const monthNames = [
  'January', 'February', 'March', 'April',
  'May', 'June', 'July', 'August',
  'September', 'October', 'November', 'December',
]

const currentMonth = computed(() => currentDate.value.getMonth())
const currentYear = computed(() => currentDate.value.getFullYear())

const monthTitle = computed(() =>
  `${monthNames[currentMonth.value]} ${currentYear.value}`,
)

const monthParam = computed(() => {
  const year = currentYear.value
  const month = String(currentMonth.value + 1).padStart(2, '0')
  return `${year}-${month}`
})

function formatDateKey(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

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

const sessionByDate = computed(() => {
  const map = new Map<string, CalendarSessionItem>()
  const sessions = Array.isArray(calendarData.value?.sessions)
    ? calendarData.value.sessions
    : []
  for (const session of sessions) {
    map.set(session.date, session)
  }
  return map
})

const calendarDays = computed(() => {
  const firstDay = new Date(currentYear.value, currentMonth.value, 1)
  const lastDay = new Date(currentYear.value, currentMonth.value + 1, 0)

  const startOffset = (firstDay.getDay() + 6) % 7
  const totalDays = lastDay.getDate()

  const days: {
    date: string
    day: number
    isCurrentMonth: boolean
  }[] = []

  for (let i = 0; i < startOffset; i++) {
    const date = new Date(currentYear.value, currentMonth.value, 1 - (startOffset - i))
    days.push({
      date: formatDateKey(date),
      day: date.getDate(),
      isCurrentMonth: false,
    })
  }

  for (let day = 1; day <= totalDays; day++) {
    const date = new Date(currentYear.value, currentMonth.value, day)
    days.push({
      date: formatDateKey(date),
      day,
      isCurrentMonth: true,
    })
  }

  while (days.length % 7 !== 0) {
    const last = new Date(
      currentYear.value,
      currentMonth.value + 1,
      days.length - startOffset - totalDays + 1,
    )
    days.push({
      date: formatDateKey(last),
      day: last.getDate(),
      isCurrentMonth: false,
    })
  }

  return days
})

const selectedSession = computed<CalendarSessionItem | null>(
  () => sessionByDate.value.get(selectedDate.value) ?? null,
)

const summary = computed(() => calendarData.value?.summary)
const activeSubject = computed(() => calendarData.value?.subject ?? null)
const cancelledClasses = computed(() =>
  Array.isArray(calendarData.value?.cancelledClasses)
    ? calendarData.value.cancelledClasses
    : [],
)

function formatDisplayStatusLabel(status: CalendarDisplayStatus): string {
  if (status === 'recorded') return 'Recorded'
  if (status === 'no_class') return 'No Class'
  return 'Not Recorded'
}

function getStatusClass(status: CalendarDisplayStatus): string {
  return status.replace('_', '-')
}

function formatSelectedDate(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

function selectDate(date: string) {
  selectedDate.value = date
  showNoClassForm.value = false
  noClassReason.value = ''
  confirmExistingRecords.value = false
  noClassFormError.value = ''
  message.value = ''
  errorMessage.value = ''

  const parsed = new Date(`${date}T00:00:00`)
  if (
    parsed.getMonth() !== currentMonth.value ||
    parsed.getFullYear() !== currentYear.value
  ) {
    currentDate.value = new Date(parsed.getFullYear(), parsed.getMonth(), 1)
  }
}

function previousMonth() {
  currentDate.value = new Date(currentYear.value, currentMonth.value - 1, 1)
}

function nextMonth() {
  currentDate.value = new Date(currentYear.value, currentMonth.value + 1, 1)
}

function goToToday() {
  const today = new Date()
  currentDate.value = new Date(today.getFullYear(), today.getMonth(), 1)
  selectedDate.value = formatDateKey(today)
  showNoClassForm.value = false
}

async function syncWarningBadge() {
  try {
    const warningsRes = await get<EarlyWarningRegisterResponse>(
      '/teacher/early-warnings',
    )
    setActiveWarningsCount(warningsRes.summary.activeWarnings)
  } catch {
    // Non-blocking badge refresh
  }
}

async function loadCalendarSessions() {
  if (selectedSubjectId.value === null) return

  loading.value = true
  errorMessage.value = ''

  try {
    const data = await get<CalendarSessionsResponse>(
      '/teacher/calendar/sessions',
      {
        subjectId: selectedSubjectId.value,
        month: monthParam.value,
      },
    )

    calendarData.value = data

    if (!selectedDate.value.startsWith(monthParam.value)) {
      selectedDate.value = data.sessions[0]?.date ?? `${monthParam.value}-01`
    }
  } catch (error: unknown) {
    errorMessage.value = extractErrorMessage(
      error,
      'Unable to load calendar sessions from the server.',
    )
  } finally {
    loading.value = false
  }
}

async function initializeCalendar() {
  loading.value = true
  errorMessage.value = ''

  try {
    const subjectsRes = await get<AssignedSubjectsResponse>(
      '/teacher/calendar/subjects',
    )
    const subjectList = Array.isArray(subjectsRes?.assignedSubjects)
      ? subjectsRes.assignedSubjects
      : []
    subjects.value = subjectList

    if (subjectList.length > 0 && selectedSubjectId.value === null) {
      selectedSubjectId.value = subjectList[0]!.id
    } else {
      loading.value = false
    }
  } catch (error: unknown) {
    errorMessage.value = extractErrorMessage(
      error,
      'Unable to load assigned subjects.',
    )
    loading.value = false
  }
}

function openNoClassForm() {
  noClassReason.value = ''
  confirmExistingRecords.value = false
  noClassFormError.value = ''
  showNoClassForm.value = true
}

async function submitMarkNoClass() {
  if (selectedSubjectId.value === null || !selectedSession.value) return

  const trimmedReason = noClassReason.value.trim()
  if (!trimmedReason) {
    noClassFormError.value = 'Please enter a non-empty reason for marking No Class.'
    return
  }

  if (selectedSession.value.recordedCount > 0 && !confirmExistingRecords.value) {
    noClassFormError.value =
      `This session already has ${selectedSession.value.recordedCount} recorded attendance entry(s). Please confirm below before marking No Class.`
    return
  }

  actionLoading.value = true
  noClassFormError.value = ''
  errorMessage.value = ''
  message.value = ''

  try {
    const payload: Record<string, unknown> = {
      subjectId: selectedSubjectId.value,
      classDate: selectedSession.value.date,
      reason: trimmedReason,
    }
    if (selectedSession.value.recordedCount > 0) {
      payload.confirmExistingRecords = true
    }

    const res = await post<MarkNoClassResponse>(
      '/teacher/calendar/no-class',
      payload,
    )

    showNoClassForm.value = false
    noClassReason.value = ''
    confirmExistingRecords.value = false
    message.value = `${res.message} (${res.data.subjectCode} · ${res.data.date})`

    await Promise.all([loadCalendarSessions(), syncWarningBadge()])
  } catch (error: unknown) {
    noClassFormError.value = extractErrorMessage(
      error,
      'Unable to mark session as No Class.',
    )
  } finally {
    actionLoading.value = false
  }
}

async function restoreSession(sessionId: number) {
  actionLoading.value = true
  errorMessage.value = ''
  message.value = ''

  try {
    const res = await patch<RestoreSessionResponse>(
      `/teacher/calendar/sessions/${sessionId}/restore`,
    )

    message.value = `${res.message} (${res.data.subjectCode} · ${res.data.date})`
    await Promise.all([loadCalendarSessions(), syncWarningBadge()])
  } catch (error: unknown) {
    errorMessage.value = extractErrorMessage(
      error,
      'Unable to restore this class session.',
    )
  } finally {
    actionLoading.value = false
  }
}

watch([selectedSubjectId, monthParam], () => {
  if (selectedSubjectId.value !== null) {
    showNoClassForm.value = false
    loadCalendarSessions()
  }
})

onMounted(() => {
  initializeCalendar()
})
</script>

<template>
  <div class="calendar-page">
    <div class="page-heading">
      <div>
        <h1>Teacher Calendar</h1>
        <p>Inspect monthly class sessions, mark No Class days with a reason, and restore cancelled sessions.</p>
      </div>

      <div class="subject-picker">
        <label for="teacher-calendar-subject">Subject</label>
        <select id="teacher-calendar-subject" v-model="selectedSubjectId">
          <option
            v-for="subj in subjects"
            :key="subj.id"
            :value="subj.id"
          >
            {{ subj.code }} - {{ subj.name }} ({{ subj.section }})
          </option>
        </select>
      </div>
    </div>

    <div v-if="errorMessage" class="feedback-banner error-banner">
      <span>{{ errorMessage }}</span>
      <button type="button" class="retry-button" @click="loadCalendarSessions">
        Retry
      </button>
    </div>

    <!-- Summary -->
    <section class="summary-grid">
      <div class="summary-card">
        <p>Total Sessions</p>
        <h2>{{ summary?.totalSessions ?? 0 }}</h2>
        <span>Sessions in {{ monthTitle }}</span>
      </div>

      <div class="summary-card">
        <p>Recorded</p>
        <h2 class="scheduled-number">{{ summary?.recordedSessions ?? 0 }}</h2>
        <span>Sessions with attendance marks</span>
      </div>

      <div class="summary-card">
        <p>Not Recorded</p>
        <h2 class="rescheduled-number">{{ summary?.notRecordedSessions ?? 0 }}</h2>
        <span>Scheduled without marks</span>
      </div>

      <div class="summary-card">
        <p>No Class</p>
        <h2 class="no-class-number">{{ summary?.cancelledSessions ?? 0 }}</h2>
        <span>Excluded cancelled sessions</span>
      </div>
    </section>

    <!-- Calendar -->
    <section class="calendar-section">
      <div class="calendar-header">
        <div>
          <h2>{{ monthTitle }}</h2>
          <p v-if="activeSubject">
            {{ activeSubject.code }} - {{ activeSubject.name }} ({{ activeSubject.section }})
            · {{ activeSubject.schedule }}
            <template v-if="activeSubject.room"> · {{ activeSubject.room }}</template>
          </p>
          <p v-else>Select a date to view or manage its class session.</p>
        </div>

        <div class="calendar-controls">
          <button type="button" class="today-button" @click="goToToday">
            Today
          </button>

          <button type="button" class="nav-button" aria-label="Previous month" @click="previousMonth">
            ‹
          </button>

          <button type="button" class="nav-button" aria-label="Next month" @click="nextMonth">
            ›
          </button>
        </div>
      </div>

      <div class="calendar-grid">
        <div
          v-for="day in ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']"
          :key="day"
          class="weekday"
        >
          {{ day }}
        </div>

        <button
          v-for="day in calendarDays"
          :key="day.date"
          type="button"
          class="calendar-day"
          :class="{
            'outside-month': !day.isCurrentMonth,
            'selected-day': selectedDate === day.date,
          }"
          @click="selectDate(day.date)"
        >
          <span class="day-number">{{ day.day }}</span>

          <div v-if="sessionByDate.get(day.date)" class="day-events">
            <span
              class="event-dot"
              :class="getStatusClass(sessionByDate.get(day.date)!.displayStatus)"
            >
              {{ formatDisplayStatusLabel(sessionByDate.get(day.date)!.displayStatus) }}
              <template v-if="sessionByDate.get(day.date)!.recordedCount > 0">
                ({{ sessionByDate.get(day.date)!.recordedCount }})
              </template>
            </span>
          </div>
        </button>
      </div>

      <div class="calendar-legend">
        <span><i class="legend-dot recorded"></i> Recorded</span>
        <span><i class="legend-dot not-recorded"></i> Not Recorded</span>
        <span><i class="legend-dot no-class"></i> No Class</span>
      </div>
    </section>

    <!-- Selected Date Session -->
    <section class="schedule-section">
      <div class="section-heading">
        <div>
          <h2>Class Session</h2>
          <p>{{ formatSelectedDate(selectedDate) }}</p>
        </div>
      </div>

      <div v-if="message" class="message">
        {{ message }}
      </div>

      <div v-if="loading && !calendarData" class="empty-state">
        <h3>Loading sessions...</h3>
        <p>Fetching class sessions for {{ monthTitle }}.</p>
      </div>

      <div v-else-if="selectedSession && activeSubject" class="class-list">
        <div class="class-card">
          <div class="class-information">
            <div class="class-title-row">
              <h3>{{ activeSubject.code }} - {{ activeSubject.name }}</h3>

              <span
                class="status-label"
                :class="getStatusClass(selectedSession.displayStatus)"
              >
                {{ formatDisplayStatusLabel(selectedSession.displayStatus) }}
              </span>

              <span v-if="selectedSession.isLocked" class="locked-pill">
                Attendance Locked
              </span>
            </div>

            <div class="class-details">
              <span>Section: {{ activeSubject.section }}</span>
              <span>Schedule: {{ activeSubject.schedule }}</span>
              <span>Room: {{ activeSubject.room || 'TBA' }}</span>
              <span>Recorded Marks: {{ selectedSession.recordedCount }}</span>
            </div>

            <p v-if="selectedSession.cancellationReason" class="reason-text">
              <strong>No Class Reason:</strong> {{ selectedSession.cancellationReason }}
            </p>
          </div>

          <div class="class-actions">
            <button
              v-if="selectedSession.displayStatus !== 'no_class'"
              type="button"
              class="danger-button"
              :disabled="selectedSession.isLocked || actionLoading"
              @click="openNoClassForm"
            >
              Mark No Class
            </button>

            <button
              v-else
              type="button"
              class="secondary-button"
              :disabled="selectedSession.isLocked || actionLoading"
              @click="restoreSession(selectedSession.sessionId)"
            >
              {{ actionLoading ? 'Restoring...' : 'Restore Schedule' }}
            </button>
          </div>
        </div>
      </div>

      <div v-else class="empty-state">
        <h3>No Session Scheduled</h3>
        <p>There is no class session in the database for this subject on {{ selectedDate }}.</p>
      </div>
    </section>

    <!-- Mark No Class Reason Form -->
    <section v-if="showNoClassForm && selectedSession && activeSubject" class="reschedule-section">
      <div class="section-heading">
        <div>
          <h2>Mark Session as No Class</h2>
          <p>
            {{ activeSubject.code }} - {{ activeSubject.name }} · {{ formatSelectedDate(selectedSession.date) }}
          </p>
        </div>
      </div>

      <form class="no-class-form" @submit.prevent="submitMarkNoClass">
        <div class="form-group">
          <label for="no-class-reason">Cancellation Reason (required)</label>
          <input
            id="no-class-reason"
            v-model="noClassReason"
            type="text"
            maxlength="255"
            placeholder="e.g. Department seminar, weather suspension, faculty conference"
            required
          />
        </div>

        <label v-if="selectedSession.recordedCount > 0" class="confirm-checkbox">
          <input v-model="confirmExistingRecords" type="checkbox" />
          <span>
            This session already has {{ selectedSession.recordedCount }} recorded attendance entry(s).
            Confirm marking it as No Class (existing records will be excluded from totals and early warnings).
          </span>
        </label>

        <p v-if="noClassFormError" class="form-error">{{ noClassFormError }}</p>

        <div class="form-actions">
          <button
            type="button"
            class="secondary-button"
            :disabled="actionLoading"
            @click="showNoClassForm = false"
          >
            Cancel
          </button>

          <button type="submit" class="danger-button" :disabled="actionLoading">
            {{ actionLoading ? 'Saving...' : 'Confirm No Class' }}
          </button>
        </div>
      </form>
    </section>

    <!-- Cancelled Sessions List -->
    <section v-if="cancelledClasses.length > 0" class="schedule-section">
      <div class="section-heading">
        <div>
          <h2>Cancelled Classes ({{ monthTitle }})</h2>
          <p>Excluded from attendance totals and consecutive absence streaks.</p>
        </div>
      </div>

      <div class="class-list">
        <div
          v-for="item in cancelledClasses"
          :key="item.sessionId"
          class="class-card"
        >
          <div class="class-information">
            <div class="class-title-row">
              <h3>{{ item.subjectCode }} - {{ item.subjectName }}</h3>
              <StatusBadge status="No Class" />
            </div>
            <div class="class-details">
              <span>Date: {{ formatSelectedDate(item.date) }}</span>
              <span>Reason: {{ item.reason || 'No reason provided' }}</span>
            </div>
          </div>

          <div class="class-actions">
            <button
              type="button"
              class="secondary-button"
              :disabled="item.isLocked || actionLoading"
              @click="restoreSession(item.sessionId)"
            >
              Restore Schedule
            </button>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.calendar-page {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.page-heading {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  flex-wrap: wrap;
  gap: 16px;
}

.page-heading h1 {
  margin: 0 0 6px;
  color: var(--text);
  font-size: 24px;
}

.page-heading p,
.calendar-header p,
.section-heading p {
  margin: 0;
  color: var(--muted);
  font-size: 14px;
}

.subject-picker {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 260px;
}

.subject-picker label {
  font-size: 12px;
  font-weight: 600;
  color: var(--text);
}

.subject-picker select {
  padding: 9px 12px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--surface);
  color: var(--text);
  font-family: inherit;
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
  border: 1px solid var(--border);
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

/* Summary */
.summary-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
}

.summary-card {
  padding: 20px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 4px;
}

.summary-card p {
  margin: 0 0 12px;
  color: var(--muted);
  font-size: 14px;
}

.summary-card h2 {
  margin: 0 0 8px;
  color: var(--text);
  font-size: 28px;
}

.summary-card span {
  color: var(--muted);
  font-size: 12px;
}

.scheduled-number {
  color: #22A06B !important;
}

.rescheduled-number {
  color: #3478F6 !important;
}

.no-class-number {
  color: #667085 !important;
}

/* Calendar */
.calendar-section,
.schedule-section,
.reschedule-section {
  padding: 24px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 4px;
}

.calendar-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  margin-bottom: 24px;
}

.calendar-header h2,
.section-heading h2 {
  margin: 0 0 6px;
  color: var(--text);
  font-size: 18px;
}

.calendar-controls {
  display: flex;
  align-items: center;
  gap: 8px;
}

.calendar-controls button,
.class-actions button,
.form-actions button {
  font-family: inherit;
  cursor: pointer;
  border-radius: 4px;
}

.today-button,
.nav-button,
.secondary-button {
  padding: 9px 14px;
  background: var(--surface);
  border: 1px solid var(--border);
  color: var(--text);
  font-size: 12px;
  font-weight: 600;
}

.nav-button {
  width: 36px;
  height: 36px;
  padding: 0;
  font-size: 22px;
}

.danger-button {
  padding: 9px 14px;
  background: #FEE2E2;
  border: 1px solid #FECACA;
  color: #B42318;
  font-size: 12px;
  font-weight: 600;
}

.danger-button:disabled,
.secondary-button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.calendar-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  border-top: 1px solid var(--border);
  border-left: 1px solid var(--border);
}

.weekday {
  padding: 12px 4px;
  background: var(--background);
  color: var(--muted);
  font-size: 12px;
  font-weight: 600;
  text-align: center;
  border-right: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
}

.calendar-day {
  min-height: 105px;
  padding: 10px;
  background: var(--surface);
  border: 0;
  border-right: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
  color: var(--text);
  text-align: left;
  font-family: inherit;
  cursor: pointer;
}

.calendar-day:hover {
  background: var(--background);
}

.calendar-day.selected-day {
  outline: 2px solid #3478F6;
  outline-offset: -2px;
  background: var(--background);
}

.outside-month .day-number {
  color: var(--muted);
  opacity: 0.45;
}

.day-number {
  display: block;
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 600;
}

.day-events {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.event-dot {
  display: block;
  overflow: hidden;
  padding: 3px 5px;
  border-radius: 3px;
  font-size: 10px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.event-dot.recorded,
.status-label.recorded {
  background: #DCFCE7;
  color: #14532D;
}

.event-dot.not-recorded,
.status-label.not-recorded {
  background: #EDF4FF;
  color: #2457A7;
}

.event-dot.no-class,
.status-label.no-class {
  background: #F1F5F9;
  color: #475569;
}

.calendar-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 20px;
  margin-top: 20px;
  color: var(--muted);
  font-size: 12px;
}

.calendar-legend span {
  display: flex;
  align-items: center;
  gap: 7px;
}

.legend-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
}

.legend-dot.recorded {
  background: #22A06B;
}

.legend-dot.not-recorded {
  background: #3478F6;
}

.legend-dot.no-class {
  background: #94A3B8;
}

.section-heading {
  margin-bottom: 20px;
}

.message {
  margin-bottom: 16px;
  padding: 10px 12px;
  border-radius: 4px;
  background: #EDF4FF;
  color: #1E59CB;
  font-size: 13px;
}

.class-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.class-card {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 20px;
  padding: 18px;
  background: var(--background);
  border: 1px solid var(--border);
  border-radius: 4px;
}

.class-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.class-title-row h3 {
  margin: 0;
  color: var(--text);
  font-size: 14px;
}

.status-label {
  padding: 4px 8px;
  border-radius: 3px;
  font-size: 11px;
  font-weight: 600;
}

.locked-pill {
  padding: 4px 8px;
  border-radius: 3px;
  font-size: 11px;
  font-weight: 600;
  background: #FEF3C7;
  color: #A16207;
}

.class-details {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  margin-top: 10px;
  color: var(--muted);
  font-size: 12px;
}

.reason-text {
  margin: 10px 0 0;
  color: var(--muted);
  font-size: 12px;
}

.reason-text strong {
  color: var(--text);
}

.class-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.no-class-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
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
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--background);
  color: var(--text);
  font-family: inherit;
  font-size: 13px;
}

.confirm-checkbox {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 12px;
  color: #92400E;
  background: #FEF3C7;
  border: 1px solid #FDE68A;
  border-radius: 4px;
  padding: 10px 12px;
}

.form-error {
  margin: 0;
  color: #B42318;
  font-size: 12px;
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.empty-state {
  padding: 28px 16px;
  text-align: center;
  border: 1px dashed var(--border);
  border-radius: 4px;
}

.empty-state h3 {
  margin: 0 0 6px;
  color: var(--text);
  font-size: 15px;
}

.empty-state p {
  margin: 0;
  color: var(--muted);
  font-size: 12px;
}

@media (max-width: 900px) {
  .summary-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 600px) {
  .subject-picker {
    width: 100%;
    min-width: 0;
  }

  .calendar-section,
  .schedule-section,
  .reschedule-section {
    padding: 14px;
  }

  .calendar-header,
  .class-card {
    align-items: flex-start;
    flex-direction: column;
  }

  .calendar-day {
    min-height: 70px;
    padding: 6px;
  }
}
</style>
