// Teacher Dashboard Response Interfaces
export interface DashboardOverviewResponse {
  date: string
  classOverview: {
    totalStudents: number
    totalSubjects: number
  }
  attendanceSummary: {
    present: number
    absent: number
    late: number
    excused: number
    totalRecords: number
  }
  earlyWarnings: {
    total: number
  }
}

export interface AssignedSubjectItem {
  id: number
  code: string
  name: string
  section: string
  schedule: string
  room: string | null
  semester: string | null
  academicYear: string | null
  studentCount: number
}

export interface AssignedSubjectsResponse {
  assignedSubjects: AssignedSubjectItem[]
}

export interface SubjectStudentItem {
  studentId: number
  enrollmentId: number
  studentNumber: string
  studentName: string
  section: string
  semester: string
  academicYear: string
}

export interface SubjectStudentsResponse {
  students: SubjectStudentItem[]
}

export interface DashboardAttendanceSummaryResponse {
  date: string
  attendanceSummary: DashboardOverviewResponse['attendanceSummary']
}

export interface ClassStatusResponse {
  subjectId: number
  date: string
  canRecord: boolean
  sessionId: number | null
  sessionStatus: 'scheduled' | 'held' | 'no_class' | 'unscheduled'
  isLocked: boolean
  reason: string | null
  message: string
}

export interface EarlyWarningItem {
  warningId: number | null
  category: string
  studentId: number
  studentNumber: string
  studentName: string
  subjectId: number
  subjectCode: string
  subjectName: string
  consecutiveAbsences: number
  absenceDates: string[]
  status: 'AT_RISK'
  warningStatus: string
}

export interface DashboardEarlyWarningsResponse {
  earlyWarnings: EarlyWarningItem[]
}

export interface AttendanceSubmissionResponse {
  success: true
  message: string
  data: {
    attendanceRecordId: number
    studentId: number
    studentName: string
    subject: string
    date: string
    status: string
    earlyWarningTriggered: boolean
  }
}

// Teacher Attendance Response Interfaces
export interface AttendanceSummary {
  present: number
  absent: number
  late: number
  excused: number
  total: number
}

export interface AttendanceRegisterItem {
  attendanceId: number
  studentId: number
  studentNumber: string
  studentName: string
  classDate: string
  status: string
  remarks: string | null
}

export interface PaginationMeta {
  currentPage: number
  limit: number
  totalRecords: number
  totalPages: number
  hasNextPage: boolean
  hasPreviousPage: boolean
}

export interface AttendanceRegisterResponse {
  success: true
  message: string
  subject: {
    id: number
    code: string
    name: string
    section: string
    schedule: string
    room: string | null
  }
  classDate: string
  sessionStatus: 'scheduled' | 'held' | 'no_class' | 'unscheduled'
  isLocked: boolean
  summary: AttendanceSummary
  records: AttendanceRegisterItem[]
  pagination: PaginationMeta
}

export interface SingleAttendanceRecordResponse {
  attendanceId: number
  studentId: number
  studentNumber: string
  studentName: string
  subject: {
    id: number
    code: string
    name: string
  }
  classDate: string
  status: string
  remarks: string | null
  isLocked: boolean
}

export interface AttendanceUpdateResponse {
  success: true
  message: string
  data: {
    attendanceId: number
    studentId: number
    studentName: string
    studentNumber: string
    classDate: string
    status: string
    earlyWarningTriggered: boolean
  }
}

export interface BulkAttendanceUpdateResponse {
  success: true
  message: string
  data: {
    subjectId: number
    classDate: string
    updatedCount: number
    records: Array<{
      attendanceId: number
      studentId: number
      studentName: string
      studentNumber: string
      status: string
      earlyWarningTriggered: boolean
    }>
  }
}

export interface LockSessionResponse {
  success: true
  message: string
  data: {
    sessionId: number
    subjectId: number
    subjectCode: string
    subjectName: string
    classDate: string
    sessionStatus: 'scheduled' | 'held' | 'no_class'
    isLocked: boolean
    recordedCount: number
  }
}

// Teacher Subjects Response Interfaces
export interface TeachingLoadItem {
  id: number
  code: string
  name: string
  section: string
  schedule: string
  room: string | null
  enrolledCount: number
}

export interface TeachingLoadResponse {
  teacher: {
    id: number
    fullName: string
    role: string
  }
  academicTerm: {
    semester: string | null
    academicYear: string | null
  }
  summary: {
    totalSubjects: number
    totalStudents: number
    sections: string[]
  }
  subjects: TeachingLoadItem[]
}

export interface CancelledSessionItem {
  sessionId: number
  date: string
  reason: string | null
}

export interface SubjectDetailsResponse {
  subject: {
    id: number
    code: string
    name: string
    section: string
    schedule: string
    room: string | null
    semester: string | null
    academicYear: string | null
    enrolledCount: number
  }
  latestSessionDate: string | null
  cancellations: {
    month: string
    count: number
    message: string
    sessions: CancelledSessionItem[]
  }
}

export interface SubjectUpdateResponse {
  success: true
  message: string
  data: {
    id: number
    code: string
    name: string
    section: string
    schedule: string
    room: string | null
  }
}

// Teacher Calendar Response Interfaces
export type CalendarDisplayStatus = 'recorded' | 'not_recorded' | 'no_class'

export interface CalendarSessionItem {
  sessionId: number
  date: string
  startTime: string | null
  endTime: string | null
  sessionStatus: 'scheduled' | 'held' | 'no_class'
  displayStatus: CalendarDisplayStatus
  recordedCount: number
  cancellationReason: string | null
  isLocked: boolean
}

export interface CancelledClassItem {
  sessionId: number
  date: string
  subjectId: number
  subjectCode: string
  subjectName: string
  reason: string | null
  status: 'No Class'
  isLocked: boolean
}

export interface CalendarSessionsResponse {
  subject: {
    id: number
    code: string
    name: string
    section: string
    schedule: string
    room: string | null
  }
  month: string
  summary: {
    totalSessions: number
    recordedSessions: number
    notRecordedSessions: number
    cancelledSessions: number
  }
  sessions: CalendarSessionItem[]
  cancelledClasses: CancelledClassItem[]
}

export interface CancelledClassesResponse {
  month: string
  subjectId: number | null
  totalCancelled: number
  cancelledClasses: CancelledClassItem[]
}

export interface MarkNoClassResponse {
  success: true
  message: string
  data: {
    sessionId: number
    subjectId: number
    subjectCode: string
    subjectName: string
    date: string
    status: 'No Class'
    reason: string
    existingRecordsCount: number
    earlyWarningsSynced: boolean
  }
}

export interface RestoreSessionResponse {
  success: true
  message: string
  data: {
    sessionId: number
    subjectId: number
    subjectCode: string
    subjectName: string
    date: string
    sessionStatus: 'scheduled' | 'held'
    displayStatus: 'recorded' | 'not_recorded'
    recordedCount: number
    earlyWarningsSynced: boolean
  }
}

// Teacher Early Warnings Response Interfaces
export type WarningStatusValue =
  | 'active'
  | 'acknowledged'
  | 'monitoring'
  | 'escalated'
  | 'resolved'

export type WarningRiskLevelValue = 'low' | 'moderate' | 'high'

export interface WarningRiskAssessment {
  level: WarningRiskLevelValue
  rangeLabel: string
  basis: string
  consecutiveAbsences: number
  totalAbsences: number
  lateCount: number
  heldSessionsCount: number
  absenceRatePercent: number
  firstAbsenceDate: string | null
  latestAbsenceDate: string | null
  absenceDates: string[]
  evaluatedAsOf: string
}

export interface WarningMonitoringSummary {
  acknowledgedBy: number | null
  acknowledgedAt: string | null
  verificationNotes: string | null
  monitoringStartedAt: string | null
  nextReviewDate: string | null
  recoveryStreak: number
  resolutionNotes: string | null
}

export interface MonitoringLogItem {
  logId: number
  warningId: number
  monitoredBy: {
    id: number
    fullName: string
  }
  actionTaken: string
  notes: string | null
  createdAt: string
}

export interface EarlyWarningRegisterItem {
  warningId: number
  enrollmentId: number
  category: string
  studentId: number
  studentNumber: string
  studentName: string
  subjectId: number
  subjectCode: string
  subjectName: string
  section: string
  consecutiveAbsences: number
  totalAbsences: number
  absenceDates: string[]
  standing:
    | 'Early sign'
    | 'At risk'
    | 'Critical'
    | 'Under monitoring'
    | 'Resolved'
  warningStatus: WarningStatusValue
  riskAssessment: WarningRiskAssessment
  monitoring: WarningMonitoringSummary
  triggeredAt: string
  resolvedAt: string | null
}

export interface SubjectWithoutWarningItem {
  id: number
  code: string
  name: string
}

export interface EarlyWarningRegisterResponse {
  asOfDate: string
  countingRule: string
  summary: {
    activeWarnings: number
    filteredWarnings: number
    byStatus: {
      active: number
      acknowledged: number
      monitoring: number
      escalated: number
    }
    byRiskLevel: {
      low: number
      moderate: number
      high: number
    }
  }
  warnings: EarlyWarningRegisterItem[]
  subjectsWithoutWarnings: SubjectWithoutWarningItem[]
}

export type SessionSequenceEventType =
  | 'present'
  | 'late'
  | 'absent'
  | 'excused'
  | 'no_class'

export interface SessionSequenceItem {
  sessionId: number
  date: string
  status: string
  eventType: SessionSequenceEventType
  label: string
  excluded: boolean
  reason: string | null
}

export interface EarlyWarningDetailResponse {
  warning: EarlyWarningRegisterItem
  sessionSequence: SessionSequenceItem[]
  monitoringLogs: MonitoringLogItem[]
}

export interface UpdateWarningStatusResponse {
  success: true
  message: string
  data: {
    warningId: number
    studentId: number
    studentName: string
    subjectCode: string
    warningStatus: WarningStatusValue
    riskLevel: WarningRiskLevelValue
    rangeLabel: string
    nextReviewDate: string | null
    resolvedAt: string | null
  }
}

export interface CreateMonitoringLogResponse {
  success: true
  message: string
  data: {
    log: MonitoringLogItem
    warningStatus: WarningStatusValue
    nextReviewDate: string | null
  }
}

// Teacher Class Management Session Interfaces
export type ManagedSessionDisplayStatus = 'Scheduled' | 'Held' | 'No Class'

export interface ManagedClassSessionItem {
  sessionId: number
  subjectId: number
  subjectCode: string
  subjectName: string
  section: string
  schedule: string
  room: string | null
  date: string
  startTime: string | null
  endTime: string | null
  sessionStatus: 'scheduled' | 'held' | 'no_class'
  displayStatus: ManagedSessionDisplayStatus
  cancellationReason: string | null
  isLocked: boolean
  recordedCount: number
}

export interface AllClassSessionsResponse {
  filters: {
    subjectId: number | null
    month: string | null
    status: 'scheduled' | 'held' | 'no_class' | null
  }
  summary: {
    totalSessions: number
    scheduledSessions: number
    heldSessions: number
    noClassSessions: number
  }
  sessions: ManagedClassSessionItem[]
}

export interface CreateSessionResponse {
  success: true
  message: string
  data: ManagedClassSessionItem
}

export interface UpdateSessionResponse {
  success: true
  message: string
  roomUpdatedOnSubject: boolean
  earlyWarningsSynced: boolean
  data: ManagedClassSessionItem
}

// Teacher Concerns Response Interfaces
export type DerivedConcernPriority = 'Low' | 'Medium' | 'High'

export interface TeacherExcuseRequestItem {
  id: number
  attendanceRecordId: number
  studentId: number
  studentNumber: string
  studentName: string
  subjectId: number
  subjectCode: string
  subjectName: string
  sessionDate: string
  attendanceStatus: string
  isSessionLocked: boolean
  reason: string
  attachmentUrl: string | null
  status: 'pending' | 'approved' | 'rejected'
  displayStatus: 'Pending' | 'Approved' | 'Rejected'
  priority: DerivedConcernPriority
  submittedAt: string
  reviewedAt: string | null
  reviewerName: string | null
  teacherResponse: string | null
}

export interface TeacherAppointmentItem {
  id: number
  studentId: number
  studentNumber: string
  studentName: string
  earlyWarningId: number | null
  earlyWarningSubjectCode: string | null
  earlyWarningSubjectName: string | null
  scheduledAt: string
  purpose: string
  notes: string | null
  status: string
  priority: DerivedConcernPriority
  createdAt: string
  updatedAt: string
}

export interface TeacherConcernsResponse {
  summary: {
    totalItems: number
    pendingExcuses: number
    pendingAppointments: number
    completedItems: number
  }
  excuseRequests: TeacherExcuseRequestItem[]
  appointments: TeacherAppointmentItem[]
}

export interface ReviewExcuseResponse {
  success: true
  message: string
  data: {
    id: number
    status: 'pending' | 'approved' | 'rejected'
    attendanceUpdated: boolean
    earlyWarningSynced: boolean
    teacherResponse: string
  }
}

export interface UpdateAppointmentResponse {
  success: true
  message: string
  data: {
    id: number
    status: string
    scheduledAt: string
    notes: string | null
  }
}
