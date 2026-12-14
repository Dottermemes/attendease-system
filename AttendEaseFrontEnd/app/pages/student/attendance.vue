<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import StatusBadge from '~/components/common/StatusBadge.vue'
import type {
  StudentAttendanceDisplayStatus,
  StudentAttendanceEntry,
  StudentAttendanceRecordsResponse,
  StudentEnrolledSubjectItem,
} from '~/types'

definePageMeta({
  layout: 'student',
})

const { get } = useApi()
const { defaultMonth } = useDefaultDates()
const { setStudentProfile } = useStudentProfile()

const selectedSubjectId = ref<string>('all')
const selectedStatus = ref<'All Statuses' | StudentAttendanceDisplayStatus>('All Statuses')
const selectedMonth = ref(defaultMonth)
const currentPage = ref(1)

const subjects = ref<StudentEnrolledSubjectItem[]>([])
const recordsData = ref<StudentAttendanceRecordsResponse | null>(null)
const loading = ref(true)
const errorMessage = ref('')

const statuses: Array<'All Statuses' | StudentAttendanceDisplayStatus> = [
  'All Statuses',
  'Present',
  'Absent',
  'Late',
  'Excused',
  'No Class',
]

const subjectScheduleMap = computed(() => {
  const map = new Map<number, string>()
  for (const subj of subjects.value) {
    map.set(subj.id, subj.schedule)
  }
  return map
})

async function loadSubjects() {
  try {
    const res = await get<StudentEnrolledSubjectItem[]>(
      '/student/attendance/subjects',
    )
    subjects.value = Array.isArray(res) ? res : []
  } catch (error: unknown) {
    errorMessage.value =
      error instanceof Error ? error.message : 'Unable to load enrolled subjects.'
  }
}

async function loadRecords() {
  loading.value = true
  errorMessage.value = ''

  try {
    const query: Record<string, string | number> = {
      month: selectedMonth.value,
      page: currentPage.value,
      limit: 50,
    }

    if (selectedSubjectId.value !== 'all') {
      query.subjectId = Number(selectedSubjectId.value)
    }

    const data = await get<StudentAttendanceRecordsResponse>(
      '/student/attendance/records',
      query,
    )

    recordsData.value = data
    setStudentProfile(data.student)
  } catch (error: unknown) {
    errorMessage.value =
      error instanceof Error
        ? error.message
        : 'Unable to load attendance records from the server.'
  } finally {
    loading.value = false
  }
}

const entries = computed<StudentAttendanceEntry[]>(() =>
  Array.isArray(recordsData.value?.entries) ? recordsData.value.entries : [],
)

const filteredRecords = computed(() => {
  if (selectedStatus.value === 'All Statuses') {
    return entries.value
  }
  return entries.value.filter(record => record.status === selectedStatus.value)
})

const summary = computed(() => recordsData.value?.summary)
const pagination = computed(() => recordsData.value?.pagination)

function formatDate(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

function goToPage(page: number) {
  if (page < 1) return
  if (pagination.value && page > pagination.value.totalPages) return
  currentPage.value = page
}

watch([selectedSubjectId, selectedMonth], () => {
  if (currentPage.value !== 1) {
    currentPage.value = 1
  } else {
    loadRecords()
  }
})

watch(currentPage, () => {
  loadRecords()
})

onMounted(async () => {
  await Promise.all([loadSubjects(), loadRecords()])
})
</script>

<template>
  <div class="attendance-page">
    <div class="page-heading">
      <div>
        <h1>My Attendance</h1>
        <p>View and monitor your attendance records across all subjects.</p>
      </div>
    </div>

    <div v-if="errorMessage" class="feedback-banner error-banner">
      <span>{{ errorMessage }}</span>
      <button type="button" class="retry-button" @click="loadRecords">
        Retry
      </button>
    </div>

    <section class="summary-grid">
      <div class="summary-card">
        <p>Recorded Sessions</p>
        <h2>{{ summary?.recordedSessions ?? 0 }}</h2>
        <span>{{ summary?.attendanceRatePercent ?? 0 }}% attendance rate</span>
      </div>

      <div class="summary-card">
        <p>Present</p>
        <h2 class="present-number">{{ summary?.present ?? 0 }}</h2>
        <span>Classes attended</span>
      </div>

      <div class="summary-card">
        <p>Absent</p>
        <h2 class="absent-number">{{ summary?.absent ?? 0 }}</h2>
        <span>Classes missed</span>
      </div>

      <div class="summary-card">
        <p>Late</p>
        <h2 class="late-number">{{ summary?.late ?? 0 }}</h2>
        <span>
          Excused: {{ summary?.excused ?? 0 }} · No Class: {{ summary?.noClassSessions ?? 0 }}
        </span>
      </div>
    </section>

    <section class="attendance-section">
      <div class="section-heading">
        <div>
          <h2>Attendance History</h2>
          <p v-if="recordsData?.guidance.formula">
            {{ recordsData.guidance.formula }}
          </p>
          <p v-else>Your recorded attendance for each class session.</p>
        </div>
      </div>

      <div class="filters">
        <div class="filter-group">
          <label for="subject-filter">Subject</label>
          <select id="subject-filter" v-model="selectedSubjectId">
            <option value="all">All Subjects</option>
            <option
              v-for="subject in subjects"
              :key="subject.id"
              :value="String(subject.id)"
            >
              {{ subject.code }} - {{ subject.name }}
            </option>
          </select>
        </div>

        <div class="filter-group">
          <label for="month-filter">Month</label>
          <input id="month-filter" v-model="selectedMonth" type="month" />
        </div>

        <div class="filter-group">
          <label for="status-filter">Status</label>
          <select id="status-filter" v-model="selectedStatus">
            <option v-for="status in statuses" :key="status" :value="status">
              {{ status }}
            </option>
          </select>
        </div>
      </div>

      <div class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Subject</th>
              <th>Date</th>
              <th>Schedule</th>
              <th>Status</th>
              <th>Notes</th>
            </tr>
          </thead>

          <tbody>
            <tr v-if="loading && entries.length === 0">
              <td colspan="5" class="empty-state">
                Loading attendance records...
              </td>
            </tr>

            <tr
              v-for="record in filteredRecords"
              :key="`${record.sessionId}-${record.attendanceId ?? 'nc'}`"
            >
              <td class="subject-name">
                <div>{{ record.subjectCode }} - {{ record.subjectName }}</div>
                <span v-if="record.isEarlyWarningTrigger" class="trigger-note">
                  {{ record.rangeLabel || 'Early Warning Trigger' }}
                </span>
              </td>
              <td>{{ formatDate(record.date) }}</td>
              <td>{{ subjectScheduleMap.get(record.subjectId) || '—' }}</td>
              <td>
                <StatusBadge :status="record.status" />
              </td>
              <td>{{ record.notes || '—' }}</td>
            </tr>

            <tr v-if="!loading && filteredRecords.length === 0">
              <td colspan="5" class="empty-state">
                No attendance records found for {{ selectedMonth }}.
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="table-footer">
        <div class="record-count">
          Showing {{ filteredRecords.length }} of {{ summary?.totalEntries ?? entries.length }} entries
        </div>

        <div v-if="pagination && pagination.totalPages > 1" class="pagination-controls">
          <button
            type="button"
            class="page-button"
            :disabled="!pagination.hasPrevious"
            @click="goToPage(currentPage - 1)"
          >
            Previous
          </button>
          <span class="page-indicator">
            Page {{ pagination.page }} of {{ pagination.totalPages }}
          </span>
          <button
            type="button"
            class="page-button"
            :disabled="!pagination.hasNext"
            @click="goToPage(currentPage + 1)"
          >
            Next
          </button>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.attendance-page {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

/* Page heading */
.page-heading h1 {
  margin: 0 0 6px;
  color: var(--text);
  font-size: 24px;
  font-weight: 700;
}

.page-heading p,
.section-heading p {
  margin: 0;
  color: var(--muted);
  font-size: 14px;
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

/* Summary cards */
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

.present-number {
  color: #22A06B !important;
}

.absent-number {
  color: #E05252 !important;
}

.late-number {
  color: #D69E36 !important;
}

/* Attendance history */
.attendance-section {
  padding: 24px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 4px;
}

.section-heading {
  margin-bottom: 20px;
}

.section-heading h2 {
  margin: 0 0 6px;
  color: var(--text);
  font-size: 18px;
}

/* Filters */
.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  margin-bottom: 20px;
}

.filter-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 240px;
}

.filter-group label {
  color: var(--text);
  font-size: 13px;
  font-weight: 600;
}

.filter-group select,
.filter-group input {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--surface);
  color: var(--text);
  font-family: inherit;
  font-size: 13px;
}

.filter-group select:focus,
.filter-group input:focus {
  outline: 2px solid #3478F6;
  border-color: #3478F6;
}

/* Attendance table */
.table-wrapper {
  width: 100%;
  overflow-x: auto;
}

table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
}

th {
  padding: 14px 12px;
  background: var(--background);
  color: var(--muted);
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}

td {
  padding: 16px 12px;
  border-bottom: 1px solid var(--border);
  color: var(--muted);
  font-size: 13px;
  white-space: nowrap;
}

.subject-name {
  color: var(--text);
  font-weight: 600;
}

.trigger-note {
  display: inline-block;
  margin-top: 4px;
  padding: 2px 6px;
  border-radius: 3px;
  background: #FEE2E2;
  color: #B42318;
  font-size: 11px;
  font-weight: 600;
}

.empty-state {
  padding: 32px;
  color: var(--muted);
  text-align: center;
}

.table-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 16px;
}

.record-count {
  color: var(--muted);
  font-size: 12px;
}

.pagination-controls {
  display: flex;
  align-items: center;
  gap: 10px;
}

.page-button {
  padding: 6px 12px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--surface);
  color: var(--text);
  font-size: 12px;
  font-weight: 600;
}

.page-button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.page-indicator {
  color: var(--muted);
  font-size: 12px;
}

/* Responsive layout */
@media (max-width: 900px) {
  .summary-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 600px) {
  .attendance-section {
    padding: 16px;
  }

  .filters {
    flex-direction: column;
  }

  .filter-group {
    width: 100%;
  }

  .summary-grid {
    gap: 10px;
  }

  .summary-card {
    padding: 14px;
  }
}
</style>
