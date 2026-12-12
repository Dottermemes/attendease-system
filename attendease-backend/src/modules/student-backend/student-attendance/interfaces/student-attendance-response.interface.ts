export type StudentAttendanceEventType =
  | 'present'
  | 'absent'
  | 'late'
  | 'excused'
  | 'no_class';

export type StudentAttendanceDisplayStatus =
  | 'Present'
  | 'Absent'
  | 'Late'
  | 'Excused'
  | 'No Class';

export type StudentAttendanceRiskLevel = 'low' | 'moderate' | 'high';

export type StudentAttendanceWarningStatus =
  | 'active'
  | 'acknowledged'
  | 'monitoring'
  | 'escalated'
  | 'resolved';

export interface StudentEnrolledSubjectItem {
  id: number;
  code: string;
  name: string;
  section: string;
  schedule: string;
  room: string | null;
  facultyName: string;
}

export interface StudentAttendanceEntry {
  sessionId: number;
  attendanceId: number | null;
  date: string;
  subjectId: number;
  subjectCode: string;
  subjectName: string;
  status: StudentAttendanceDisplayStatus;
  eventType: StudentAttendanceEventType;
  notes: string | null;
  isEarlyWarningTrigger: boolean;
  riskLevel: StudentAttendanceRiskLevel | null;
  rangeLabel: string | null;
  warningStatus: StudentAttendanceWarningStatus | null;
}

export interface StudentAttendanceSummary {
  recordedSessions: number;
  noClassSessions: number;
  totalEntries: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
  attendanceRatePercent: number;
}

export interface StudentAttendancePagination {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  showingFrom: number;
  showingTo: number;
  hasPrevious: boolean;
  hasNext: boolean;
}

export interface StudentFacultyContact {
  facultyId: number;
  fullName: string;
  subjects: string[];
}

export interface StudentAttendanceRecordsResponse {
  asOfDate: string;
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
    month: string;
  };
  summary: StudentAttendanceSummary;
  dateRange: {
    firstEntryDate: string | null;
    lastEntryDate: string | null;
  };
  pagination: StudentAttendancePagination;
  entries: StudentAttendanceEntry[];
  guidance: {
    formula: string;
    note: string;
    contacts: StudentFacultyContact[];
  };
}