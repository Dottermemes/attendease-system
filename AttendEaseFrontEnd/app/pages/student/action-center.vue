<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'

definePageMeta({
  layout: 'student'
})

type ActionStatus = 'Pending' | 'Under Review' | 'Approved' | 'Declined'

interface StudentAction {
  id: number
  type: string
  subject: string
  dateSubmitted: string
  reason: string
  status: ActionStatus
  teacherResponse: string
}

const storageKey = 'attendease-student-actions'

const actions = ref<StudentAction[]>([
  {
    id: 1,
    type: 'Request Attendance Review',
    subject: 'ITE 14 - Data Structures',
    dateSubmitted: '2026-12-05',
    reason: 'I was present during our December 3 class, but my attendance record shows that I was absent. I would like to request a review.',
    status: 'Under Review',
    teacherResponse: 'Your attendance record is currently being checked.'
  },
  {
    id: 2,
    type: 'Submit Explanation for Absence',
    subject: 'ITE 18 - Application Development',
    dateSubmitted: '2026-12-04',
    reason: 'I was unable to attend class due to a personal emergency. I would like to explain my absence.',
    status: 'Approved',
    teacherResponse: 'Your explanation has been reviewed. Please coordinate with your instructor regarding missed activities.'
  }
])

const actionTypes = [
  'Request Attendance Review',
  'Submit Explanation for Absence',
  'Request Consultation',
  'Request Attendance Recovery Plan',
  'Other'
]

const subjects = [
  'ITE 14 - Data Structures',
  'ITE 18 - Application Development',
  'ITE 12 - Networking',
  'ITE 15 - Information Management',
  'ITE 16 - Integrative Programming'
]

const selectedType = ref('')
const selectedSubject = ref('')
const reason = ref('')
const searchQuery = ref('')
const statusFilter = ref('All')

const showForm = ref(false)
const showDetails = ref(false)
const selectedAction = ref<StudentAction | null>(null)
const showSuccess = ref(false)
const formError = ref('')

const totalActions = computed(() => actions.value.length)
const pendingCount = computed(() =>
  actions.value.filter(a => a.status === 'Pending').length
)
const reviewCount = computed(() =>
  actions.value.filter(a => a.status === 'Under Review').length
)
const completedCount = computed(() =>
  actions.value.filter(a =>
    a.status === 'Approved' || a.status === 'Declined'
  ).length
)

const filteredActions = computed(() => {
  const search = searchQuery.value.toLowerCase()

  return actions.value.filter(action => {
    const matchesSearch =
      action.type.toLowerCase().includes(search) ||
      action.subject.toLowerCase().includes(search)

    const matchesStatus =
      statusFilter.value === 'All' ||
      action.status === statusFilter.value

    return matchesSearch && matchesStatus
  })
})

function loadActions() {
  if (typeof localStorage === 'undefined') return

  const saved = localStorage.getItem(storageKey)

  if (saved) {
    try {
      actions.value = JSON.parse(saved) as StudentAction[]
    } catch {
      localStorage.removeItem(storageKey)
    }
  }
}

function saveActions() {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(storageKey, JSON.stringify(actions.value))
  }
}

function openForm() {
  selectedType.value = ''
  selectedSubject.value = ''
  reason.value = ''
  formError.value = ''
  showSuccess.value = false
  showForm.value = true
}

function submitAction() {
  if (!selectedType.value || !selectedSubject.value || !reason.value.trim()) {
    formError.value = 'Please complete all fields before submitting.'
    return
  }

  const newAction: StudentAction = {
    id: Date.now(),
    type: selectedType.value,
    subject: selectedSubject.value,
    dateSubmitted: new Date().toISOString().slice(0, 10),
    reason: reason.value.trim(),
    status: 'Pending',
    teacherResponse: ''
  }

  actions.value.unshift(newAction)
  saveActions()

  showForm.value = false
  showSuccess.value = true

  selectedType.value = ''
  selectedSubject.value = ''
  reason.value = ''
}

function viewDetails(action: StudentAction) {
  selectedAction.value = action
  showDetails.value = true
}

function cancelAction(id: number) {
  const confirmed = window.confirm(
    'Are you sure you want to cancel this pending action?'
  )

  if (!confirmed) return

  actions.value = actions.value.filter(action => action.id !== id)
  saveActions()
}

function formatDate(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  })
}

onMounted(loadActions)

watch(actions, saveActions, { deep: true })
</script>

<template>
  <div class="action-page">
    <div class="page-heading">
      <div>
        <h1>Student Action Center</h1>
        <p>Take action on your attendance concerns and communicate with your instructors.</p>
      </div>

      <button class="primary-button" @click="openForm">
        + Submit an Action
      </button>
    </div>

    <section class="warning-banner">
      <div class="warning-mark">!</div>
      <div>
        <h3>Take Action on Your Attendance</h3>
        <p>
          If you have received an Early Warning notification, use this page
          to explain your situation, request assistance, or arrange a consultation
          with your instructor.
        </p>
      </div>
    </section>

    <div class="summary-grid">
      <div class="summary-card">
        <span>Total Actions</span>
        <strong>{{ totalActions }}</strong>
        <small>All your submissions</small>
      </div>

      <div class="summary-card">
        <span>Pending</span>
        <strong class="pending-text">{{ pendingCount }}</strong>
        <small>Waiting for instructor</small>
      </div>

      <div class="summary-card">
        <span>Under Review</span>
        <strong class="review-text">{{ reviewCount }}</strong>
        <small>Being reviewed</small>
      </div>

      <div class="summary-card">
        <span>Completed</span>
        <strong class="completed-text">{{ completedCount }}</strong>
        <small>Approved or declined</small>
      </div>
    </div>

    <section class="content-card">
      <div class="section-heading">
        <div>
          <h2>My Action History</h2>
          <p>Track the progress of your submitted actions.</p>
        </div>
        <span class="record-count">{{ filteredActions.length }} records</span>
      </div>

      <div class="filters">
        <input
          v-model="searchQuery"
          type="text"
          placeholder="Search action or subject..."
        />

        <select v-model="statusFilter">
          <option>All</option>
          <option>Pending</option>
          <option>Under Review</option>
          <option>Approved</option>
          <option>Declined</option>
        </select>
      </div>

      <div class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Action Type</th>
              <th>Subject</th>
              <th>Date Submitted</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>

          <tbody>
            <tr v-for="action in filteredActions" :key="action.id">
              <td class="action-name">{{ action.type }}</td>
              <td>{{ action.subject }}</td>
              <td>{{ formatDate(action.dateSubmitted) }}</td>
              <td>
                <span
                  class="status-badge"
                  :class="action.status.toLowerCase().replace(' ', '-')"
                >
                  {{ action.status }}
                </span>
              </td>
              <td>
                <div class="row-actions">
                  <button class="view-button" @click="viewDetails(action)">
                    View
                  </button>

                  <button
                    v-if="action.status === 'Pending'"
                    class="cancel-button"
                    @click="cancelAction(action.id)"
                  >
                    Cancel
                  </button>
                </div>
              </td>
            </tr>

            <tr v-if="filteredActions.length === 0">
              <td colspan="5" class="empty-state">
                No actions found. Submit an action if you need assistance.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="guidance-card">
      <h2>How the Action Center Works</h2>

      <div class="guidance-grid">
        <div>
          <span class="step-number">01</span>
          <h3>Submit an Action</h3>
          <p>Choose the type of assistance you need and explain your situation.</p>
        </div>

        <div>
          <span class="step-number">02</span>
          <h3>Wait for Review</h3>
          <p>Your instructor can review your submission and provide feedback.</p>
        </div>

        <div>
          <span class="step-number">03</span>
          <h3>Check the Result</h3>
          <p>Return to your action history to see the status and instructor response.</p>
        </div>
      </div>
    </section>

    <!-- Submit Action Modal -->
    <div v-if="showForm" class="modal-overlay" @click.self="showForm = false">
      <section class="modal-card">
        <div class="modal-heading">
          <div>
            <h2>Submit an Action</h2>
            <p>Provide the details of your request.</p>
          </div>
          <button class="close-button" @click="showForm = false">×</button>
        </div>

        <form @submit.prevent="submitAction">
          <div class="form-group">
            <label for="actionType">Action Type</label>
            <select id="actionType" v-model="selectedType">
              <option value="" disabled>Select an action</option>
              <option v-for="type in actionTypes" :key="type" :value="type">
                {{ type }}
              </option>
            </select>
          </div>

          <div class="form-group">
            <label for="actionSubject">Subject</label>
            <select id="actionSubject" v-model="selectedSubject">
              <option value="" disabled>Select a subject</option>
              <option v-for="subject in subjects" :key="subject" :value="subject">
                {{ subject }}
              </option>
            </select>
          </div>

          <div class="form-group">
            <label for="actionReason">Explanation / Reason</label>
            <textarea
              id="actionReason"
              v-model="reason"
              rows="5"
              placeholder="Explain your situation or what assistance you need..."
            ></textarea>
          </div>

          <p v-if="formError" class="error-message">{{ formError }}</p>

          <div class="modal-actions">
            <button type="button" class="secondary-button" @click="showForm = false">
              Cancel
            </button>
            <button type="submit" class="primary-button">
              Submit Request
            </button>
          </div>
        </form>
      </section>
    </div>

    <!-- Action Details Modal -->
    <div v-if="showDetails && selectedAction" class="modal-overlay" @click.self="showDetails = false">
      <section class="modal-card">
        <div class="modal-heading">
          <div>
            <h2>Action Details</h2>
            <p>Review your submission and instructor feedback.</p>
          </div>
          <button class="close-button" @click="showDetails = false">×</button>
        </div>

        <div class="detail-list">
          <div>
            <span>Action Type</span>
            <strong>{{ selectedAction.type }}</strong>
          </div>
          <div>
            <span>Subject</span>
            <strong>{{ selectedAction.subject }}</strong>
          </div>
          <div>
            <span>Date Submitted</span>
            <strong>{{ formatDate(selectedAction.dateSubmitted) }}</strong>
          </div>
          <div>
            <span>Status</span>
            <strong>{{ selectedAction.status }}</strong>
          </div>
        </div>

        <div class="description-box">
          <span>Your Explanation</span>
          <p>{{ selectedAction.reason }}</p>
        </div>

        <div class="response-box">
          <span>Instructor Response</span>
          <p v-if="selectedAction.teacherResponse">
            {{ selectedAction.teacherResponse }}
          </p>
          <p v-else class="no-response">
            No instructor response yet. Please check again later.
          </p>
        </div>

        <div class="modal-actions">
          <button class="primary-button" @click="showDetails = false">
            Close
          </button>
        </div>
      </section>
    </div>

    <div v-if="showSuccess" class="success-notice">
      Your action has been submitted successfully.
    </div>
  </div>
</template>

<style scoped>
.action-page {
  display: flex;
  flex-direction: column;
  gap: 22px;
  color: var(--text);
}

.page-heading,
.section-heading,
.modal-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 15px;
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

.primary-button,
.secondary-button,
.cancel-button,
.view-button {
  border: 1px solid #3478F6;
  border-radius: 4px;
  padding: 9px 13px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.primary-button {
  background: #3478F6;
  color: white;
}

.secondary-button {
  background: var(--surface);
  color: var(--text);
  border-color: var(--border);
}

.warning-banner {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  padding: 18px;
  background: #FFF8E8;
  border: 1px solid #F2D69B;
  border-radius: 4px;
}

.warning-mark {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 27px;
  height: 27px;
  border-radius: 50%;
  background: #FDE7B0;
  color: #854D0E;
  font-weight: 700;
}

.warning-banner h3 {
  margin: 0 0 5px;
  color: #854D0E;
  font-size: 14px;
}

.warning-banner p {
  margin: 0;
  color: #78551D;
  font-size: 12px;
  line-height: 1.6;
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 15px;
}

.summary-card,
.content-card,
.guidance-card,
.modal-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 4px;
}

.summary-card {
  display: flex;
  flex-direction: column;
  gap: 9px;
  padding: 18px;
}

.summary-card span,
.detail-list span,
.description-box span,
.response-box span {
  color: var(--muted);
  font-size: 12px;
}

.summary-card strong {
  font-size: 27px;
}

.summary-card small {
  color: var(--muted);
  font-size: 11px;
}

.pending-text { color: #B42318; }
.review-text { color: #A16207; }
.completed-text { color: #14532D; }

.content-card,
.guidance-card {
  padding: 20px;
}

.section-heading {
  margin-bottom: 18px;
}

.section-heading h2,
.guidance-card h2 {
  margin: 0;
  font-size: 17px;
}

.record-count {
  color: var(--muted);
  font-size: 12px;
}

.filters {
  display: grid;
  grid-template-columns: minmax(200px, 1fr) 190px;
  gap: 12px;
  margin-bottom: 18px;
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
  min-width: 700px;
  border-collapse: collapse;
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
}

.action-name {
  font-weight: 600;
}

.status-badge {
  display: inline-block;
  padding: 5px 9px;
  border-radius: 4px;
  font-size: 10px;
  font-weight: 600;
  white-space: nowrap;
}

.status-badge.pending {
  background: #FEE4E2;
  color: #B42318;
}

.status-badge.under-review {
  background: #FEF3C7;
  color: #92400E;
}

.status-badge.approved {
  background: #DCFCE7;
  color: #14532D;
}

.status-badge.declined {
  background: #F1F5F9;
  color: #475569;
}

.row-actions {
  display: flex;
  align-items: center;
  gap: 7px;
}

.view-button {
  background: #EDF4FF;
  color: #245FC5;
}

.cancel-button {
  background: var(--surface);
  color: #B42318;
  border-color: #FECACA;
}

.empty-state {
  padding: 30px;
  text-align: center;
  color: var(--muted);
}

.guidance-card h2 {
  margin-bottom: 18px;
}

.guidance-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 18px;
}

.guidance-grid > div {
  padding: 16px;
  background: var(--background);
  border: 1px solid var(--border);
  border-radius: 4px;
}

.step-number {
  color: #3478F6;
  font-size: 12px;
  font-weight: 700;
}

.guidance-grid h3 {
  margin: 9px 0 6px;
  font-size: 13px;
}

.guidance-grid p {
  margin: 0;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.6;
}

.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  overflow-y: auto;
  background: rgba(15, 23, 42, 0.55);
}

.modal-card {
  width: 100%;
  max-width: 580px;
  max-height: 90vh;
  overflow-y: auto;
  padding: 24px;
}

.modal-heading {
  margin-bottom: 22px;
}

.modal-heading h2 {
  margin: 0;
  font-size: 18px;
}

.close-button {
  border: none;
  background: transparent;
  color: var(--muted);
  font-size: 26px;
  cursor: pointer;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin-bottom: 17px;
}

.form-group label {
  font-size: 12px;
  font-weight: 600;
}

textarea {
  resize: vertical;
}

.form-error {
  color: #B42318;
  font-size: 12px;
}

.error-message {
  color: #B42318;
  font-size: 12px;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 20px;
}

.detail-list {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  padding: 16px;
  background: var(--background);
  border: 1px solid var(--border);
  border-radius: 4px;
}

.detail-list div {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.detail-list strong {
  font-size: 12px;
}

.description-box,
.response-box {
  margin-top: 18px;
  padding: 15px;
  border: 1px solid var(--border);
  border-radius: 4px;
}

.description-box p,
.response-box p {
  margin: 8px 0 0;
  font-size: 12px;
  line-height: 1.7;
}

.response-box {
  background: var(--background);
}

.no-response {
  color: var(--muted);
}

.success-notice {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 110;
  padding: 14px 18px;
  border: 1px solid #A7D7B5;
  border-radius: 4px;
  background: #ECFDF3;
  color: #14532D;
  font-size: 13px;
}

@media (max-width: 900px) {
  .summary-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .guidance-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 600px) {
  .page-heading {
    align-items: flex-start;
    flex-direction: column;
  }

  .page-heading h1 {
    font-size: 21px;
  }

  .summary-grid {
    gap: 10px;
  }

  .summary-card {
    padding: 14px;
  }

  .content-card,
  .guidance-card {
    padding: 14px;
  }

  .filters {
    grid-template-columns: 1fr;
  }

  .detail-list {
    grid-template-columns: 1fr;
  }

  .modal-card {
    padding: 17px;
  }
}
</style>
