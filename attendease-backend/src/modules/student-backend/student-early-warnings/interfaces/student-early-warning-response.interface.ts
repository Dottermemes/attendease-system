export type StudentWarningStatusValue =
  | 'active'
  | 'acknowledged'
  | 'monitoring'
  | 'escalated'
  | 'resolved';

export type StudentWarningRiskLevelValue = 'low' | 'moderate' | 'high';

export type StudentWarningStandingLabel =
  | 'Early sign'
  | 'At risk'
  | 'Critical'
  | 'Under monitoring'
  | 'Resolved';

export type StudentSequenceEventType =
  | 'present'
  | 'late'
  | 'absent'
  | 'excused'
  | 'no_class';

export interface StudentWarningRiskAssessment {
  level: StudentWarningRiskLevelValue;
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

export interface StudentSafeMonitoringState {
  acknowledgedAt: string | null;
  monitoringStartedAt: string | null;
  nextReviewDate: string | null;
  recoveryStreak: number;
  resolutionNotes: string | null;
}

export interface StudentSafeMonitoringTimelineItem {
  logId: number;
  warningId: number;
  actionTaken: string;
  monitoredByName: string;
  createdAt: string;
}

export interface StudentEarlyWarningItem {
  warningId: number;
  enrollmentId: number;
  category: string;
  subjectId: number;
  subjectCode: string;
  subjectName: string;
  section: string;
  schedule: string;
  room: string | null;
  facultyName: string;
  issuedDate: string;
  consecutiveAbsences: number;
  totalAbsences: number;
  absenceDates: string[];
  standing: StudentWarningStandingLabel;
  warningStatus: StudentWarningStatusValue;
  riskAssessment: StudentWarningRiskAssessment;
  monitoring: StudentSafeMonitoringState;
  triggeredAt: string;
  resolvedAt: string | null;
}

export interface StudentWarningSequenceItem {
  sessionId: number;
  date: string;
  status: string;
  eventType: StudentSequenceEventType;
  effectOnWarning: string;
  excluded: boolean;
  reason: string | null;
}

export interface StudentWarningNextSteps {
  facultyName: string;
  subjectCode: string;
  subjectName: string;
  nextScheduledDate: string | null;
  schedule: string;
  room: string | null;
  primaryInstruction: string;
  disputeNote: string;
  recoveryRule: string;
  monitoringNote: string | null;
}

export interface StudentEarlyWarningDetailResponse {
  asOfDate: string;
  generatedAt: string;
  warning: StudentEarlyWarningItem;
  sessionSequence: StudentWarningSequenceItem[];
  monitoringTimeline: StudentSafeMonitoringTimelineItem[];
  nextSteps: StudentWarningNextSteps;
}

export interface StudentAdviserBanner {
  warningId: number;
  headline: string;
  message: string;
  facultyName: string;
  subjectCode: string;
  subjectName: string;
  standing: StudentWarningStandingLabel;
  warningStatus: StudentWarningStatusValue;
}

export interface StudentEarlyWarningsListResponse {
  asOfDate: string;
  generatedAt: string;
  countingRule: string;
  student: {
    id: number;
    fullName: string;
    idNumber: string;
    section: string | null;
    activeWarningsCount: number;
    viewOnly: true;
  };
  filters: {
    subjectId: number | null;
    status: string;
    riskLevel: StudentWarningRiskLevelValue | null;
  };
  adviserBanner: StudentAdviserBanner | null;
  summary: {
    activeWarnings: number;
    filteredWarnings: number;
    byStatus: {
      active: number;
      acknowledged: number;
      monitoring: number;
      escalated: number;
    };
    byRiskLevel: {
      low: number;
      moderate: number;
      high: number;
    };
  };
  warnings: StudentEarlyWarningItem[];
  featuredDetail: {
    warningId: number;
    sessionSequence: StudentWarningSequenceItem[];
    monitoringTimeline: StudentSafeMonitoringTimelineItem[];
    nextSteps: StudentWarningNextSteps;
  } | null;
}