export interface DashboardOverviewResponse {
  date: string;
  classOverview: {
    totalStudents: number;
    totalSubjects: number;
  };
  attendanceSummary: {
    present: number;
    absent: number;
    late: number;
    excused: number;
    totalRecords: number;
  };
  earlyWarnings: {
    total: number;
  };
}

export interface AssignedSubjectItem {
  id: number;
  code: string;
  name: string;
  section: string;
  schedule: string;
  room: string | null;
  semester: string | null;
  academicYear: string | null;
  studentCount: number;
}

export interface SubjectStudentItem {
  studentId: number;
  enrollmentId: number;
  studentNumber: string;
  studentName: string;
  section: string;
  semester: string;
  academicYear: string;
}

export interface ClassStatusResponse {
  subjectId: number;
  date: string;
  canRecord: boolean;
  sessionId: number | null;
  sessionStatus: 'scheduled' | 'held' | 'no_class' | 'unscheduled';
  isLocked: boolean;
  reason: string | null;
  message: string;
}

export interface EarlyWarningItem {
  warningId: number | null;
  category: string;
  studentId: number;
  studentNumber: string;
  studentName: string;
  subjectId: number;
  subjectCode: string;
  subjectName: string;
  consecutiveAbsences: number;
  absenceDates: string[];
  status: 'AT_RISK';
  warningStatus: string;
}

export interface AttendanceSubmissionResponse {
  success: true;
  message: string;
  data: {
    attendanceRecordId: number;
    studentId: number;
    studentName: string;
    subject: string;
    date: string;
    status: string;
    earlyWarningTriggered: boolean;
  };
}