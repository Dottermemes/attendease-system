export type StudentStandingLabel =
  | 'Good standing'
  | 'Early sign'
  | 'At risk'
  | 'Critical'
  | 'Under monitoring';

export type StudentRiskLevelValue = 'none' | 'low' | 'moderate' | 'high';

export type StudentOpenWarningStatus =
  | 'active'
  | 'acknowledged'
  | 'monitoring'
  | 'escalated';

export interface StudentSafeMonitoringSummary {
  warningId: number;
  warningStatus: StudentOpenWarningStatus;
  monitoringStartedAt: string | null;
  nextReviewDate: string | null;
  recoveryStreak: number;
  latestActionTaken: string | null;
  latestActionAt: string | null;
}

export interface StudentDashboardRiskSummary {
  level: StudentRiskLevelValue;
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

export interface StudentDashboardWarningBanner {
  warningId: number;
  enrollmentId: number;
  subjectId: number;
  subjectCode: string;
  subjectName: string;
  facultyName: string;
  headline: string;
  message: string;
  standing: Exclude<StudentStandingLabel, 'Good standing'>;
  warningStatus: StudentOpenWarningStatus;
  absenceDates: string[];
  excludedNoClassDates: string[];
  riskAssessment: StudentDashboardRiskSummary;
  monitoring: StudentSafeMonitoringSummary;
  triggeredAt: string;
}

export interface StudentDashboardKpis {
  overallAttendancePercent: number;
  attendedSessions: number;
  recordedSessions: number;
  noClassSessions: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
  enrolledSubjectsCount: number;
}

export interface StudentSubjectOverviewItem {
  subjectId: number;
  code: string;
  name: string;
  section: string;
  facultyName: string;
  present: number;
  absent: number;
  late: number;
  excused: number;
  recordedSessions: number;
  noClassSessions: number;
  attendanceRatePercent: number;
  standing: StudentStandingLabel;
  riskAssessment: StudentDashboardRiskSummary;
  activeWarning: StudentSafeMonitoringSummary | null;
}

export interface StudentDashboardContact {
  facultyId: number;
  fullName: string;
  email: string;
  role: string;
  subjects: string[];
}

export interface StudentDashboardOverviewResponse {
  asOfDate: string;
  generatedAt: string;
  academicTerm: {
    semester: string | null;
    academicYear: string | null;
  };
  student: {
    id: number;
    fullName: string;
    idNumber: string;
    section: string | null;
    activeWarningsCount: number;
    viewOnly: true;
  };
  period: {
    month: string;
    firstRecordedDate: string | null;
    lastRecordedDate: string | null;
  };
  warningBanners: StudentDashboardWarningBanner[];
  kpis: StudentDashboardKpis;
  subjects: StudentSubjectOverviewItem[];
  guidance: {
    formula: string;
    aboutNote: string;
    contacts: StudentDashboardContact[];
  };
}
