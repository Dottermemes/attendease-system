<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import StatusBadge from '~/components/common/StatusBadge.vue'
import type {
  StudentCalendarEntry,
  StudentCalendarEventType,
  StudentCalendarSessionsResponse,
  StudentCalendarSubjectItem,
} from '~/types'

definePageMeta({
  layout: 'student',
})

const { get } = useApi()
const { defaultCalendarDate, getDefaultMonthStartDate } = useDefaultDates()
const { setStudentProfile } = useStudentProfile()

const currentMonth = ref(getDefaultMonthStartDate())
const selectedDate = ref(defaultCalendarDate)
const selectedSubjectId = ref<number | null>(null)

const subjects = ref<StudentCalendarSubjectItem[]>([])
const calendarData = ref<StudentCalendarSessionsResponse | null>(null)
const loading = ref(true)
const errorMessage = ref('')

const monthParam = computed(() => {
  const year = currentMonth.value.getFullYear()
  const month = String(currentMonth.value.getMonth() + 1).padStart(2, '0')
  return `${year}-${month}`
})

const monthLabel = computed(() =>
  currentMonth.value.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  }),
)

const todayDate = computed(
  () => calendarData.value?.todayDate ?? formatDate(new Date()),
)

const entryByDate = computed(() => {
  const map = new Map<string, StudentCalendarEntry>()
  const entries = Array.isArray(calendarData.value?.entries)
    ? calendarData.value.entries
    : []
  for (const entry of entries) {
    map.set(entry.date, entry)
  }
  return map
})

const calendarDays = computed(() => {
  const year = currentMonth.value.getFullYear()
  const month = currentMonth.value.getMonth()

  const firstDay = new Date(year, month, 1)
  const lastDay = new Date(year, month + 1, 0)

  const mondayOffset = (firstDay.getDay() + 6) % 7
  const days: Array<{
    date: string
    day: number
    currentMonth: boolean
  }> = []

  const previousMonthLastDay = new Date(year, month, 0).getDate()

  for (let i = mondayOffset - 1; i >= 0; i--) {
    const day = previousMonthLastDay - i
    const date = new Date(year, month - 1, day)
    days.push({ date: formatDate(date), day, currentMonth: false })
  }

  for (let day = 1; day <= lastDay.getDate(); day++) {
    const date = new Date(year, month, day)
    days.push({ date: formatDate(date), day, currentMonth: true })
  }

  const remaining = 42 - days.length
  for (let day = 1; day <= remaining; day++) {
    const date = new Date(year, month + 1, day)
    days.push({ date: formatDate(date), day, currentMonth: false })
  }

  return days
})

const selectedEntry = computed<StudentCalendarEntry | null>(
  () => entryByDate.value.get(selectedDate.value) ?? null,
)

const selectedNoClassNotice = computed(() => {
  const notices = Array.isArray(calendarData.value?.noClassNotices)
    ? calendarData.value.noClassNotices
    : []
  return notices.find(notice => notice.date === selectedDate.value) ?? null
})

const summary = computed(() => calendarData.value?.summary)
const activeSubject = computed(() => calendarData.value?.subject ?? null)
const noClassNotices = computed(() =>
  Array.isArray(calendarData.value?.noClassNotices)
    ? calendarData.value.noClassNotices
    : [],
)

function formatDate(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function getEventClass(eventType: StudentCalendarEventType) {
  return eventType.replace('_', '-')
}

function formatSelectedDate(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

function changeMonth(amount: number) {
  currentMonth.value = new Date(
    currentMonth.value.getFullYear(),
    currentMonth.value.getMonth() + amount,
    1,
  )
}

function goToToday() {
  const target = new Date(`${todayDate.value}T00:00:00`)
  currentMonth.value = new Date(target.getFullYear(), target.getMonth(), 1)
  selectedDate.value = todayDate.value
}

function selectDate(date: string) {
  selectedDate.value = date

  const selected = new Date(`${date}T00:00:00`)
  if (
    selected.getMonth() !== currentMonth.value.getMonth() ||
    selected.getFullYear() !== currentMonth.value.getFullYear()
  ) {
    currentMonth.value = new Date(
      selected.getFullYear(),
      selected.getMonth(),
      1,
    )
  }
}

async function loadCalendarSessions() {
  loading.value = true
  errorMessage.value = ''

  try {
    const query: Record<string, string | number> = {
      month: monthParam.value,
    }
    if (selectedSubjectId.value !== null) {
      query.subjectId = selectedSubjectId.value
    }

    const data = await get<StudentCalendarSessionsResponse>(
      '/student/calendar/sessions',
      query,
    )

    calendarData.value = data
    setStudentProfile(data.student)

    if (selectedSubjectId.value === null) {
      selectedSubjectId.value = data.subject.id
    }

    // Ensure selectedDate belongs to the displayed month if switching months
    if (!selectedDate.value.startsWith(monthParam.value)) {
      selectedDate.value =
        data.entries[0]?.date ?? `${monthParam.value}-01`
    }
  } catch (error: unknown) {
    errorMessage.value =
      error instanceof Error
        ? error.message
        : 'Unable to load calendar sessions from the server.'
  } finally {
    loading.value = false
  }
}

async function initializeCalendar() {
  loading.value = true
  errorMessage.value = ''

  try {
    const res = await get<StudentCalendarSubjectItem[]>(
      '/student/calendar/subjects',
    )
    const subjectList = Array.isArray(res) ? res : []
    subjects.value = subjectList

    if (subjectList.length > 0 && selectedSubjectId.value === null) {
      selectedSubjectId.value = subjectList[0]!.id
    }

    await loadCalendarSessions()
  } catch (error: unknown) {
    errorMessage.value =
      error instanceof Error
        ? error.message
        : 'Unable to load calendar subjects from the server.'
    loading.value = false
  }
}

watch([selectedSubjectId, monthParam], () => {
  if (selectedSubjectId.value !== null) {
    loadCalendarSessions()
  }
})

onMounted(() => {
  initializeCalendar()
})
</script>

<template>
  <div class="student-calendar">
    <div class="page-heading">
      <div>
        <h1>My Calendar</h1>
        <p>View your subject attendance statuses, No Class notices, and upcoming unrecorded sessions.</p>
      </div>

      <div class="subject-picker">
        <label for="calendar-subject">Subject</label>
        <select id="calendar-subject" v-model="selectedSubjectId">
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

    <div class="summary-grid">
      <div class="summary-card">
        <p>Attendance Rate</p>
        <h2>{{ summary?.attendanceRatePercent ?? 0 }}%</h2>
        <span>{{ summary?.standing ?? 'Loading...' }}</span>
      </div>

      <div class="summary-card">
        <p>Present / Late</p>
        <h2 class="scheduled-number">
          {{ (summary?.present ?? 0) + (summary?.late ?? 0) }}
        </h2>
        <span>
          Present: {{ summary?.present ?? 0 }} · Late: {{ summary?.late ?? 0 }}
          <template v-if="(summary?.excused ?? 0) > 0">
            · Excused: {{ summary?.excused }}
          </template>
        </span>
      </div>

      <div class="summary-card">
        <p>Absent</p>
        <h2 class="absent-number">{{ summary?.absent ?? 0 }}</h2>
        <span>
          Consecutive: {{ summary?.riskAssessment.consecutiveAbsences ?? 0 }}
        </span>
      </div>

      <div class="summary-card">
        <p>No Class / Pending</p>
        <h2 class="no-class-number">{{ summary?.noClass ?? 0 }}</h2>
        <span>{{ summary?.notRecorded ?? 0 }} not recorded</span>
      </div>
    </div>

    <section class="calendar-card">
      <div class="calendar-header">
        <div>
          <h2>{{ monthLabel }}</h2>
          <p v-if="activeSubject">
            {{ activeSubject.code }} - {{ activeSubject.name }} · {{ activeSubject.schedule }}
            <template v-if="activeSubject.room"> · {{ activeSubject.room }}</template>
            · {{ activeSubject.facultyName }}
          </p>
          <p v-else>Select a date to view your attendance status.</p>
        </div>

        <div class="calendar-controls">
          <button type="button" class="control-button" @click="goToToday">
            Today
          </button>

          <button
            type="button"
            class="control-button arrow-button"
            aria-label="Previous month"
            @click="changeMonth(-1)"
          >
            ‹
          </button>

          <button
            type="button"
            class="control-button arrow-button"
            aria-label="Next month"
            @click="changeMonth(1)"
          >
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
            'other-month': !day.currentMonth,
            selected: selectedDate === day.date,
            'today-cell': day.date === todayDate,
          }"
          @click="selectDate(day.date)"
        >
          <span class="day-number">{{ day.day }}</span>

          <div v-if="entryByDate.get(day.date)" class="day-events">
            <span
              class="event-label"
              :class="getEventClass(entryByDate.get(day.date)!.eventType)"
            >
              {{ entryByDate.get(day.date)!.status }}
            </span>

            <span
              v-if="entryByDate.get(day.date)!.isMonitoringReviewDate"
              class="event-label review-date"
            >
              Review
            </span>
          </div>
        </button>
      </div>

      <div class="calendar-legend">
        <span><i class="legend-dot present-dot"></i> Present</span>
        <span><i class="legend-dot absent-dot"></i> Absent</span>
        <span><i class="legend-dot late-dot"></i> Late</span>
        <span><i class="legend-dot excused-dot"></i> Excused</span>
        <span><i class="legend-dot no-class-dot"></i> No Class</span>
        <span><i class="legend-dot not-recorded-dot"></i> Not Recorded</span>
      </div>

      <p v-if="calendarData?.legend.note" class="legend-note">
        {{ calendarData.legend.note }}
      </p>
    </section>

    <section class="schedule-card">
      <div class="schedule-header">
        <div>
          <h2>Session Details</h2>
          <p>{{ formatSelectedDate(selectedDate) }}</p>
        </div>

        <span v-if="selectedEntry" class="class-count">
          {{ selectedEntry.source === 'recorded' ? 'Recorded' : selectedEntry.source === 'session' ? 'Session' : 'Scheduled' }}
        </span>
      </div>

      <div v-if="loading && !calendarData" class="empty-schedule">
        <h3>Loading calendar...</h3>
        <p>Fetching attendance entries for {{ monthLabel }}.</p>
      </div>

      <div v-else-if="selectedEntry && activeSubject" class="schedule-list">
        <div class="schedule-item">
          <div class="schedule-main">
            <div class="schedule-title">
              <h3>{{ activeSubject.code }} - {{ activeSubject.name }}</h3>
              <StatusBadge :status="selectedEntry.status" />
            </div>

            <p class="schedule-section">
              {{ activeSubject.section }} · {{ activeSubject.facultyName }}
            </p>

            <div class="schedule-details">
              <span>Schedule: {{ activeSubject.schedule }}</span>
              <span>Room: {{ activeSubject.room || 'TBA' }}</span>
            </div>

            <p v-if="selectedNoClassNotice?.reason" class="schedule-note">
              <strong>No Class Reason:</strong> {{ selectedNoClassNotice.reason }}
            </p>
            <p v-else-if="selectedEntry.label" class="schedule-note">
              {{ selectedEntry.label }}
            </p>

            <p v-if="selectedEntry.isExcludedFromTotals" class="schedule-note">
              This date is excluded from attendance rate totals.
            </p>
          </div>
        </div>
      </div>

      <div v-else class="empty-schedule">
        <h3>No session on this date</h3>
        <p>There is no scheduled or recorded session for the selected subject on this date.</p>
      </div>
    </section>

    <section v-if="noClassNotices.length > 0" class="schedule-card">
      <div class="schedule-header">
        <div>
          <h2>No Class Notices ({{ monthLabel }})</h2>
          <p>Cancelled sessions are excluded from attendance totals and consecutive absence streaks.</p>
        </div>

        <span class="class-count">
          {{ noClassNotices.length }} {{ noClassNotices.length === 1 ? 'Notice' : 'Notices' }}
        </span>
      </div>

      <div class="schedule-list">
        <div
          v-for="notice in noClassNotices"
          :key="notice.sessionId"
          class="schedule-item"
        >
          <div class="schedule-title">
            <h3>{{ notice.subjectCode }} · {{ formatSelectedDate(notice.date) }}</h3>
            <StatusBadge status="No Class" />
          </div>
          <p v-if="notice.reason" class="schedule-note">
            <strong>Reason:</strong> {{ notice.reason }}
          </p>
          <p class="schedule-note">{{ notice.message }}</p>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.student-calendar {
  display: flex;
  flex-direction: column;
  gap: 20px;
  color: var(--text);
}

.page-heading {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  flex-wrap: wrap;
  gap: 16px;
}

.page-heading h1 {
  font-size: 24px;
  font-weight: 700;
  margin: 0 0 5px;
}

.page-heading p,
.calendar-header p,
.schedule-header p {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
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

.summary-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}

.summary-card,
.calendar-card,
.schedule-card {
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
  font-weight: 700;
}

.summary-card span {
  color: var(--muted);
  font-size: 12px;
}

.scheduled-number {
  color: #29966b;
}

.absent-number {
  color: #b42318;
}

.no-class-number {
  color: #667085;
}

.calendar-card,
.schedule-card {
  padding: 20px;
}

.calendar-header,
.schedule-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 18px;
}

.calendar-header h2,
.schedule-header h2 {
  font-size: 17px;
  font-weight: 700;
  margin: 0 0 5px;
}

.calendar-controls {
  display: flex;
  gap: 8px;
}

.control-button {
  min-width: 42px;
  height: 36px;
  padding: 0 12px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 4px;
  color: var(--text);
  cursor: pointer;
}

.control-button:hover {
  background: var(--background);
}

.arrow-button {
  font-size: 22px;
  padding: 0;
}

.calendar-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  border-top: 1px solid var(--border);
  border-left: 1px solid var(--border);
}

.weekday {
  text-align: center;
  padding: 10px 4px;
  font-size: 12px;
  color: var(--muted);
  background: var(--background);
  border-right: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
}

.calendar-day {
  min-width: 0;
  min-height: 92px;
  padding: 10px 8px;
  text-align: left;
  background: var(--surface);
  color: var(--text);
  border: none;
  border-right: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
  cursor: pointer;
}

.calendar-day:hover {
  background: var(--background);
}

.calendar-day.selected {
  outline: 1px solid #3478f6;
  outline-offset: -1px;
  background: var(--background);
}

.calendar-day.today-cell .day-number {
  color: #3478f6;
}

.calendar-day.other-month {
  color: var(--muted);
  opacity: 0.55;
}

.day-number {
  display: block;
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 7px;
}

.day-events {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.event-label {
  display: block;
  padding: 3px 5px;
  border-radius: 2px;
  font-size: 10px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.event-label.present {
  background: #DCFCE7;
  color: #14532D;
}

.event-label.absent {
  background: #FEE2E2;
  color: #B42318;
}

.event-label.late {
  background: #FEF3C7;
  color: #A16207;
}

.event-label.excused {
  background: #DBEAFE;
  color: #1D4ED8;
}

.event-label.no-class {
  background: #F1F5F9;
  color: #475569;
}

.event-label.not-recorded {
  background: #FFFFFF;
  color: #64748B;
  border: 1px solid #CBD5E1;
}

.event-label.review-date {
  background: #E0E7FF;
  color: #3730A3;
}

.calendar-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 18px;
  margin-top: 16px;
  font-size: 12px;
  color: var(--muted);
}

.calendar-legend span {
  display: flex;
  align-items: center;
  gap: 6px;
}

.legend-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
}

.present-dot {
  background: #22A06B;
}

.absent-dot {
  background: #B42318;
}

.late-dot {
  background: #D69E36;
}

.excused-dot {
  background: #1D4ED8;
}

.no-class-dot {
  background: #98a2b3;
}

.not-recorded-dot {
  background: #CBD5E1;
}

.legend-note {
  margin: 12px 0 0;
  font-size: 12px;
  color: var(--muted);
}

.class-count {
  font-size: 12px;
  color: var(--muted);
}

.schedule-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.schedule-item {
  padding: 16px;
  border: 1px solid var(--border);
  border-radius: 4px;
}

.schedule-title {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.schedule-title h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}

.schedule-section {
  color: var(--muted);
  font-size: 12px;
  margin: 6px 0 0;
}

.schedule-details {
  display: flex;
  flex-wrap: wrap;
  gap: 18px;
  margin-top: 12px;
  font-size: 12px;
  color: var(--text);
}

.schedule-note {
  margin: 10px 0 0;
  font-size: 12px;
  color: var(--muted);
  line-height: 1.5;
}

.empty-schedule {
  padding: 30px 15px;
  text-align: center;
  border: 1px dashed var(--border);
  border-radius: 4px;
}

.empty-schedule h3 {
  font-size: 15px;
  margin: 0 0 6px;
}

.empty-schedule p {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}

@media (max-width: 900px) {
  .summary-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .calendar-day {
    min-height: 75px;
  }
}

@media (max-width: 600px) {
  .subject-picker {
    width: 100%;
    min-width: 0;
  }

  .calendar-card,
  .schedule-card {
    padding: 12px;
  }

  .calendar-header {
    align-items: flex-start;
    flex-direction: column;
  }

  .calendar-day {
    min-height: 65px;
    padding: 6px 4px;
  }

  .day-number {
    font-size: 11px;
  }

  .event-label {
    font-size: 8px;
    padding: 2px;
  }

  .calendar-legend {
    gap: 10px;
  }

  .schedule-details {
    flex-direction: column;
    gap: 6px;
  }
}
</style>
