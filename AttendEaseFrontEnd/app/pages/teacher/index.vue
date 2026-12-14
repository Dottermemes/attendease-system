<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import StatCard from '~/components/dashboard/StatCard.vue'
import StatusBadge from '~/components/common/StatusBadge.vue'
import type {
  AssignedSubjectItem,
  AssignedSubjectsResponse,
  CancelledClassesResponse,
  DashboardEarlyWarningsResponse,
  DashboardOverviewResponse,
  EarlyWarningItem,
  EarlyWarningRegisterResponse,
  TeachingLoadResponse,
} from '~/types'

definePageMeta({
  layout: 'teacher',
})

const { get } = useApi()
const { defaultDate } = useDefaultDates()
const { setTeacherInfo, setActiveWarningsCount } = useTeacherProfile()

const selectedDate = ref(defaultDate)
const overview = ref<DashboardOverviewResponse | null>(null)
const subjects = ref<AssignedSubjectItem[]>([])
const earlyWarnings = ref<EarlyWarningItem[]>([])
const cancelledData = ref<CancelledClassesResponse | null>(null)
const academicTerm = ref<{ semester: string | null; academicYear: string | null }>({
  semester: '1st Semester',
  academicYear: '2026-2027',
})
const loading = ref(true)
const errorMessage = ref('')

const selectedMonth = computed(() => selectedDate.value.slice(0, 7))

async function loadDashboard() {
  loading.value = true
  errorMessage.value = ''

  try {
    const [
      overviewRes,
      subjectsRes,
      dashboardWarningsRes,
      cancelledRes,
      teachingLoadRes,
      registerWarningsRes,
    ] = await Promise.all([
      get<DashboardOverviewResponse>('/teacher/dashboard/overview', {
        date: selectedDate.value,
      }),
      get<AssignedSubjectsResponse>('/teacher/dashboard/subjects'),
      get<DashboardEarlyWarningsResponse>('/teacher/dashboard/early-warnings'),
      get<CancelledClassesResponse>('/teacher/calendar/cancelled', {
        month: selectedMonth.value,
      }),
      get<TeachingLoadResponse>('/teacher/subjects'),
      get<EarlyWarningRegisterResponse>('/teacher/early-warnings'),
    ])

    overview.value = overviewRes
    subjects.value = Array.isArray(subjectsRes?.assignedSubjects)
      ? subjectsRes.assignedSubjects
      : []
    earlyWarnings.value = Array.isArray(dashboardWarningsRes?.earlyWarnings)
      ? dashboardWarningsRes.earlyWarnings
      : []
    cancelledData.value = cancelledRes
    academicTerm.value = teachingLoadRes.academicTerm

    setTeacherInfo(teachingLoadRes.teacher, {
      semester: teachingLoadRes.academicTerm.semester,
      academicYear: teachingLoadRes.academicTerm.academicYear,
      sections: teachingLoadRes.summary.sections,
    })
    setActiveWarningsCount(registerWarningsRes.summary.activeWarnings)
  } catch (error: unknown) {
    errorMessage.value =
      error instanceof Error
        ? error.message
        : 'Unable to load teacher dashboard data from the server.'
  } finally {
    loading.value = false
  }
}

const statistics = computed(() => {
  const data = overview.value
  if (!data) {
    return [
      { title: 'Total Students', value: 0, description: 'Students in your classes', icon: 'users' },
      { title: 'Total Subjects', value: 0, description: 'Assigned subjects', icon: 'graduation-cap' },
      { title: 'Recorded on Date', value: 0, description: 'Attendance entries recorded', icon: 'book' },
      { title: 'Present', value: 0, description: 'Students marked present', icon: 'check' },
      { title: 'Absent', value: 0, description: 'Students marked absent', icon: 'x' },
      { title: 'At Risk', value: 0, description: 'Students needing attention', icon: 'alert' },
    ]
  }

  return [
    {
      title: 'Total Students',
      value: data.classOverview.totalStudents,
      description: 'Distinct students in your classes',
      icon: 'users',
    },
    {
      title: 'Total Subjects',
      value: data.classOverview.totalSubjects,
      description: 'Assigned teaching load',
      icon: 'graduation-cap',
    },
    {
      title: 'Recorded on Date',
      value: data.attendanceSummary.totalRecords,
      description: `Late: ${data.attendanceSummary.late} · Excused: ${data.attendanceSummary.excused}`,
      icon: 'book',
    },
    {
      title: 'Present',
      value: data.attendanceSummary.present,
      description: `Marked present on ${formatDate(data.date)}`,
      icon: 'check',
    },
    {
      title: 'Absent',
      value: data.attendanceSummary.absent,
      description: `Marked absent on ${formatDate(data.date)}`,
      icon: 'x',
    },
    {
      title: 'At Risk',
      value: data.earlyWarnings.total,
      description: 'Students with consecutive absences',
      icon: 'alert',
    },
  ]
})

const cancelledClasses = computed(() =>
  Array.isArray(cancelledData.value?.cancelledClasses)
    ? cancelledData.value.cancelledClasses
    : [],
)

const termLabel = computed(() => {
  const sem = academicTerm.value.semester || '1st Semester'
  const ay = academicTerm.value.academicYear || '2026-2027'
  return `${sem} ${ay}`
})

function formatDate(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

watch(selectedDate, () => {
  loadDashboard()
})

onMounted(() => {
  loadDashboard()
})
</script>

<template>
  <div class="dashboard">
    <!-- Dashboard Welcome -->
    <section class="welcome-section">
      <div>
        <h1>Teacher Dashboard</h1>
        <p>
          Here's an overview of your assigned subjects, daily attendance summary, and student alerts.
        </p>
      </div>

      <div class="welcome-controls">
        <input
          v-model="selectedDate"
          type="date"
          class="date-input"
          aria-label="Select dashboard date"
        />

        <span class="semester-label">
          {{ termLabel }}
        </span>
      </div>
    </section>

    <div v-if="errorMessage" class="feedback-banner error-banner">
      <span>{{ errorMessage }}</span>
      <button type="button" class="retry-button" @click="loadDashboard">
        Retry
      </button>
    </div>

    <div v-else-if="loading && !overview" class="feedback-banner">
      Loading teacher dashboard overview...
    </div>

    <!-- Dashboard Statistics -->
    <section class="statistics-grid">
      <StatCard
        v-for="stat in statistics"
        :key="stat.title"
        :title="stat.title"
        :value="stat.value"
        :description="stat.description"
        :icon="stat.icon"
      />
    </section>

    <!-- Assigned Subjects Summary -->
    <section class="dashboard-section">
      <div class="section-heading">
        <div>
          <h2>Assigned Subjects</h2>
          <p>Quick overview of your active subjects and class sizes.</p>
        </div>

        <NuxtLink to="/teacher/subjects" class="section-link">
          Manage Subjects →
        </NuxtLink>
      </div>

      <div class="table-wrapper">
        <table class="dashboard-table">
          <thead>
            <tr>
              <th>Subject</th>
              <th>Section</th>
              <th>Schedule</th>
              <th>Room</th>
              <th>Students</th>
            </tr>
          </thead>

          <tbody>
            <tr v-for="subject in subjects" :key="subject.id">
              <td><strong>{{ subject.code }}</strong> - {{ subject.name }}</td>
              <td>{{ subject.section }}</td>
              <td>{{ subject.schedule }}</td>
              <td>{{ subject.room || 'TBA' }}</td>
              <td>{{ subject.studentCount }}</td>
            </tr>

            <tr v-if="!loading && subjects.length === 0">
              <td colspan="5" class="empty-state">
                No assigned subjects found.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Early Warning Summary -->
    <section class="dashboard-section">
      <div class="section-heading">
        <div>
          <h2>Early Warning Summary</h2>
          <p>Students who need attention due to consecutive absences.</p>
        </div>

        <div class="heading-right">
          <span class="warning-count">
            {{ earlyWarnings.length }} Students at Risk
          </span>
          <NuxtLink to="/teacher/early-warning" class="section-link">
            Open Register →
          </NuxtLink>
        </div>
      </div>

      <div class="table-wrapper">
        <table class="dashboard-table">
          <thead>
            <tr>
              <th>Student</th>
              <th>Subject</th>
              <th>Consecutive Absences</th>
              <th>Absence Dates</th>
              <th>Status</th>
            </tr>
          </thead>

          <tbody>
            <tr
              v-for="warning in earlyWarnings"
              :key="`${warning.studentId}-${warning.subjectId}`"
            >
              <td>
                <strong>{{ warning.studentName }}</strong>
                <span class="sub-text"> ({{ warning.studentNumber }})</span>
              </td>
              <td>{{ warning.subjectCode }} - {{ warning.subjectName }}</td>
              <td>{{ warning.consecutiveAbsences }} classes</td>
              <td>{{ warning.absenceDates.join(', ') }}</td>
              <td>
                <span
                  class="warning-badge"
                  :class="warning.consecutiveAbsences >= 3 ? 'high-risk' : 'at-risk'"
                >
                  {{ warning.consecutiveAbsences >= 3 ? 'High Risk' : 'At Risk' }}
                  · {{ warning.warningStatus }}
                </span>
              </td>
            </tr>

            <tr v-if="!loading && earlyWarnings.length === 0">
              <td colspan="5" class="empty-state">
                No students currently need attention.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Cancelled / No Class Sessions -->
    <section class="dashboard-section">
      <div class="section-heading">
        <div>
          <h2>Cancelled Classes ({{ selectedMonth }})</h2>
          <p>No Class sessions excluded from attendance totals and warning streaks.</p>
        </div>

        <NuxtLink to="/teacher/calendar" class="section-link">
          Open Calendar →
        </NuxtLink>
      </div>

      <div class="table-wrapper">
        <table class="dashboard-table">
          <thead>
            <tr>
              <th>Subject</th>
              <th>Reason</th>
              <th>Date</th>
              <th>Schedule Status</th>
            </tr>
          </thead>

          <tbody>
            <tr
              v-for="item in cancelledClasses"
              :key="item.sessionId"
            >
              <td>{{ item.subjectCode }} - {{ item.subjectName }}</td>
              <td>{{ item.reason || 'No reason provided' }}</td>
              <td>{{ formatDate(item.date) }}</td>
              <td>
                <StatusBadge status="No Class" />
              </td>
            </tr>

            <tr v-if="!loading && cancelledClasses.length === 0">
              <td colspan="4" class="empty-state">
                No cancelled classes recorded for {{ selectedMonth }}.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>

<style scoped>
/* Main Dashboard */
.dashboard {
  display: flex;
  flex-direction: column;
  gap: 24px;
  min-width: 0;
}

/* Welcome Section */
.welcome-section,
.section-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
}

.welcome-controls,
.heading-right {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.date-input {
  padding: 7px 10px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--surface);
  color: var(--text);
  font-family: inherit;
  font-size: 13px;
}

.welcome-section h1,
.section-heading h2 {
  margin: 0 0 6px;
  color: var(--text);
}

.welcome-section p,
.section-heading p {
  margin: 0;
  color: var(--muted);
  line-height: 1.5;
}

.section-link {
  color: var(--primary);
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
}

.section-link:hover {
  text-decoration: underline;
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
  color: var(--muted);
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

/* Semester Label */
.semester-label {
  padding: 8px 12px;
  background: var(--pale-blue);
  color: var(--primary);
  border-radius: 4px;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
}

/* Statistics Cards */
.statistics-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  min-width: 0;
}

/* Dashboard Sections */
.dashboard-section {
  min-width: 0;
  padding: 20px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 4px;
}

/* Tables */
.table-wrapper {
  width: 100%;
  overflow-x: auto;
  margin-top: 20px;
}

.dashboard-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
  white-space: nowrap;
}

.dashboard-table th,
.dashboard-table td {
  padding: 14px 12px;
  border-bottom: 1px solid var(--border);
  font-size: 14px;
}

.dashboard-table th {
  color: var(--muted);
  font-weight: 600;
}

.dashboard-table td {
  color: var(--text);
}

.sub-text {
  color: var(--muted);
  font-size: 12px;
}

.dashboard-table tbody tr:last-child td {
  border-bottom: none;
}

/* Early Warning */
.warning-count {
  padding: 7px 10px;
  background: #FEE2E2;
  color: #B42318;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}

.warning-badge {
  display: inline-block;
  padding: 5px 9px;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 600;
}

.at-risk {
  background: #FEF3C7;
  color: #A16207;
}

.high-risk {
  background: #FEE2E2;
  color: #B42318;
}

/* Empty State */
.empty-state {
  text-align: center;
  color: var(--muted) !important;
  padding: 24px !important;
}

/* Tablet */
@media (max-width: 1000px) {
  .statistics-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

/* Mobile */
@media (max-width: 600px) {
  .welcome-section,
  .section-heading {
    align-items: flex-start;
    flex-direction: column;
  }

  .statistics-grid {
    grid-template-columns: 1fr;
  }

  .dashboard-section {
    padding: 14px;
  }

  .warning-count {
    align-self: flex-start;
  }
}
</style>
