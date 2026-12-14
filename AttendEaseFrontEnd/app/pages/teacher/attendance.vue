<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import StatusBadge from '~/components/common/StatusBadge.vue'
import type {
  AssignedSubjectItem,
  AssignedSubjectsResponse,
  AttendanceRegisterResponse,
  AttendanceSubmissionResponse,
  BulkAttendanceUpdateResponse,
  ClassStatusResponse,
  EarlyWarningRegisterResponse,
  SubjectStudentsResponse,
} from '~/types'

definePageMeta({
  layout: 'teacher',
})

type AttendanceStatus =
  | 'Present'
  | 'Absent'
  | 'Late'
  | 'Excused'
  | 'Not Recorded'

interface StudentAttendanceRow {
  studentId: number
  studentNumber: string
  studentName: string
  attendanceId: number | null
  status: AttendanceStatus
  originalStatus: AttendanceStatus
  remarks: string
  originalRemarks: string
}

const { get, post, patch } = useApi()
const { defaultDate } = useDefaultDates()
const { setActiveWarningsCount } = useTeacherProfile()

const subjects = ref<AssignedSubjectItem[]>([])
const selectedSubjectId = ref<number | null>(null)
const selectedDate = ref(defaultDate)

const students = ref<StudentAttendanceRow[]>([])
const classStatus = ref<ClassStatusResponse | null>(null)
const registerInfo = ref<AttendanceRegisterResponse | null>(null)

const loading = ref(true)
const saving = ref(false)
const saveMessage = ref('')
const errorMessage = ref('')

const selectedSubject = computed(() =>
  Array.isArray(subjects.value)
    ? subjects.value.find(s => s.id === selectedSubjectId.value) ?? null
    : null,
)

const isEditingBlocked = computed(() => {
  if (!classStatus.value) return false
  return !classStatus.value.canRecord || classStatus.value.isLocked
})

const presentCount = computed(() =>
  students.value.filter(student => student.status === 'Present').length,
)

const absentCount = computed(() =>
  students.value.filter(student => student.status === 'Absent').length,
)

const lateCount = computed(() =>
  students.value.filter(student => student.status === 'Late').length,
)

const excusedCount = computed(() =>
  students.value.filter(student => student.status === 'Excused').length,
)

const notRecordedCount = computed(() =>
  students.value.filter(student => student.status === 'Not Recorded').length,
)

function normalizeStatus(status: string | undefined): AttendanceStatus {
  const normalized = (status ?? '').trim().toLowerCase()
  if (normalized === 'present') return 'Present'
  if (normalized === 'absent') return 'Absent'
  if (normalized === 'late') return 'Late'
  if (normalized === 'excused') return 'Excused'
  return 'Not Recorded'
}

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object') {
    const errObj = error as {
      data?: { message?: string | string[] }
      message?: string
    }
    const apiMsg = errObj.data?.message
    if (Array.isArray(apiMsg) && apiMsg.length > 0) {
      return apiMsg.join(' ')
    }
    if (typeof apiMsg === 'string' && apiMsg.trim().length > 0) {
      return apiMsg
    }
    if (typeof errObj.message === 'string' && errObj.message.trim().length > 0) {
      return errObj.message
    }
  }
  return fallback
}

async function loadAttendanceForDate() {
  if (selectedSubjectId.value === null || !selectedDate.value) return

  loading.value = true
  errorMessage.value = ''
  saveMessage.value = ''

  try {
    const subjectId = selectedSubjectId.value
    const date = selectedDate.value

    const [studentsRes, recordsRes, statusRes] = await Promise.all([
      get<SubjectStudentsResponse>('/teacher/dashboard/students', { subjectId }),
      get<AttendanceRegisterResponse>('/teacher/attendance/records', {
        subjectId,
        classDate: date,
        page: 1,
        limit: 100,
      }),
      get<ClassStatusResponse>('/teacher/dashboard/class-status', {
        subjectId,
        date,
      }),
    ])

    registerInfo.value = recordsRes
    classStatus.value = statusRes

    const enrolledStudents = Array.isArray(studentsRes?.students)
      ? studentsRes.students
      : []
    const existingRecords = Array.isArray(recordsRes?.records)
      ? recordsRes.records
      : []

    const recordByStudentId = new Map(
      existingRecords.map(rec => [rec.studentId, rec]),
    )

    students.value = enrolledStudents.map(student => {
      const existing = recordByStudentId.get(student.studentId)
      const status = existing ? normalizeStatus(existing.status) : 'Not Recorded'
      const remarks = existing?.remarks ?? ''

      return {
        studentId: student.studentId,
        studentNumber: student.studentNumber,
        studentName: student.studentName,
        attendanceId: existing?.attendanceId ?? null,
        status,
        originalStatus: status,
        remarks,
        originalRemarks: remarks,
      }
    })
  } catch (error: unknown) {
    errorMessage.value = extractErrorMessage(
      error,
      'Unable to load attendance records from the server.',
    )
  } finally {
    loading.value = false
  }
}

async function initializeAttendance() {
  loading.value = true
  errorMessage.value = ''

  try {
    const subjectsRes = await get<AssignedSubjectsResponse>(
      '/teacher/attendance/subjects',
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

function markAllPresent() {
  if (isEditingBlocked.value) return
  students.value.forEach(student => {
    student.status = 'Present'
  })
  saveMessage.value = ''
  errorMessage.value = ''
}

async function saveAttendance() {
  if (selectedSubjectId.value === null || !selectedDate.value) return
  if (isEditingBlocked.value) {
    errorMessage.value =
      classStatus.value?.message || 'Attendance cannot be recorded for this date.'
    return
  }

  const newMarks = students.value.filter(
    row => row.attendanceId === null && row.status !== 'Not Recorded',
  )

  const editedMarks = students.value.filter(
    row =>
      row.attendanceId !== null &&
      row.status !== 'Not Recorded' &&
      (row.status !== row.originalStatus ||
        row.remarks.trim() !== row.originalRemarks.trim()),
  )

  if (newMarks.length === 0 && editedMarks.length === 0) {
    saveMessage.value = 'No new or modified attendance marks to save.'
    return
  }

  saving.value = true
  errorMessage.value = ''
  saveMessage.value = ''

  let warningTriggered = false
  let createdCount = 0
  let updatedCount = 0

  try {
    for (const row of newMarks) {
      const payload: Record<string, unknown> = {
        subjectId: selectedSubjectId.value,
        studentId: row.studentId,
        date: selectedDate.value,
        status: row.status.toLowerCase(),
      }
      if (row.remarks.trim()) {
        payload.remarks = row.remarks.trim()
      }

      const res = await post<AttendanceSubmissionResponse>(
        '/teacher/dashboard/attendance',
        payload,
      )
      createdCount++
      if (res.data.earlyWarningTriggered) {
        warningTriggered = true
      }
    }

    if (editedMarks.length > 0) {
      const bulkRes = await patch<BulkAttendanceUpdateResponse>(
        '/teacher/attendance/records/bulk-update',
        {
          subjectId: selectedSubjectId.value,
          classDate: selectedDate.value,
          records: editedMarks.map(row => ({
            attendanceId: row.attendanceId!,
            status: row.status.toLowerCase(),
            ...(row.remarks.trim() ? { remarks: row.remarks.trim() } : {}),
          })),
        },
      )
      updatedCount = bulkRes.data.updatedCount
      if (bulkRes.data.records.some(r => r.earlyWarningTriggered)) {
        warningTriggered = true
      }
    }

    await loadAttendanceForDate()

    const parts: string[] = []
    if (createdCount > 0) parts.push(`${createdCount} recorded`)
    if (updatedCount > 0) parts.push(`${updatedCount} updated`)
    saveMessage.value = `Attendance saved (${parts.join(', ')}).${warningTriggered ? ' Early warning status updated.' : ''}`

    try {
      const warningsRes = await get<EarlyWarningRegisterResponse>(
        '/teacher/early-warnings',
      )
      setActiveWarningsCount(warningsRes.summary.activeWarnings)
    } catch {
      // Non-blocking badge sync
    }
  } catch (error: unknown) {
    errorMessage.value = extractErrorMessage(
      error,
      'Unable to save attendance. Please try again.',
    )
  } finally {
    saving.value = false
  }
}

watch([selectedSubjectId, selectedDate], () => {
  if (selectedSubjectId.value !== null) {
    loadAttendanceForDate()
  }
})

onMounted(() => {
  initializeAttendance()
})
</script>

<template>
  <div class="attendance-page">
    <section class="page-heading">
      <div>
        <h1>Attendance Management</h1>
        <p>Record and update student attendance for your assigned subjects.</p>
      </div>
    </section>

    <!-- Attendance Filters -->
    <section class="filters-section">
      <div class="filter-group">
        <label for="subject">Select Subject</label>
        <select id="subject" v-model="selectedSubjectId">
          <option
            v-for="subject in subjects"
            :key="subject.id"
            :value="subject.id"
          >
            {{ subject.code }} - {{ subject.name }} ({{ subject.section }})
          </option>
        </select>
      </div>

      <div class="filter-group">
        <label for="attendance-date">Attendance Date</label>
        <input
          id="attendance-date"
          v-model="selectedDate"
          type="date"
        />
      </div>
    </section>

    <div
      v-if="classStatus && isEditingBlocked"
      class="feedback-banner notice-banner"
    >
      <span>
        <strong>{{ classStatus.sessionStatus === 'no_class' ? 'No Class:' : 'Notice:' }}</strong>
        {{ classStatus.message }}
      </span>
    </div>

    <div v-if="errorMessage" class="feedback-banner error-banner">
      <span>{{ errorMessage }}</span>
      <button type="button" class="retry-button" @click="loadAttendanceForDate">
        Reload
      </button>
    </div>

    <!-- Attendance Summary -->
    <section class="summary-grid">
      <div class="summary-card">
        <span>Present</span>
        <strong>{{ presentCount }}</strong>
        <p>Students present</p>
      </div>

      <div class="summary-card">
        <span>Absent</span>
        <strong>{{ absentCount }}</strong>
        <p>Students absent</p>
      </div>

      <div class="summary-card">
        <span>Late</span>
        <strong>{{ lateCount }}</strong>
        <p>Excused: {{ excusedCount }}</p>
      </div>

      <div class="summary-card">
        <span>Not Recorded</span>
        <strong>{{ notRecordedCount }}</strong>
        <p>Pending attendance</p>
      </div>
    </section>

    <!-- Student Attendance Table -->
    <section class="attendance-section">
      <div class="section-heading">
        <div>
          <h2>Student Attendance</h2>
          <p v-if="selectedSubject">
            {{ selectedSubject.code }} - {{ selectedSubject.name }} · {{ selectedSubject.schedule }}
            <template v-if="registerInfo?.message"> · {{ registerInfo.message }}</template>
          </p>
        </div>

        <button
          type="button"
          class="mark-all-button"
          :disabled="isEditingBlocked || loading || students.length === 0"
          @click="markAllPresent"
        >
          Mark All Present
        </button>
      </div>

      <div class="table-wrapper">
        <table class="attendance-table">
          <thead>
            <tr>
              <th>Student ID</th>
              <th>Student Name</th>
              <th>Attendance Status</th>
              <th>Remarks</th>
            </tr>
          </thead>

          <tbody>
            <tr v-if="loading && students.length === 0">
              <td colspan="4" class="empty-state">
                Loading students and attendance records...
              </td>
            </tr>

            <tr
              v-for="student in students"
              :key="student.studentId"
            >
              <td>{{ student.studentNumber }}</td>
              <td class="student-name">{{ student.studentName }}</td>
              <td>
                <div class="status-control">
                  <select
                    v-model="student.status"
                    :disabled="isEditingBlocked || saving"
                    :aria-label="`Attendance status for ${student.studentName}`"
                  >
                    <option value="Not Recorded" :disabled="student.attendanceId !== null">
                      Not Recorded
                    </option>
                    <option value="Present">Present</option>
                    <option value="Absent">Absent</option>
                    <option value="Late">Late</option>
                    <option value="Excused">Excused</option>
                  </select>

                  <StatusBadge :status="student.status" />
                </div>
              </td>
              <td>
                <input
                  v-model="student.remarks"
                  type="text"
                  class="remarks-input"
                  maxlength="255"
                  placeholder="Optional remarks..."
                  :disabled="isEditingBlocked || saving || student.status === 'Not Recorded'"
                />
              </td>
            </tr>

            <tr v-if="!loading && students.length === 0">
              <td colspan="4" class="empty-state">
                No enrolled students found for this subject.
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="attendance-footer">
        <p v-if="saveMessage" class="save-message">
          {{ saveMessage }}
        </p>
        <span v-else class="helper-hint">
          Unmarked ("Not Recorded") rows are skipped when saving.
        </span>

        <button
          type="button"
          class="save-button"
          :disabled="isEditingBlocked || saving || loading || students.length === 0"
          @click="saveAttendance"
        >
          {{ saving ? 'Saving...' : 'Save Attendance' }}
        </button>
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

.page-heading h1,
.section-heading h2 {
  margin: 0 0 6px;
  color: var(--text);
}

.page-heading p,
.section-heading p {
  margin: 0;
  color: var(--muted);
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

.notice-banner {
  background: #FEF3C7;
  border-color: #FDE68A;
  color: #92400E;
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

.filters-section {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  padding: 20px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 4px;
}

.filter-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.filter-group label {
  color: var(--text);
  font-size: 13px;
  font-weight: 600;
}

.filter-group select,
.filter-group input,
.status-control select,
.remarks-input {
  min-height: 40px;
  padding: 9px 12px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--surface);
  color: var(--text);
  font-family: inherit;
  font-size: 13px;
}

.remarks-input {
  min-width: 180px;
  width: 100%;
}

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

.summary-card span {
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

.attendance-section {
  padding: 20px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 4px;
}

.section-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.mark-all-button,
.save-button {
  padding: 10px 14px;
  border: 1px solid transparent;
  border-radius: 4px;
  background: #3478F6;
  color: #FFFFFF;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.mark-all-button:disabled,
.save-button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.table-wrapper {
  width: 100%;
  overflow-x: auto;
  margin-top: 20px;
}

.attendance-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
  white-space: nowrap;
}

.attendance-table th,
.attendance-table td {
  padding: 14px 12px;
  border-bottom: 1px solid var(--border);
  font-size: 13px;
}

.attendance-table th {
  color: var(--muted);
  font-weight: 600;
}

.attendance-table td {
  color: var(--text);
}

.student-name {
  font-weight: 600;
}

.status-control {
  display: flex;
  align-items: center;
  gap: 12px;
}

.status-control select {
  min-width: 140px;
}

.attendance-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-top: 20px;
}

.save-message {
  margin: 0;
  color: #1E59CB;
  font-size: 13px;
  font-weight: 500;
}

.helper-hint {
  color: var(--muted);
  font-size: 12px;
}

.empty-state {
  padding: 24px;
  color: var(--muted) !important;
  text-align: center;
}

@media (max-width: 1000px) {
  .summary-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 600px) {
  .filters-section,
  .summary-grid {
    grid-template-columns: 1fr;
  }

  .attendance-section {
    padding: 14px;
  }

  .section-heading,
  .attendance-footer {
    align-items: flex-start;
    flex-direction: column;
  }

  .mark-all-button,
  .save-button {
    width: 100%;
  }
}
</style>
