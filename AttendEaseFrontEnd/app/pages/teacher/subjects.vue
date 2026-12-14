<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import type {
  SubjectDetailsResponse,
  SubjectStudentItem,
  SubjectStudentsResponse,
  SubjectUpdateResponse,
  TeachingLoadItem,
  TeachingLoadResponse,
} from '~/types'

definePageMeta({
  layout: 'teacher',
})

const { get, patch } = useApi()
const { defaultMonth } = useDefaultDates()
const { setTeacherInfo } = useTeacherProfile()

const searchQuery = ref('')
const teachingLoad = ref<TeachingLoadResponse | null>(null)
const loading = ref(true)
const errorMessage = ref('')
const feedbackMessage = ref('')

// Enrolled students & details modal
const showStudentsModal = ref(false)
const activeSubject = ref<TeachingLoadItem | null>(null)
const subjectStudents = ref<SubjectStudentItem[]>([])
const subjectDetails = ref<SubjectDetailsResponse | null>(null)
const studentsLoading = ref(false)
const studentsError = ref('')

// Edit subject modal
const showEditModal = ref(false)
const editingSubject = ref<TeachingLoadItem | null>(null)
const editSection = ref('')
const editSchedule = ref('')
const editRoom = ref('')
const editSaving = ref(false)
const editError = ref('')

function parseSchedule(schedule: string): { days: string; time: string } {
  const cleaned = schedule.trim()
  if (!cleaned) {
    return { days: 'TBA', time: 'TBA' }
  }

  const delimiterParts = cleaned.split(/\s*[·•|,]\s*/).filter(Boolean)
  if (delimiterParts.length >= 2) {
    return {
      days: delimiterParts[0]!,
      time: delimiterParts.slice(1).join(' · '),
    }
  }

  const timeMatch = cleaned.match(/^(.*?)\s+(\d{1,2}:\d{2}.*)$/)
  if (timeMatch && timeMatch[1] && timeMatch[2]) {
    return {
      days: timeMatch[1].trim(),
      time: timeMatch[2].trim(),
    }
  }

  return { days: cleaned, time: 'TBA' }
}

interface DisplayTeachingLoadItem extends TeachingLoadItem {
  scheduleDays: string
  scheduleTime: string
}

const subjects = computed<DisplayTeachingLoadItem[]>(() => {
  const list = Array.isArray(teachingLoad.value?.subjects)
    ? teachingLoad.value.subjects
    : []
  return list.map(subject => {
    const parsed = parseSchedule(subject.schedule)
    return {
      ...subject,
      scheduleDays: parsed.days,
      scheduleTime: parsed.time,
    }
  })
})

const filteredSubjects = computed(() => {
  const query = searchQuery.value.toLowerCase().trim()

  if (!query) return subjects.value

  return subjects.value.filter(subject =>
    subject.code.toLowerCase().includes(query) ||
    subject.name.toLowerCase().includes(query) ||
    subject.section.toLowerCase().includes(query) ||
    subject.schedule.toLowerCase().includes(query) ||
    (subject.room ?? '').toLowerCase().includes(query),
  )
})

const termLabel = computed(() => {
  const sem = teachingLoad.value?.academicTerm.semester || '1st Semester'
  const ay = teachingLoad.value?.academicTerm.academicYear || '2026–2027'
  return `${sem}, ${ay}`
})

async function loadTeachingLoad() {
  loading.value = true
  errorMessage.value = ''

  try {
    const data = await get<TeachingLoadResponse>('/teacher/subjects')
    teachingLoad.value = data
    setTeacherInfo(data.teacher, {
      semester: data.academicTerm.semester,
      academicYear: data.academicTerm.academicYear,
      sections: data.summary.sections,
    })
  } catch (error: unknown) {
    errorMessage.value =
      error instanceof Error
        ? error.message
        : 'Unable to load assigned subjects from the server.'
  } finally {
    loading.value = false
  }
}

async function openStudentsModal(subject: TeachingLoadItem) {
  activeSubject.value = subject
  showStudentsModal.value = true
  studentsLoading.value = true
  studentsError.value = ''
  subjectStudents.value = []
  subjectDetails.value = null

  try {
    const [studentsRes, detailsRes] = await Promise.all([
      get<SubjectStudentsResponse>(`/teacher/subjects/${subject.id}/students`),
      get<SubjectDetailsResponse>(`/teacher/subjects/${subject.id}`, {
        month: defaultMonth,
      }),
    ])
    subjectStudents.value = Array.isArray(studentsRes?.students)
      ? studentsRes.students
      : []
    subjectDetails.value = detailsRes
  } catch (error: unknown) {
    studentsError.value =
      error instanceof Error
        ? error.message
        : 'Unable to load enrolled students for this subject.'
  } finally {
    studentsLoading.value = false
  }
}

function closeStudentsModal() {
  showStudentsModal.value = false
  activeSubject.value = null
}

function openEditModal(subject: TeachingLoadItem) {
  editingSubject.value = subject
  editSection.value = subject.section
  editSchedule.value = subject.schedule
  editRoom.value = subject.room ?? ''
  editError.value = ''
  showEditModal.value = true
}

function closeEditModal() {
  showEditModal.value = false
  editingSubject.value = null
  editError.value = ''
}

async function saveSubjectUpdate() {
  if (!editingSubject.value) return

  const trimmedSection = editSection.value.trim()
  const trimmedSchedule = editSchedule.value.trim()
  const trimmedRoom = editRoom.value.trim()

  if (!trimmedSection || !trimmedSchedule) {
    editError.value = 'Section and schedule are required.'
    return
  }

  editSaving.value = true
  editError.value = ''
  feedbackMessage.value = ''

  try {
    const res = await patch<SubjectUpdateResponse>(
      `/teacher/subjects/${editingSubject.value.id}`,
      {
        section: trimmedSection,
        schedule: trimmedSchedule,
        room: trimmedRoom.length > 0 ? trimmedRoom : null,
      },
    )

    feedbackMessage.value = res.message || 'Subject details updated successfully.'
    closeEditModal()
    await loadTeachingLoad()
  } catch (error: unknown) {
    editError.value =
      error instanceof Error
        ? error.message
        : 'Unable to update subject details.'
  } finally {
    editSaving.value = false
  }
}

onMounted(() => {
  loadTeachingLoad()
})
</script>

<template>
  <div class="subjects-page">
    <div class="page-heading">
      <div>
        <h1>My Subjects</h1>
        <p>View your assigned subjects, class schedules, enrolled students, and edit subject details.</p>
      </div>
    </div>

    <div v-if="errorMessage" class="feedback-banner error-banner">
      <span>{{ errorMessage }}</span>
      <button type="button" class="retry-button" @click="loadTeachingLoad">
        Retry
      </button>
    </div>

    <div v-if="feedbackMessage" class="feedback-banner success-banner">
      <span>{{ feedbackMessage }}</span>
    </div>

    <section class="summary-grid">
      <div class="summary-card">
        <p>Total Subjects</p>
        <h2>{{ teachingLoad?.summary.totalSubjects ?? 0 }}</h2>
        <span>Assigned subjects</span>
      </div>

      <div class="summary-card">
        <p>Total Students</p>
        <h2>{{ teachingLoad?.summary.totalStudents ?? 0 }}</h2>
        <span>Distinct enrolled students</span>
      </div>

      <div class="summary-card">
        <p>Sections Handled</p>
        <h2>{{ teachingLoad?.summary.sections.length ?? 0 }}</h2>
        <span>{{ teachingLoad?.summary.sections.join(', ') || 'Assigned class sections' }}</span>
      </div>
    </section>

    <section class="subjects-section">
      <div class="section-heading">
        <div>
          <h2>Assigned Subjects</h2>
          <p>Subject information for the {{ termLabel }}.</p>
        </div>
      </div>

      <div class="search-container">
        <input
          v-model="searchQuery"
          type="text"
          placeholder="Search by subject code, name, section, schedule, or room..."
        />
      </div>

      <div class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Subject</th>
              <th>Section</th>
              <th>Schedule</th>
              <th>Time</th>
              <th>Room</th>
              <th>Students</th>
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            <tr v-if="loading && subjects.length === 0">
              <td colspan="7" class="empty-state">
                Loading assigned subjects...
              </td>
            </tr>

            <tr v-for="subject in filteredSubjects" :key="subject.id">
              <td>
                <div class="subject-code">{{ subject.code }}</div>
                <div class="subject-name">{{ subject.name }}</div>
              </td>
              <td>{{ subject.section }}</td>
              <td>{{ subject.scheduleDays }}</td>
              <td>{{ subject.scheduleTime }}</td>
              <td>{{ subject.room || 'TBA' }}</td>
              <td>
                <span class="student-count">{{ subject.enrolledCount }}</span>
              </td>
              <td>
                <div class="row-actions">
                  <button
                    type="button"
                    class="action-btn secondary-btn"
                    @click="openStudentsModal(subject)"
                  >
                    Students
                  </button>
                  <button
                    type="button"
                    class="action-btn primary-btn"
                    @click="openEditModal(subject)"
                  >
                    Edit
                  </button>
                </div>
              </td>
            </tr>

            <tr v-if="!loading && filteredSubjects.length === 0">
              <td colspan="7" class="empty-state">
                No matching subjects found.
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="record-count">
        Showing {{ filteredSubjects.length }} of {{ subjects.length }} subjects
      </div>
    </section>

    <!-- Enrolled Students Modal -->
    <div v-if="showStudentsModal && activeSubject" class="modal-overlay" @click.self="closeStudentsModal">
      <section class="modal-card">
        <div class="modal-header">
          <div>
            <h2>{{ activeSubject.code }} - {{ activeSubject.name }}</h2>
            <p>{{ activeSubject.section }} · {{ activeSubject.schedule }} · {{ activeSubject.room || 'TBA' }}</p>
          </div>
          <button type="button" class="close-button" @click="closeStudentsModal">×</button>
        </div>

        <div v-if="subjectDetails" class="detail-note">
          <strong>Cancellations ({{ subjectDetails.cancellations.month }}):</strong>
          {{ subjectDetails.cancellations.message }}
          <span v-if="subjectDetails.latestSessionDate">
            · Latest held session: {{ subjectDetails.latestSessionDate }}
          </span>
        </div>

        <div v-if="studentsLoading" class="empty-state">
          Loading enrolled students...
        </div>

        <div v-else-if="studentsError" class="feedback-banner error-banner">
          <span>{{ studentsError }}</span>
        </div>

        <div v-else class="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Student ID</th>
                <th>Student Name</th>
                <th>Section</th>
                <th>Term</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="student in subjectStudents" :key="student.enrollmentId">
                <td>{{ student.studentNumber }}</td>
                <td class="subject-name">{{ student.studentName }}</td>
                <td>{{ student.section }}</td>
                <td>{{ student.semester }} {{ student.academicYear }}</td>
              </tr>

              <tr v-if="subjectStudents.length === 0">
                <td colspan="4" class="empty-state">
                  No enrolled students found for this subject.
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="modal-footer">
          <button type="button" class="action-btn secondary-btn" @click="closeStudentsModal">
            Close
          </button>
        </div>
      </section>
    </div>

    <!-- Edit Subject Modal -->
    <div v-if="showEditModal && editingSubject" class="modal-overlay" @click.self="closeEditModal">
      <section class="modal-card">
        <div class="modal-header">
          <div>
            <h2>Edit Subject Details</h2>
            <p>{{ editingSubject.code }} - {{ editingSubject.name }}</p>
          </div>
          <button type="button" class="close-button" @click="closeEditModal">×</button>
        </div>

        <form class="edit-form" @submit.prevent="saveSubjectUpdate">
          <div class="form-group">
            <label for="edit-section">Section</label>
            <input
              id="edit-section"
              v-model="editSection"
              type="text"
              maxlength="50"
              required
            />
          </div>

          <div class="form-group">
            <label for="edit-schedule">Schedule</label>
            <input
              id="edit-schedule"
              v-model="editSchedule"
              type="text"
              maxlength="100"
              placeholder="e.g. Mon / Wed · 8:00–9:30 AM"
              required
            />
          </div>

          <div class="form-group">
            <label for="edit-room">Room (optional)</label>
            <input
              id="edit-room"
              v-model="editRoom"
              type="text"
              maxlength="50"
              placeholder="e.g. CL 201"
            />
          </div>

          <p v-if="editError" class="form-error">{{ editError }}</p>

          <div class="modal-footer">
            <button type="button" class="action-btn secondary-btn" @click="closeEditModal">
              Cancel
            </button>
            <button type="submit" class="action-btn primary-btn" :disabled="editSaving">
              {{ editSaving ? 'Saving...' : 'Save Changes' }}
            </button>
          </div>
        </form>
      </section>
    </div>
  </div>
</template>

<style scoped>
.subjects-page {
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

/* Summary cards */
.summary-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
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

/* Assigned subjects section */
.subjects-section {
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

/* Search bar */
.search-container {
  margin-bottom: 20px;
}

.search-container input {
  width: 100%;
  max-width: 420px;
  padding: 11px 12px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 4px;
  color: var(--text);
  font-family: inherit;
  font-size: 13px;
}

.search-container input::placeholder {
  color: var(--muted);
}

.search-container input:focus {
  outline: 2px solid #3478F6;
  border-color: #3478F6;
}

/* Subjects table */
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

.subject-code {
  margin-bottom: 4px;
  color: #3478F6;
  font-size: 12px;
  font-weight: 700;
}

.subject-name {
  color: var(--text);
  font-weight: 600;
}

.student-count {
  display: inline-block;
  min-width: 28px;
  padding: 5px 8px;
  background: var(--background);
  border: 1px solid var(--border);
  border-radius: 4px;
  color: #3478F6;
  font-weight: 600;
  text-align: center;
}

.row-actions {
  display: flex;
  gap: 8px;
}

.action-btn {
  padding: 7px 12px;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.primary-btn {
  background: #3478F6;
  color: #FFFFFF;
  border: 1px solid #3478F6;
}

.primary-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.secondary-btn {
  background: var(--surface);
  color: var(--text);
  border: 1px solid var(--border);
}

.secondary-btn:hover {
  background: var(--background);
}

.empty-state {
  padding: 32px;
  color: var(--muted);
  text-align: center;
}

.record-count {
  margin-top: 16px;
  color: var(--muted);
  font-size: 12px;
}

/* Modals */
.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(15, 23, 42, 0.55);
}

.modal-card {
  width: 100%;
  max-width: 600px;
  max-height: 90vh;
  overflow-y: auto;
  padding: 22px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 4px;
  color: var(--text);
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 18px;
}

.modal-header h2 {
  margin: 0 0 4px;
  font-size: 18px;
}

.modal-header p {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}

.close-button {
  border: none;
  background: transparent;
  color: var(--muted);
  font-size: 24px;
  cursor: pointer;
}

.detail-note {
  margin-bottom: 16px;
  padding: 10px 12px;
  background: var(--background);
  border: 1px solid var(--border);
  border-radius: 4px;
  font-size: 12px;
  color: var(--muted);
}

.detail-note strong {
  color: var(--text);
}

.edit-form {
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
  font-size: 12px;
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

.form-error {
  margin: 0;
  color: #B42318;
  font-size: 12px;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 18px;
}

/* Responsive layout */
@media (max-width: 900px) {
  .summary-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 600px) {
  .subjects-section {
    padding: 16px;
  }

  .summary-grid {
    grid-template-columns: 1fr;
  }
}
</style>
