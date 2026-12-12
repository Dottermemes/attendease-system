<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'

definePageMeta({
  layout: 'teacher'
})

type ClassStatus = 'Scheduled' | 'Rescheduled' | 'No Class'

interface ClassItem {
  id: number
  subject: string
  section: string
  date: string
  time: string
  room: string
  status: ClassStatus
}

const storageKey = 'attendease-teacher-classes'

const defaultClasses: ClassItem[] = [
  {
    id: 1,
    subject: 'ITE 14 - Data Structures',
    section: 'BSIT 2A',
    date: 'December 7, 2026',
    time: '8:00 AM - 10:00 AM',
    room: 'Computer Laboratory 1',
    status: 'Scheduled'
  },
  {
    id: 2,
    subject: 'ITE 18 - Application Development',
    section: 'BSIT 2A',
    date: 'December 8, 2026',
    time: '10:00 AM - 12:00 PM',
    room: 'Room 204',
    status: 'Scheduled'
  },
  {
    id: 3,
    subject: 'ITE 12 - Networking',
    section: 'BSIT 2A',
    date: 'December 9, 2026',
    time: '1:00 PM - 3:00 PM',
    room: 'Networking Laboratory',
    status: 'Rescheduled'
  },
  {
    id: 4,
    subject: 'ITE 15 - Information Management',
    section: 'BSIT 2A',
    date: 'December 10, 2026',
    time: '8:00 AM - 10:00 AM',
    room: 'Room 205',
    status: 'No Class'
  }
]

const classes = ref<ClassItem[]>([...defaultClasses])
const storageReady = ref(false)
const saveMessage = ref('')

const totalClasses = computed(() => classes.value.length)

const scheduledClasses = computed(() =>
  classes.value.filter(item => item.status === 'Scheduled').length
)

const rescheduledClasses = computed(() =>
  classes.value.filter(item => item.status === 'Rescheduled').length
)

const noClassCount = computed(() =>
  classes.value.filter(item => item.status === 'No Class').length
)

const editingClass = ref<ClassItem | null>(null)
const newDate = ref('')
const newTime = ref('')
const newRoom = ref('')

onMounted(() => {
  try {
    const savedClasses = localStorage.getItem(storageKey)

    if (savedClasses) {
      const parsedClasses: unknown = JSON.parse(savedClasses)

      if (Array.isArray(parsedClasses)) {
        classes.value = parsedClasses as ClassItem[]
      }
    }
  } catch (error) {
    console.error('Unable to load saved classes:', error)
  }

  storageReady.value = true
})

watch(
  classes,
  (updatedClasses) => {
    if (!storageReady.value) return

    try {
      localStorage.setItem(storageKey, JSON.stringify(updatedClasses))
    } catch (error) {
      console.error('Unable to save classes:', error)
      saveMessage.value = 'Unable to save changes in this browser.'
    }
  },
  { deep: true }
)

function openReschedule(item: ClassItem) {
  editingClass.value = item
  newDate.value = ''
  newTime.value = item.time
  newRoom.value = item.room
  saveMessage.value = ''
}

function saveReschedule() {
  if (
    !editingClass.value ||
    !newDate.value ||
    !newTime.value.trim() ||
    !newRoom.value.trim()
  ) {
    return
  }

  const selectedClass = classes.value.find(
    item => item.id === editingClass.value?.id
  )

  if (!selectedClass) return

  const date = new Date(`${newDate.value}T00:00:00`)

  selectedClass.date = date.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric'
  })

  selectedClass.time = newTime.value.trim()
  selectedClass.room = newRoom.value.trim()
  selectedClass.status = 'Rescheduled'

  saveMessage.value = 'Class schedule successfully updated.'

  editingClass.value = null
  newDate.value = ''
  newTime.value = ''
  newRoom.value = ''
}

function markNoClass(item: ClassItem) {
  item.status =
    item.status === 'No Class' ? 'Scheduled' : 'No Class'

  saveMessage.value =
    item.status === 'No Class'
      ? `${item.subject} has been marked as No Class.`
      : `${item.subject} schedule has been restored.`
}
</script>

<template>
  <div class="class-management">
    <section class="page-heading">
      <div>
        <h1>Class Management</h1>
        <p>Manage your class schedules and important class information.</p>
      </div>
    </section>

    <section class="summary-grid">
      <div class="summary-card">
        <span>Total Classes</span>
        <strong>{{ totalClasses }}</strong>
        <p>Your assigned classes</p>
      </div>

      <div class="summary-card">
        <span>Scheduled</span>
        <strong>{{ scheduledClasses }}</strong>
        <p>Regular class schedules</p>
      </div>

      <div class="summary-card">
        <span>Rescheduled</span>
        <strong>{{ rescheduledClasses }}</strong>
        <p>Classes with changed schedules</p>
      </div>

      <div class="summary-card">
        <span>No Class</span>
        <strong>{{ noClassCount }}</strong>
        <p>Classes marked as no class</p>
      </div>
    </section>

    <section class="classes-section">
      <div class="section-heading">
        <div>
          <h2>My Classes</h2>
          <p>View and manage your assigned class schedules.</p>
        </div>
      </div>

      <p v-if="saveMessage" class="save-message">
        {{ saveMessage }}
      </p>

      <div class="table-wrapper">
        <table class="classes-table">
          <thead>
            <tr>
              <th>Subject</th>
              <th>Section</th>
              <th>Date</th>
              <th>Time</th>
              <th>Room</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            <tr
              v-for="item in classes"
              :key="item.id"
            >
              <td class="subject-name">{{ item.subject }}</td>
              <td>{{ item.section }}</td>
              <td>{{ item.date }}</td>
              <td>{{ item.time }}</td>
              <td>{{ item.room }}</td>

              <td>
                <span
                  class="status-badge"
                  :class="item.status.toLowerCase().replace(' ', '-')"
                >
                  {{ item.status }}
                </span>
              </td>

              <td>
                <div class="action-buttons">
                  <button
                    class="action-button reschedule-button"
                    :disabled="item.status === 'No Class'"
                    @click="openReschedule(item)"
                  >
                    Reschedule
                  </button>

                  <button
                    class="action-button no-class-button"
                    @click="markNoClass(item)"
                  >
                    {{ item.status === 'No Class' ? 'Restore Schedule' : 'No Class' }}
                  </button>
                </div>
              </td>
            </tr>

            <tr v-if="classes.length === 0">
              <td colspan="7" class="empty-state">
                No classes available.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section
      v-if="editingClass"
      class="reschedule-section"
    >
      <div class="section-heading">
        <div>
          <h2>Reschedule Class</h2>
          <p>{{ editingClass.subject }}</p>
        </div>
      </div>

      <form class="reschedule-form" @submit.prevent="saveReschedule">
        <div class="form-group">
          <label for="new-date">New Class Date</label>
          <input
            id="new-date"
            v-model="newDate"
            type="date"
            required
          />
        </div>

        <div class="form-group">
          <label for="new-time">New Class Time</label>
          <input
            id="new-time"
            v-model="newTime"
            type="text"
            placeholder="Example: 8:00 AM - 10:00 AM"
            required
          />
        </div>

        <div class="form-group">
          <label for="new-room">New Room</label>
          <input
            id="new-room"
            v-model="newRoom"
            type="text"
            placeholder="Enter room"
            required
          />
        </div>

        <div class="form-actions">
          <button
            type="button"
            class="cancel-button"
            @click="editingClass = null"
          >
            Cancel
          </button>

          <button type="submit" class="save-button">
            Save New Schedule
          </button>
        </div>
      </form>
    </section>
  </div>
</template>

<style scoped>
.class-management {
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
  display: block;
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

.classes-section,
.reschedule-section {
  padding: 20px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 4px;
}

.save-message {
  margin: 16px 0 0;
  padding: 10px 12px;
  background: #EDF4FF;
  color: #1E59CB;
  border-radius: 4px;
  font-size: 13px;
}

.table-wrapper {
  width: 100%;
  overflow-x: auto;
  margin-top: 20px;
}

.classes-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
  white-space: nowrap;
}

.classes-table th,
.classes-table td {
  padding: 14px 12px;
  border-bottom: 1px solid var(--border);
  font-size: 13px;
}

.classes-table th {
  color: var(--muted);
  font-weight: 600;
}

.classes-table td {
  color: var(--text);
}

.subject-name {
  font-weight: 600;
}

.status-badge {
  display: inline-block;
  padding: 6px 9px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 600;
}

.status-badge.scheduled {
  background: #EDF4FF;
  color: #1E59CB;
}

.status-badge.rescheduled {
  background: #FEF3C7;
  color: #A16207;
}

.status-badge.no-class {
  background: #F1F3F5;
  color: #667085;
}

.action-buttons {
  display: flex;
  gap: 6px;
}

.action-button,
.save-button,
.cancel-button {
  padding: 8px 10px;
  border: 1px solid transparent;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.reschedule-button,
.save-button {
  background: #3478F6;
  color: #FFFFFF;
}

.reschedule-button:disabled {
  background: #D0D5DD;
  cursor: not-allowed;
}

.no-class-button {
  background: #F1F3F5;
  color: #475467;
  border-color: var(--border);
}

.reschedule-section {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.reschedule-form {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.form-group label {
  color: var(--text);
  font-size: 13px;
  font-weight: 600;
}

.form-group input {
  width: 100%;
  min-height: 40px;
  padding: 10px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--surface);
  color: var(--text);
  font-size: 13px;
}

.form-actions {
  grid-column: 1 / -1;
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.cancel-button {
  background: var(--surface);
  color: var(--text);
  border-color: var(--border);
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

  .reschedule-form {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 600px) {
  .summary-grid {
    grid-template-columns: 1fr;
  }

  .classes-section,
  .reschedule-section {
    padding: 14px;
  }

  .form-actions {
    flex-direction: column;
  }

  .form-actions button {
    width: 100%;
  }
}
</style>
