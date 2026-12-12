export type WarningStatusValue =
  | 'active'
  | 'acknowledged'
  | 'monitoring'
  | 'escalated'
  | 'resolved';

export type WarningRiskLevelValue = 'low' | 'moderate' | 'high';

export interface WarningRiskAssessment {
  level: WarningRiskLevelValue;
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

export interface WarningMonitoringSummary {
  acknowledgedBy: number | null;
  acknowledgedAt: string | null;
  verificationNotes: string | null;
  monitoringStartedAt: string | null;
  nextReviewDate: string | null;
  recoveryStreak: number;
  resolutionNotes: string | null;
}

export interface MonitoringLogItem {
  logId: number;
  warningId: number;
  monitoredBy: {
    id: number;
    fullName: string;
  };
  actionTaken: string;
  notes: string | null;
  createdAt: string;
}

export interface EarlyWarningRegisterItem {
  warningId: number;
  enrollmentId: number;
  category: string;
  studentId: number;
  studentNumber: string;
  studentName: string;
  subjectId: number;
  subjectCode: string;
  subjectName: string;
  section: string;
  consecutiveAbsences: number;
  totalAbsences: number;
  absenceDates: string[];
  standing:
    | 'Early sign'
    | 'At risk'
    | 'Critical'
    | 'Under monitoring'
    | 'Resolved';
  warningStatus: WarningStatusValue;
  riskAssessment: WarningRiskAssessment;
  monitoring: WarningMonitoringSummary;
  triggeredAt: string;
  resolvedAt: string | null;
}

export interface SubjectWithoutWarningItem {
  id: number;
  code: string;
  name: string;
}

export interface EarlyWarningRegisterResponse {
  asOfDate: string;
  countingRule: string;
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
  warnings: EarlyWarningRegisterItem[];
  subjectsWithoutWarnings: SubjectWithoutWarningItem[];
}

export type SessionSequenceEventType =
  | 'present'
  | 'late'
  | 'absent'
  | 'excused'
  | 'no_class';

export interface SessionSequenceItem {
  sessionId: number;
  date: string;
  status: string;
  eventType: SessionSequenceEventType;
  label: string;
  excluded: boolean;
  reason: string | null;
}

export interface EarlyWarningDetailResponse {
  warning: EarlyWarningRegisterItem;
  sessionSequence: SessionSequenceItem[];
  monitoringLogs: MonitoringLogItem[];
}

export interface UpdateWarningStatusResponse {
  success: true;
  message: string;
  data: {
    warningId: number;
    studentId: number;
    studentName: string;
    subjectCode: string;
    warningStatus: WarningStatusValue;
    riskLevel: WarningRiskLevelValue;
    rangeLabel: string;
    nextReviewDate: string | null;
    resolvedAt: string | null;
  };
}

export interface CreateMonitoringLogResponse {
  success: true;
  message: string;
  data: {
    log: MonitoringLogItem;
    warningStatus: WarningStatusValue;
    nextReviewDate: string | null;
  };
}