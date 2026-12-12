<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import type { StudentEnrolledSubjectItem } from '~/types'

definePageMeta({
  layout: 'student',
})

const { get } = useApi()
const { profile } = useStudentProfile()

const searchQuery = ref('')
const subjects = ref<StudentEnrolledSubjectItem[]>([])
const loading = ref(true)
const errorMessage = ref('')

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

interface DisplaySubject extends StudentEnrolledSubjectItem {
  scheduleDays: string
  scheduleTime: string
}

const displaySubjects = computed<DisplaySubject[]>(() =>
  subjects.value.map(subject => {
    const parsed = parseSchedule(subject.schedule)
    return {
      ...subject,
      scheduleDays: parsed.days,
      scheduleTime: parsed.time,
    }
  }),
)

const filteredSubjects = computed(() => {
  const query = searchQuery.value.toLowerCase().trim()

  if (!query) return displaySubjects.value

  return displaySubjects.value.filter(subject =>
    subject.code.toLowerCase().includes(query) ||
    subject.name.toLowerCase().includes(query) ||
    subject.facultyName.toLowerCase().includes(query) ||
    subject.section.toLowerCase().includes(query) ||
    subject.schedule.toLowerCase().includes(query) ||
    (subject.room ?? '').toLowerCase().includes(query),
  )
})

const primarySection = computed(
  () => subjects.value[0]?.section ?? profile.value?.section ?? '—',
)

async function loadSubjects() {
  loading.value = true
  errorMessage.value = ''

  try {
    const res = await get<StudentEnrolledSubjectItem[]>(
      '/student/attendance/subjects',
    )
    subjects.value = Array.isArray(res) ? res : []
  } catch (error: unknown) {
    errorMessage.value =
      error instanceof Error
        ? error.message
        : 'Unable to load enrolled subjects from the server.'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  loadSubjects()
})
</script>

<template>
  <div class="subjects-page">
    <div class="page-heading">
      <div>
        <h1>My Subjects</h1>
        <p>View your enrolled subjects, instructors, and class schedules.</p>
      </div>
    </div>

    <div v-if="errorMessage" class="feedback-banner error-banner">
      <span>{{ errorMessage }}</span>
      <button type="button" class="retry-button" @click="loadSubjects">
        Retry
      </button>
    </div>

    <section class="summary-grid">
      <div class="summary-card">
        <p>Enrolled Subjects</p>
        <h2>{{ subjects.length }}</h2>
        <span>Subjects this semester</span>
      </div>

      <div class="summary-card">
        <p>Class Section</p>
        <h2>{{ primarySection }}</h2>
        <span>Your assigned section</span>
      </div>

      <div class="summary-card">
        <p>Semester</p>
        <h2>1st</h2>
        <span>Academic Year 2026–2027</span>
      </div>
    </section>

    <section class="subjects-section">
      <div class="section-heading">
        <div>
          <h2>Enrolled Subjects</h2>
          <p>Your subject information for the 1st Semester, 2026–2027.</p>
        </div>
      </div>

      <div class="search-container">
        <input
          v-model="searchQuery"
          type="text"
          placeholder="Search by subject, code, instructor, or section..."
        />
      </div>

      <div class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Subject</th>
              <th>Instructor</th>
              <th>Section</th>
              <th>Schedule</th>
              <th>Time</th>
              <th>Room</th>
            </tr>
          </thead>

          <tbody>
            <tr v-if="loading && subjects.length === 0">
              <td colspan="6" class="empty-state">
                Loading enrolled subjects...
              </td>
            </tr>

            <tr v-for="subject in filteredSubjects" :key="subject.id">
              <td>
                <div class="subject-code">{{ subject.code }}</div>
                <div class="subject-name">{{ subject.name }}</div>
              </td>
              <td>{{ subject.facultyName }}</td>
              <td>{{ subject.section }}</td>
              <td>{{ subject.scheduleDays }}</td>
              <td>{{ subject.scheduleTime }}</td>
              <td>{{ subject.room || 'TBA' }}</td>
            </tr>

            <tr v-if="!loading && filteredSubjects.length === 0">
              <td colspan="6" class="empty-state">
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

/* Enrolled subjects section */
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
