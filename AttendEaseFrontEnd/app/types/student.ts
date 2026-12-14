// Student Dashboard Response Interfaces
export type StudentStandingLabel =
  | 'Good standing'
  | 'Early sign'
  | 'At risk'
  | 'Critical'
  | 'Under monitoring'

export type StudentRiskLevelValue = 'none' | 'low' | 'moderate' | 'high'

export type StudentOpenWarningStatus =
  | 'active'
  | 'acknowledged'
  | 'monitoring'
  | 'escalated'

export interface StudentSafeMonitoringSummary {
  warningId: number
  warningStatus: StudentOpenWarningStatus
  monitoringStartedAt: string | null
  nextReviewDate: string | null
  recoveryStreak: number
  latestActionTaken: string | null
  latestActionAt: string | null
}

export interface StudentDashboardRiskSummary {
  level: StudentRiskLevelValue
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

export interface StudentDashboardWarningBanner {
  warningId: number
  enrollmentId: number
  subjectId: number
  subjectCode: string
  subjectName: string
  facultyName: string
  headline: string
  message: string
  standing: Exclude<StudentStandingLabel, 'Good standing'>
  warningStatus: StudentOpenWarningStatus
  absenceDates: string[]
  excludedNoClassDates: string[]
  riskAssessment: StudentDashboardRiskSummary
  monitoring: StudentSafeMonitoringSummary
  triggeredAt: string
}

export interface StudentDashboardKpis {
  overallAttendancePercent: number
  attendedSessions: number
  recordedSessions: number
  noClassSessions: number
  present: number
  absent: number
  late: number
  excused: number
  enrolledSubjectsCount: number
}

export interface StudentSubjectOverviewItem {
  subjectId: number
  code: string
  name: string
  section: string
  facultyName: string
  present: number
  absent: number
  late: number
  excused: number
  recordedSessions: number
  noClassSessions: number
  attendanceRatePercent: number
  standing: StudentStandingLabel
  riskAssessment: StudentDashboardRiskSummary
  activeWarning: StudentSafeMonitoringSummary | null
}

export interface StudentDashboardContact {
  facultyId: number
  fullName: string
  email?: string
  role?: string
  subjects: string[]
}

export interface StudentDashboardOverviewResponse {
  asOfDate: string
  generatedAt: string
  academicTerm?: {
    semester: string | null
    academicYear: string | null
  }
  student: {
    id: number
    fullName: string
    idNumber: string
    section: string | null
    activeWarningsCount: number
    viewOnly: true
  }
  period: {
    month: string
    firstRecordedDate: string | null
    lastRecordedDate: string | null
  }
  warningBanners: StudentDashboardWarningBanner[]
  kpis: StudentDashboardKpis
  subjects: StudentSubjectOverviewItem[]
  guidance: {
    formula: string
    aboutNote: string
    contacts: StudentDashboardContact[]
  }
}

// Student Attendance Response Interfaces
export type StudentAttendanceEventType =
  | 'present'
  | 'absent'
  | 'late'
  | 'excused'
  | 'no_class'

export type StudentAttendanceDisplayStatus =
  | 'Present'
  | 'Absent'
  | 'Late'
  | 'Excused'
  | 'No Class'

export type StudentAttendanceRiskLevel = 'low' | 'moderate' | 'high'

export type StudentAttendanceWarningStatus =
  | 'active'
  | 'acknowledged'
  | 'monitoring'
  | 'escalated'
  | 'resolved'

export interface StudentEnrolledSubjectItem {
  id: number
  code: string
  name: string
  section: string
  schedule: string
  room: string | null
  facultyName: string
}

export interface StudentAttendanceEntry {
  sessionId: number
  attendanceId: number | null
  date: string
  subjectId: number
  subjectCode: string
  subjectName: string
  status: StudentAttendanceDisplayStatus
  eventType: StudentAttendanceEventType
  notes: string | null
  isEarlyWarningTrigger: boolean
  riskLevel: StudentAttendanceRiskLevel | null
  rangeLabel: string | null
  warningStatus: StudentAttendanceWarningStatus | null
}

export interface StudentAttendanceSummary {
  recordedSessions: number
  noClassSessions: number
  totalEntries: number
  present: number
  absent: number
  late: number
  excused: number
  attendanceRatePercent: number
}

export interface StudentAttendancePagination {
  page: number
  limit: number
  totalItems: number
  totalPages: number
  showingFrom: number
  showingTo: number
  hasPrevious: boolean
  hasNext: boolean
}

export interface StudentFacultyContact {
  facultyId: number
  fullName: string
  subjects: string[]
}

export interface StudentAttendanceRecordsResponse {
  asOfDate: string
  student: {
    id: number
    fullName: string
    idNumber: string
    section: string | null
    activeWarningsCount: number
    viewOnly: true
  }
  filters: {
    subjectId: number | null
    month: string
  }
  summary: StudentAttendanceSummary
  dateRange: {
    firstEntryDate: string | null
    lastEntryDate: string | null
  }
  pagination: StudentAttendancePagination
  entries: StudentAttendanceEntry[]
  guidance: {
    formula: string
    note: string
    contacts: StudentFacultyContact[]
  }
}

// Student Calendar Response Interfaces
export type StudentCalendarEventType =
  | 'present'
  | 'absent'
  | 'late'
  | 'excused'
  | 'no_class'
  | 'not_recorded'

export type StudentCalendarDisplayStatus =
  | 'Present'
  | 'Absent'
  | 'Late'
  | 'Excused'
  | 'No Class'
  | 'Not Recorded'

export type StudentCalendarStandingLabel =
  | 'Good standing'
  | 'Early sign'
  | 'At risk'
  | 'Critical'
  | 'Under monitoring'

export type StudentCalendarRiskLevel = 'none' | 'low' | 'moderate' | 'high'

export type StudentCalendarOpenWarningStatus =
  | 'active'
  | 'acknowledged'
  | 'monitoring'
  | 'escalated'

export interface StudentCalendarSubjectItem {
  id: number
  code: string
  name: string
  section: string
  schedule: string
  room: string | null
  facultyName: string
}

export interface StudentCalendarEntry {
  date: string
  dayOfMonth: number
  sessionId: number | null
  attendanceId: number | null
  status: StudentCalendarDisplayStatus
  eventType: StudentCalendarEventType
  label: string | null
  isExcludedFromTotals: boolean
  isToday: boolean
  isMonitoringReviewDate: boolean
  source: 'recorded' | 'session' | 'schedule'
}

export interface StudentCalendarNoClassNotice {
  sessionId: number
  date: string
  subjectCode: string
  reason: string | null
  message: string
}

export interface StudentCalendarRiskSummary {
  level: StudentCalendarRiskLevel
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

export interface StudentCalendarMonitoringSummary {
  warningId: number
  warningStatus: StudentCalendarOpenWarningStatus
  monitoringStartedAt: string | null
  nextReviewDate: string | null
  recoveryStreak: number
  latestActionTaken: string | null
  latestActionAt: string | null
}

export interface StudentCalendarSessionsResponse {
  asOfDate: string
  todayDate: string
  generatedAt: string
  student: {
    id: number
    fullName: string
    idNumber: string
    section: string | null
    activeWarningsCount: number
    viewOnly: true
  }
  subject: StudentCalendarSubjectItem
  period: {
    month: string
    previousMonth: string
    nextMonth: string
    scheduledWeekdays: string[]
  }
  entries: StudentCalendarEntry[]
  noClassNotices: StudentCalendarNoClassNotice[]
  summary: {
    recordedSessions: number
    present: number
    absent: number
    late: number
    excused: number
    noClass: number
    notRecorded: number
    attendanceRatePercent: number
    recordedDateRange: {
      firstDate: string | null
      lastDate: string | null
    }
    upcomingNotRecordedDates: string[]
    upcomingNote: string | null
    standing: StudentCalendarStandingLabel
    riskAssessment: StudentCalendarRiskSummary
    activeWarning: StudentCalendarMonitoringSummary | null
  }
  legend: {
    note: string
  }
}

// Student Early Warnings Response Interfaces
export type StudentWarningStatusValue =
  | 'active'
  | 'acknowledged'
  | 'monitoring'
  | 'escalated'
  | 'resolved'

export type StudentWarningRiskLevelValue = 'low' | 'moderate' | 'high'

export type StudentWarningStandingLabel =
  | 'Early sign'
  | 'At risk'
  | 'Critical'
  | 'Under monitoring'
  | 'Resolved'

export type StudentSequenceEventType =
  | 'present'
  | 'late'
  | 'absent'
  | 'excused'
  | 'no_class'

export interface StudentWarningRiskAssessment {
  level: StudentWarningRiskLevelValue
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

export interface StudentSafeMonitoringState {
  acknowledgedAt: string | null
  monitoringStartedAt: string | null
  nextReviewDate: string | null
  recoveryStreak: number
  resolutionNotes: string | null
}

export interface StudentSafeMonitoringTimelineItem {
  logId: number
  warningId: number
  actionTaken: string
  monitoredByName: string
  createdAt: string
}

export interface StudentEarlyWarningItem {
  warningId: number
  enrollmentId: number
  category: string
  subjectId: number
  subjectCode: string
  subjectName: string
  section: string
  schedule: string
  room: string | null
  facultyName: string
  issuedDate: string
  consecutiveAbsences: number
  totalAbsences: number
  absenceDates: string[]
  standing: StudentWarningStandingLabel
  warningStatus: StudentWarningStatusValue
  riskAssessment: StudentWarningRiskAssessment
  monitoring: StudentSafeMonitoringState
  triggeredAt: string
  resolvedAt: string | null
}

export interface StudentWarningSequenceItem {
  sessionId: number
  date: string
  status: string
  eventType: StudentSequenceEventType
  effectOnWarning: string
  excluded: boolean
  reason: string | null
}

export interface StudentWarningNextSteps {
  facultyName: string
  subjectCode: string
  subjectName: string
  nextScheduledDate: string | null
  schedule: string
  room: string | null
  primaryInstruction: string
  disputeNote: string
  recoveryRule: string
  monitoringNote: string | null
}

export interface StudentEarlyWarningDetailResponse {
  asOfDate: string
  generatedAt: string
  warning: StudentEarlyWarningItem
  sessionSequence: StudentWarningSequenceItem[]
  monitoringTimeline: StudentSafeMonitoringTimelineItem[]
  nextSteps: StudentWarningNextSteps
}

export interface StudentAdviserBanner {
  warningId: number
  headline: string
  message: string
  facultyName: string
  subjectCode: string
  subjectName: string
  standing: StudentWarningStandingLabel
  warningStatus: StudentWarningStatusValue
}

export interface StudentEarlyWarningsListResponse {
  asOfDate: string
  generatedAt: string
  countingRule: string
  student: {
    id: number
    fullName: string
    idNumber: string
    section: string | null
    activeWarningsCount: number
    viewOnly: true
  }
  filters: {
    subjectId: number | null
    status: string
    riskLevel: StudentWarningRiskLevelValue | null
  }
  adviserBanner: StudentAdviserBanner | null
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
  warnings: StudentEarlyWarningItem[]
  featuredDetail: {
    warningId: number
    sessionSequence: StudentWarningSequenceItem[]
    monitoringTimeline: StudentSafeMonitoringTimelineItem[]
    nextSteps: StudentWarningNextSteps
  } | null
}

// Student Action Center Response Interfaces
export type StudentExcuseStatusValue = 'pending' | 'approved' | 'rejected'

export interface StudentExcuseRequestItem {
  id: number
  attendanceRecordId: number
  subjectId: number
  subjectCode: string
  subjectName: string
  facultyName: string
  sessionDate: string
  attendanceStatus: string
  reason: string
  attachmentUrl: string | null
  status: StudentExcuseStatusValue
  displayStatus: 'Pending' | 'Approved' | 'Rejected'
  submittedAt: string
  reviewedAt: string | null
  reviewerName: string | null
  teacherResponse: string | null
}

export interface StudentAppointmentItem {
  id: number
  adviserId: number
  adviserName: string
  adviserRole: string
  earlyWarningId: number | null
  earlyWarningSubjectCode: string | null
  scheduledAt: string
  purpose: string
  notes: string | null
  status: string
  createdAt: string
  updatedAt: string
}

export interface StudentEligibleAttendanceItem {
  attendanceRecordId: number
  subjectId: number
  subjectCode: string
  subjectName: string
  facultyName: string
  sessionDate: string
  status: 'Absent' | 'Late'
  hasPendingExcuse: boolean
}

export interface StudentActionFacultyOption {
  facultyId: number
  fullName: string
  role: string
  subjects: string[]
}

export interface StudentActionOpenWarningOption {
  warningId: number
  subjectId: number
  subjectCode: string
  subjectName: string
  facultyId: number
  facultyName: string
  rangeLabel: string
  warningStatus: string
}

export interface StudentActionCenterResponse {
  summary: {
    totalSubmissions: number
    pendingCount: number
    approvedOrConfirmedCount: number
    closedCount: number
  }
  excuseRequests: StudentExcuseRequestItem[]
  appointments: StudentAppointmentItem[]
  eligibleAttendanceRecords: StudentEligibleAttendanceItem[]
  facultyContacts: StudentActionFacultyOption[]
  openWarnings: StudentActionOpenWarningOption[]
}

export interface StudentActionMutationResponse {
  success: true
  message: string
}
