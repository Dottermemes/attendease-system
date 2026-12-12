export type StudentCalendarEventType =
  | 'present'
  | 'absent'
  | 'late'
  | 'excused'
  | 'no_class'
  | 'not_recorded';

export type StudentCalendarDisplayStatus =
  | 'Present'
  | 'Absent'
  | 'Late'
  | 'Excused'
  | 'No Class'
  | 'Not Recorded';

export type StudentCalendarStandingLabel =
  | 'Good standing'
  | 'Early sign'
  | 'At risk'
  | 'Critical'
  | 'Under monitoring';

export type StudentCalendarRiskLevel = 'none' | 'low' | 'moderate' | 'high';

export type StudentCalendarOpenWarningStatus =
  | 'active'
  | 'acknowledged'
  | 'monitoring'
  | 'escalated';

export interface StudentCalendarSubjectItem {
  id: number;
  code: string;
  name: string;
  section: string;
  schedule: string;
  room: string | null;
  facultyName: string;
}

export interface StudentCalendarEntry {
  date: string;
  dayOfMonth: number;
  sessionId: number | null;
  attendanceId: number | null;
  status: StudentCalendarDisplayStatus;
  eventType: StudentCalendarEventType;
  label: string | null;
  isExcludedFromTotals: boolean;
  isToday: boolean;
  isMonitoringReviewDate: boolean;
  source: 'recorded' | 'session' | 'schedule';
}

export interface StudentCalendarNoClassNotice {
  sessionId: number;
  date: string;
  subjectCode: string;
  reason: string | null;
  message: string;
}

export interface StudentCalendarRiskSummary {
  level: StudentCalendarRiskLevel;
  rangeLabel: string;
  basis: string;
  consecutiveAbsences: number;
  totalAbsences: number;
  lateCount: number;
  heldSessionsCount: number;
  absenceRatePercent: number;
  firstAbsenceDate: string | null;
  latestAbsenceDate: string | null;
  absenceDates: string[];
  evaluatedAsOf: string;
}

export interface StudentCalendarMonitoringSummary {
  warningId: number;
  warningStatus: StudentCalendarOpenWarningStatus;
  monitoringStartedAt: string | null;
  nextReviewDate: string | null;
  recoveryStreak: number;
  latestActionTaken: string | null;
  latestActionAt: string | null;
}

export interface StudentCalendarSessionsResponse {
  asOfDate: string;
  todayDate: string;
  generatedAt: string;
  student: {
    id: number;
    fullName: string;
    idNumber: string;
    section: string | null;
    activeWarningsCount: number;
    viewOnly: true;
  };
  subject: StudentCalendarSubjectItem;
  period: {
    month: string;
    previousMonth: string;
    nextMonth: string;
    scheduledWeekdays: string[];
  };
  entries: StudentCalendarEntry[];
  noClassNotices: StudentCalendarNoClassNotice[];
  summary: {
    recordedSessions: number;
    present: number;
    absent: number;
    late: number;
    excused: number;
    noClass: number;
    notRecorded: number;
    attendanceRatePercent: number;
    recordedDateRange: {
      firstDate: string | null;
      lastDate: string | null;
    };
    upcomingNotRecordedDates: string[];
    upcomingNote: string | null;
    standing: StudentCalendarStandingLabel;
    riskAssessment: StudentCalendarRiskSummary;
    activeWarning: StudentCalendarMonitoringSummary | null;
  };
  legend: {
    note: string;
  };
}