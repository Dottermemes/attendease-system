<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import StatCard from '~/components/dashboard/StatCard.vue'
import StatusBadge from '~/components/common/StatusBadge.vue'
import type {
  StudentAttendanceEntry,
  StudentAttendanceRecordsResponse,
  StudentDashboardOverviewResponse,
  StudentStandingLabel,
} from '~/types'

definePageMeta({
  layout: 'student',
})

const { get } = useApi()
const { defaultMonth } = useDefaultDates()
const { setStudentProfile } = useStudentProfile()

const selectedMonth = ref(defaultMonth)
const overview = ref<StudentDashboardOverviewResponse | null>(null)
const recentEntries = ref<StudentAttendanceEntry[]>([])
const loading = ref(true)
const errorMessage = ref('')

async function loadDashboard() {
  loading.value = true
  errorMessage.value = ''

  try {
    const [overviewData, attendanceData] = await Promise.all([
      get<StudentDashboardOverviewResponse>('/student/dashboard/overview', {
        month: selectedMonth.value,
      }),
      get<StudentAttendanceRecordsResponse>('/student/attendance/records', {
        month: selectedMonth.value,
        page: 1,
        limit: 8,
      }),
    ])

    overview.value = overviewData
    recentEntries.value = Array.isArray(attendanceData?.entries)
      ? attendanceData.entries
      : []
    setStudentProfile(overviewData.student, overviewData.academicTerm)
  } catch (error: unknown) {
    errorMessage.value =
      error instanceof Error
        ? error.message
        : 'Unable to load dashboard data from the server.'
  } finally {
    loading.value = false
  }
}

const statistics = computed(() => {
  const kpis = overview.value?.kpis
  if (!kpis) {
    return [
      { title: 'Attendance Rate', value: '—', description: 'Loading attendance...', icon: 'chart' },
      { title: 'Present', value: 0, description: 'Classes attended', icon: 'check' },
      { title: 'Absent', value: 0, description: 'Recorded absences', icon: 'x' },
      { title: 'Late', value: 0, description: 'Late attendance records', icon: 'clock' },
    ]
  }

  return [
    {
      title: 'Attendance Rate',
      value: `${kpis.overallAttendancePercent}%`,
      description: `${kpis.attendedSessions} of ${kpis.recordedSessions} recorded sessions`,
      icon: 'chart',
    },
    {
      title: 'Present',
      value: kpis.present,
      description: `${kpis.enrolledSubjectsCount} enrolled subjects`,
      icon: 'check',
    },
    {
      title: 'Absent',
      value: kpis.absent,
      description: kpis.excused > 0 ? `${kpis.excused} excused recorded` : 'Recorded absences',
      icon: 'x',
    },
    {
      title: 'Late',
      value: kpis.late,
      description:
        kpis.noClassSessions > 0
          ? `${kpis.noClassSessions} No Class excluded`
          : 'Late attendance records',
      icon: 'clock',
    },
  ]
})

const warningBanners = computed(() =>
  Array.isArray(overview.value?.warningBanners)
    ? overview.value.warningBanners
    : [],
)
const subjects = computed(() =>
  Array.isArray(overview.value?.subjects) ? overview.value.subjects : [],
)
const contacts = computed(() =>
  Array.isArray(overview.value?.guidance?.contacts)
    ? overview.value.guidance.contacts
    : [],
)
const termLabel = computed(() => {
  const sem = overview.value?.academicTerm?.semester || '1st Semester'
  const ay = overview.value?.academicTerm?.academicYear || '2026–2027'
  return `${sem} ${ay}`
})

function getStandingClass(standing: StudentStandingLabel) {
  switch (standing) {
    case 'Critical':
      return 'high-risk'
    case 'At risk':
      return 'at-risk'
    case 'Under monitoring':
      return 'monitoring'
    case 'Early sign':
      return 'reminder'
    default:
      return 'good'
  }
}

function formatDate(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

watch(selectedMonth, () => {
  loadDashboard()
})

onMounted(() => {
  loadDashboard()
})
</script>

<template>
  <div class="dashboard">
    <!-- Welcome Section -->
    <section class="welcome-section">
      <div>
        <h1>Student Dashboard</h1>
        <p v-if="overview">
          Welcome back, {{ overview.student.fullName }} ({{ overview.student.idNumber }})!
          Here's an overview of your attendance.
        </p>
        <p v-else>
          Welcome back! Here's an overview of your attendance.
        </p>
      </div>

      <div class="welcome-controls">
        <input
          v-model="selectedMonth"
          type="month"
          class="month-input"
          aria-label="Select month"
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
      Loading your attendance dashboard...
    </div>

    <!-- Attendance Statistics -->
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

    <!-- Early Warning Notifications -->
    <section class="dashboard-section">
      <div class="section-heading">
        <div>
          <h2>Early Warning Notifications</h2>
          <p>Important attendance reminders that need your attention.</p>
        </div>

        <NuxtLink to="/student/early-warning" class="section-link">
          View Details →
        </NuxtLink>
      </div>

      <div class="warnings-list">
        <div
          v-for="warning in warningBanners"
          :key="warning.warningId"
          class="warning-card"
        >
          <div class="warning-details">
            <h3>{{ warning.headline }}</h3>
            <p>{{ warning.message }}</p>
            <p class="warning-meta">
              {{ warning.riskAssessment.rangeLabel }} · Instructor: {{ warning.facultyName }}
              <template v-if="warning.monitoring.nextReviewDate">
                · Next Review: {{ formatDate(warning.monitoring.nextReviewDate) }}
              </template>
            </p>
          </div>

          <span
            class="warning-status"
            :class="getStandingClass(warning.standing)"
          >
            {{ warning.standing }}
          </span>
        </div>

        <p v-if="!loading && warningBanners.length === 0" class="empty-state">
          You have no active early warning notifications.
        </p>
      </div>
    </section>

    <!-- Subject Attendance Overview -->
    <section class="dashboard-section">
      <div class="section-heading">
        <div>
          <h2>Subject Attendance Overview</h2>
          <p>Your attendance standing across all enrolled subjects for {{ selectedMonth }}.</p>
        </div>

        <NuxtLink to="/student/subjects" class="section-link">
          All Subjects →
        </NuxtLink>
      </div>

      <div class="upcoming-classes-list">
        <div
          v-for="subject in subjects"
          :key="subject.subjectId"
          class="upcoming-class-card"
        >
          <div class="class-details">
            <h3>{{ subject.code }} - {{ subject.name }}</h3>
            <p>{{ subject.section }} · {{ subject.facultyName }}</p>
            <p>
              Attendance Rate: <strong>{{ subject.attendanceRatePercent }}%</strong>
              · Present: {{ subject.present }}
              · Absent: {{ subject.absent }}
              · Late: {{ subject.late }}
              <template v-if="subject.excused > 0">
                · Excused: {{ subject.excused }}
              </template>
              <template v-if="subject.noClassSessions > 0">
                · No Class: {{ subject.noClassSessions }}
              </template>
            </p>
          </div>

          <span
            class="warning-status"
            :class="getStandingClass(subject.standing)"
          >
            {{ subject.standing }}
          </span>
        </div>

        <p v-if="!loading && subjects.length === 0" class="empty-state">
          No enrolled subjects found.
        </p>
      </div>
    </section>

    <!-- Recent Attendance -->
    <section class="dashboard-section">
      <div class="section-heading">
        <div>
          <h2>Recent Attendance</h2>
          <p>Review your latest attendance records for {{ selectedMonth }}.</p>
        </div>

        <NuxtLink to="/student/attendance" class="section-link">
          View All →
        </NuxtLink>
      </div>

      <div class="activity-table-wrapper">
        <table class="activity-table">
          <thead>
            <tr>
              <th>Subject</th>
              <th>Status</th>
              <th>Date</th>
              <th>Notes</th>
            </tr>
          </thead>

          <tbody>
            <tr
              v-for="entry in recentEntries"
              :key="`${entry.sessionId}-${entry.attendanceId ?? 'nc'}`"
            >
              <td>{{ entry.subjectCode }} - {{ entry.subjectName }}</td>
              <td>
                <StatusBadge :status="entry.status" />
              </td>
              <td>{{ formatDate(entry.date) }}</td>
              <td class="muted-cell">{{ entry.notes || '—' }}</td>
            </tr>

            <tr v-if="!loading && recentEntries.length === 0">
              <td colspan="4" class="empty-state">
                No recent attendance records found for {{ selectedMonth }}.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Attendance Formula & Faculty Contacts -->
    <section v-if="overview?.guidance" class="dashboard-section">
      <div class="section-heading">
        <div>
          <h2>Attendance Guidance &amp; Contacts</h2>
          <p>{{ overview.guidance.formula }}</p>
        </div>
      </div>

      <p class="guidance-note">{{ overview.guidance.aboutNote }}</p>

      <div v-if="contacts.length > 0" class="actions-list">
        <div
          v-for="contact in contacts"
          :key="contact.facultyId"
          class="action-card"
        >
          <div class="action-details">
            <h3>{{ contact.fullName }}</h3>
            <p>{{ contact.subjects.join(', ') }}</p>
            <p v-if="contact.email" class="contact-email">
              <a :href="`mailto:${contact.email}`">{{ contact.email }}</a>
            </p>
          </div>

          <span
            class="class-status"
            :class="{ 'adviser-badge': contact.role === 'adviser' }"
          >
            {{ contact.role === 'adviser' ? 'Class Adviser' : 'Instructor' }}
          </span>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.dashboard {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.welcome-section,
.section-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
}

.welcome-controls {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.month-input {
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
}

.semester-label {
  padding: 8px 12px;
  background: var(--pale-blue);
  color: var(--primary);
  border-radius: 4px;
  font-size: 13px;
  font-weight: 600;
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

.statistics-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
}

.dashboard-section {
  padding: 20px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 4px;
}

.upcoming-classes-list,
.warnings-list,
.actions-list {
  display: flex;
  flex-direction: column;
  margin-top: 20px;
}

.upcoming-class-card,
.warning-card,
.action-card {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  padding: 16px 0;
  border-bottom: 1px solid var(--border);
}

.upcoming-class-card:first-child,
.warning-card:first-child,
.action-card:first-child {
  padding-top: 0;
}

.upcoming-class-card:last-child,
.warning-card:last-child,
.action-card:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.class-details h3,
.warning-details h3,
.action-details h3 {
  margin: 0 0 8px;
  color: var(--text);
  font-size: 14px;
  font-weight: 600;
}

.class-details p,
.warning-details p,
.action-details p {
  margin: 4px 0;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.5;
}

.warning-meta {
  font-size: 12px !important;
}

.guidance-note {
  margin: 14px 0 0;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.6;
}

.class-status,
.warning-status {
  flex-shrink: 0;
  padding: 6px 10px;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 600;
}

.class-status {
  background: var(--pale-blue);
  color: var(--primary);
}

.class-status.adviser-badge {
  background: #dcfce7;
  color: #14532d;
}

.contact-email a {
  color: var(--primary);
  text-decoration: none;
  font-size: 12px;
}

.contact-email a:hover {
  text-decoration: underline;
}

.warning-status.high-risk {
  background: #FEE2E2;
  color: #B42318;
}

.warning-status.at-risk,
.warning-status.reminder {
  background: #FEF3C7;
  color: #A16207;
}

.warning-status.monitoring {
  background: #DBEAFE;
  color: #1D4ED8;
}

.warning-status.good {
  background: #DCFCE7;
  color: #14532D;
}

.activity-table-wrapper {
  width: 100%;
  overflow-x: auto;
  margin-top: 20px;
}

.activity-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
  white-space: nowrap;
}

.activity-table th,
.activity-table td {
  padding: 14px 12px;
  border-bottom: 1px solid var(--border);
  font-size: 14px;
}

.activity-table th {
  color: var(--muted);
  font-weight: 600;
}

.activity-table td {
  color: var(--text);
}

.muted-cell {
  color: var(--muted) !important;
}

.activity-table tbody tr:last-child td {
  border-bottom: none;
}

.empty-state {
  padding: 20px;
  color: var(--muted);
  text-align: center;
  font-size: 13px;
}

@media (max-width: 1000px) {
  .statistics-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 600px) {
  .welcome-section {
    align-items: flex-start;
    flex-direction: column;
  }

  .statistics-grid {
    grid-template-columns: 1fr;
  }

  .dashboard-section {
    padding: 14px;
  }

  .upcoming-class-card,
  .warning-card,
  .action-card {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
