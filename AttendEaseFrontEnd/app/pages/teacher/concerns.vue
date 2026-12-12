<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'

definePageMeta({
  layout: 'teacher'
})

type ConcernStatus = 'Pending' | 'Under Review' | 'Resolved'
type Priority = 'Low' | 'Medium' | 'High'

interface Concern {
  id: number
  studentName: string
  studentId: string
  subjectCode: string
  subjectName: string
  title: string
  description: string
  dateSubmitted: string
  priority: Priority
  status: ConcernStatus
  response: string
}

const storageKey = 'attendease-teacher-concerns'

const concerns = ref<Concern[]>([
  {
    id: 1,
    studentName: 'Maria Santos',
    studentId: '2024-001',
    subjectCode: 'ITE 14',
    subjectName: 'Data Structures',
    title: 'Attendance Record Concern',
    description: 'I was present during our class on December 3, but my attendance record shows that I was absent. May I request a review of my attendance?',
    dateSubmitted: '2026-12-05',
    priority: 'Medium',
    status: 'Pending',
    response: ''
  },
  {
    id: 2,
    studentName: 'Joshua Reyes',
    studentId: '2024-002',
    subjectCode: 'ITE 18',
    subjectName: 'Application Development',
    title: 'Missed Attendance Due to Technical Issue',
    description: 'I experienced a problem with the attendance system during our class. I was unable to record my attendance even though I attended.',
    dateSubmitted: '2026-12-04',
    priority: 'High',
    status: 'Under Review',
    response: 'Your concern is currently being checked. I will verify the class attendance record.'
  },
  {
    id: 3,
    studentName: 'Alex Rivera',
    studentId: '2024-003',
    subjectCode: 'ITE 12',
    subjectName: 'Networking',
    title: 'Request for Attendance Clarification',
    description: 'I would like to clarify the attendance policy for our recent laboratory session.',
    dateSubmitted: '2026-12-03',
    priority: 'Low',
    status: 'Resolved',
    response: 'The attendance policy was discussed during class. Please refer to the course guidelines.'
  },
  {
    id: 4,
    studentName: 'Sofia Garcia',
    studentId: '2024-004',
    subjectCode: 'ITE 15',
    subjectName: 'Information Management',
    title: 'Request Regarding Absence',
    description: 'I was unable to attend the previous class due to an emergency. I would like to ask about the requirements for my missed activity.',
    dateSubmitted: '2026-12-06',
    priority: 'High',
    status: 'Pending',
    response: ''
  },
  {
    id: 5,
    studentName: 'Daniel Cruz',
    studentId: '2024-005',
    subjectCode: 'ITE 14',
    subjectName: 'Data Structures',
    title: 'Attendance History Inquiry',
    description: 'I would like to request a copy or clarification of my attendance history for this subject.',
    dateSubmitted: '2026-12-06',
    priority: 'Low',
    status: 'Pending',
    response: ''
  }
])

const searchQuery = ref('')
const statusFilter = ref('All')
const priorityFilter = ref('All')
const selectedConcern = ref<Concern | null>(null)
const responseText = ref('')
const statusUpdate = ref<ConcernStatus>('Pending')
const showModal = ref(false)
const showSuccess = ref(false)

const totalConcerns = computed(() => concerns.value.length)
const pendingCount = computed(() =>
  concerns.value.filter(c => c.status === 'Pending').length
)
const reviewCount = computed(() =>
  concerns.value.filter(c => c.status === 'Under Review').length
)
const resolvedCount = computed(() =>
  concerns.value.filter(c => c.status === 'Resolved').length
)

const filteredConcerns = computed(() => {
  return concerns.value.filter(concern => {
    const search = searchQuery.value.toLowerCase()

    const matchesSearch =
      concern.studentName.toLowerCase().includes(search) ||
      concern.studentId.toLowerCase().includes(search) ||
      concern.title.toLowerCase().includes(search) ||
      concern.subjectCode.toLowerCase().includes(search)

    const matchesStatus =
      statusFilter.value === 'All' ||
      concern.status === statusFilter.value

    const matchesPriority =
      priorityFilter.value === 'All' ||
      concern.priority === priorityFilter.value

    return matchesSearch && matchesStatus && matchesPriority
  })
})

function loadConcerns() {
  if (typeof localStorage === 'undefined') return

  const saved = localStorage.getItem(storageKey)

  if (saved) {
    try {
      concerns.value = JSON.parse(saved) as Concern[]
    } catch {
      localStorage.removeItem(storageKey)
    }
  }
}

function saveConcerns() {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(storageKey, JSON.stringify(concerns.value))
  }
}

function openConcern(concern: Concern) {
  selectedConcern.value = concern
  responseText.value = concern.response
  statusUpdate.value = concern.status
  showModal.value = true
  showSuccess.value = false
}

function closeModal() {
  showModal.value = false
  selectedConcern.value = null
}

function saveUpdate() {
  if (!selectedConcern.value) return

  const concern = concerns.value.find(
    c => c.id === selectedConcern.value?.id
  )

  if (!concern) return

  concern.status = statusUpdate.value
  concern.response = responseText.value.trim()

  saveConcerns()

  selectedConcern.value = concern
  showSuccess.value = true
}

function formatDate(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  })
}

onMounted(loadConcerns)

watch(concerns, saveConcerns, { deep: true })
</script>

<template>
  <div class="concerns-page">
    <div class="page-heading">
      <div>
        <h1>Student Concerns</h1>
        <p>Review and respond to concerns submitted by your students.</p>
      </div>
    </div>

    <div class="summary-grid">
      <div class="summary-card">
        <span>Total Concerns</span>
        <strong>{{ totalConcerns }}</strong>
        <small>All submitted concerns</small>
      </div>

      <div class="summary-card">
        <span>Pending</span>
        <strong class="pending-text">{{ pendingCount }}</strong>
        <small>Awaiting your response</small>
      </div>

      <div class="summary-card">
        <span>Under Review</span>
        <strong class="review-text">{{ reviewCount }}</strong>
        <small>Currently being checked</small>
      </div>

      <div class="summary-card">
        <span>Resolved</span>
        <strong class="resolved-text">{{ resolvedCount }}</strong>
        <small>Completed concerns</small>
      </div>
    </div>

    <section class="content-card">
      <div class="section-heading">
        <div>
          <h2>Submitted Concerns</h2>
          <p>View and manage student submissions.</p>
        </div>
        <span class="record-count">{{ filteredConcerns.length }} records</span>
      </div>

      <div class="filters">
        <div class="search-box">
          <span>Search</span>
          <input
            v-model="searchQuery"
            type="text"
            placeholder="Search student, subject, or concern..."
          />
        </div>

        <div class="filter-control">
          <label for="statusFilter">Status</label>
          <select id="statusFilter" v-model="statusFilter">
            <option>All</option>
            <option>Pending</option>
            <option>Under Review</option>
            <option>Resolved</option>
          </select>
        </div>

        <div class="filter-control">
          <label for="priorityFilter">Priority</label>
          <select id="priorityFilter" v-model="priorityFilter">
            <option>All</option>
            <option>Low</option>
            <option>Medium</option>
            <option>High</option>
          </select>
        </div>
      </div>

      <div class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Student</th>
              <th>Concern</th>
              <th>Subject</th>
              <th>Date Submitted</th>
              <th>Priority</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>

          <tbody>
            <tr v-for="concern in filteredConcerns" :key="concern.id">
              <td>
                <div class="student-name">{{ concern.studentName }}</div>
                <small>{{ concern.studentId }}</small>
              </td>
              <td>{{ concern.title }}</td>
              <td>
                <div class="subject-code">{{ concern.subjectCode }}</div>
                <small>{{ concern.subjectName }}</small>
              </td>
              <td>{{ formatDate(concern.dateSubmitted) }}</td>
              <td>
                <span class="priority-badge" :class="concern.priority.toLowerCase()">
                  {{ concern.priority }}
                </span>
              </td>
              <td>
                <span class="status-badge" :class="concern.status.toLowerCase().replace(' ', '-')">
                  {{ concern.status }}
                </span>
              </td>
              <td>
                <button class="view-button" @click="openConcern(concern)">
                  View Details
                </button>
              </td>
            </tr>

            <tr v-if="filteredConcerns.length === 0">
              <td colspan="7" class="empty-state">
                No concerns found matching your filters.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <div v-if="showModal && selectedConcern" class="modal-overlay" @click.self="closeModal">
      <section class="modal-card">
        <div class="modal-heading">
          <div>
            <h2>Concern Details</h2>
            <p>Review the student's submission and provide an update.</p>
          </div>
          <button class="close-button" @click="closeModal">×</button>
        </div>

        <div class="detail-grid">
          <div>
            <span>Student</span>
            <strong>{{ selectedConcern.studentName }}</strong>
          </div>
          <div>
            <span>Student ID</span>
            <strong>{{ selectedConcern.studentId }}</strong>
          </div>
          <div>
            <span>Subject</span>
            <strong>{{ selectedConcern.subjectCode }} - {{ selectedConcern.subjectName }}</strong>
          </div>
          <div>
            <span>Date Submitted</span>
            <strong>{{ formatDate(selectedConcern.dateSubmitted) }}</strong>
          </div>
        </div>

        <div class="concern-description">
          <span>Concern Title</span>
          <h3>{{ selectedConcern.title }}</h3>
          <p>{{ selectedConcern.description }}</p>
        </div>

        <div class="form-group">
          <label for="statusUpdate">Update Status</label>
          <select id="statusUpdate" v-model="statusUpdate">
            <option>Pending</option>
            <option>Under Review</option>
            <option>Resolved</option>
          </select>
        </div>

        <div class="form-group">
          <label for="teacherResponse">Teacher Response</label>
          <textarea
            id="teacherResponse"
            v-model="responseText"
            rows="4"
            placeholder="Write your response to the student..."
          ></textarea>
        </div>

        <p v-if="showSuccess" class="success-message">
          Concern update saved successfully.
        </p>

        <div class="modal-actions">
          <button class="cancel-button" @click="closeModal">Close</button>
          <button class="save-button" @click="saveUpdate">Save Update</button>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.concerns-page {
  display: flex;
  flex-direction: column;
  gap: 24px;
  color: var(--text);
}

.page-heading,
.section-heading,
.modal-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.page-heading h1 {
  margin: 0;
  font-size: 25px;
  font-weight: 700;
}

.page-heading p,
.section-heading p,
.modal-heading p {
  margin: 6px 0 0;
  color: var(--muted);
  font-size: 13px;
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
}

.summary-card,
.content-card,
.modal-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 4px;
}

.summary-card {
  padding: 19px;
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.summary-card span,
.detail-grid span,
.concern-description > span {
  color: var(--muted);
  font-size: 12px;
}

.summary-card strong {
  font-size: 27px;
}

.summary-card small,
td small {
  color: var(--muted);
  font-size: 11px;
}

.pending-text { color: #B42318; }
.review-text { color: #A16207; }
.resolved-text { color: #14532D; }

.content-card {
  padding: 20px;
}

.section-heading {
  margin-bottom: 20px;
}

.section-heading h2,
.modal-heading h2 {
  margin: 0;
  font-size: 17px;
}

.record-count {
  color: var(--muted);
  font-size: 12px;
}

.filters {
  display: grid;
  grid-template-columns: minmax(200px, 1fr) 180px 160px;
  gap: 12px;
  margin-bottom: 18px;
}

.search-box,
.filter-control,
.form-group {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.search-box span,
.filter-control label,
.form-group label {
  font-size: 12px;
  font-weight: 600;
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
  border-color: #3478F6;
}

.table-wrapper {
  width: 100%;
  overflow-x: auto;
}

table {
  width: 100%;
  border-collapse: collapse;
  min-width: 850px;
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

.student-name,
.subject-code {
  font-weight: 600;
  margin-bottom: 4px;
}

.priority-badge,
.status-badge {
  display: inline-block;
  padding: 5px 9px;
  border-radius: 4px;
  font-size: 10px;
  font-weight: 600;
  white-space: nowrap;
}

.priority-badge.low {
  color: #475569;
  background: #F1F5F9;
}

.priority-badge.medium {
  color: #92400E;
  background: #FEF3C7;
}

.priority-badge.high {
  color: #B42318;
  background: #FEE4E2;
}

.status-badge.pending {
  color: #B42318;
  background: #FEE4E2;
}

.status-badge.under-review {
  color: #92400E;
  background: #FEF3C7;
}

.status-badge.resolved {
  color: #14532D;
  background: #DCFCE7;
}

.view-button,
.save-button,
.cancel-button {
  padding: 8px 11px;
  border: 1px solid #3478F6;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}

.view-button {
  background: #EDF4FF;
  color: #245FC5;
}

.empty-state {
  padding: 30px;
  text-align: center;
  color: var(--muted);
}

.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 100;
  background: rgba(15, 23, 42, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  overflow-y: auto;
}

.modal-card {
  width: 100%;
  max-width: 650px;
  max-height: 90vh;
  overflow-y: auto;
  padding: 24px;
}

.modal-heading {
  margin-bottom: 22px;
}

.close-button {
  border: none;
  background: transparent;
  color: var(--muted);
  font-size: 26px;
  cursor: pointer;
}

.detail-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 18px;
  padding: 17px;
  background: var(--background);
  border: 1px solid var(--border);
  border-radius: 4px;
}

.detail-grid div {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.detail-grid strong {
  font-size: 12px;
}

.concern-description {
  margin: 20px 0;
  padding-bottom: 18px;
  border-bottom: 1px solid var(--border);
}

.concern-description h3 {
  margin: 8px 0;
  font-size: 15px;
}

.concern-description p {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.7;
}

.form-group {
  margin-top: 17px;
}

textarea {
  resize: vertical;
}

.success-message {
  margin: 14px 0 0;
  color: #14532D;
  font-size: 12px;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 22px;
}

.cancel-button {
  background: var(--surface);
  color: var(--text);
  border-color: var(--border);
}

.save-button {
  background: #3478F6;
  color: white;
}

@media (max-width: 900px) {
  .summary-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .filters {
    grid-template-columns: 1fr 1fr;
  }

  .search-box {
    grid-column: 1 / -1;
  }
}

@media (max-width: 600px) {
  .page-heading h1 {
    font-size: 21px;
  }

  .summary-grid {
    gap: 10px;
  }

  .summary-card {
    padding: 14px;
  }

  .content-card {
    padding: 14px;
  }

  .filters {
    grid-template-columns: 1fr;
  }

  .search-box {
    grid-column: auto;
  }

  .detail-grid {
    grid-template-columns: 1fr;
  }

  .modal-card {
    padding: 17px;
  }
}
</style>
