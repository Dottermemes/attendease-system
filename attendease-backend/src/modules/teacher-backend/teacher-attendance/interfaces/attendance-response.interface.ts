export interface AttendanceSummary {
  present: number;
  absent: number;
  late: number;
  excused: number;
  total: number;
}

export interface AttendanceRegisterItem {
  attendanceId: number;
  studentId: number;
  studentNumber: string;
  studentName: string;
  classDate: string;
  status: string;
  remarks: string | null;
}

export interface PaginationMeta {
  currentPage: number;
  limit: number;
  totalRecords: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface AttendanceRegisterResponse {
  success: true;
  message: string;
  subject: {
    id: number;
    code: string;
    name: string;
    section: string;
    schedule: string;
    room: string | null;
  };
  classDate: string;
  sessionStatus: 'scheduled' | 'held' | 'no_class' | 'unscheduled';
  isLocked: boolean;
  summary: AttendanceSummary;
  records: AttendanceRegisterItem[];
  pagination: PaginationMeta;
}

export interface SingleAttendanceRecordResponse {
  attendanceId: number;
  studentId: number;
  studentNumber: string;
  studentName: string;
  subject: {
    id: number;
    code: string;
    name: string;
  };
  classDate: string;
  status: string;
  remarks: string | null;
  isLocked: boolean;
}

export interface AttendanceUpdateResponse {
  success: true;
  message: string;
  data: {
    attendanceId: number;
    studentId: number;
    studentName: string;
    studentNumber: string;
    classDate: string;
    status: string;
    earlyWarningTriggered: boolean;
  };
}

export interface BulkAttendanceUpdateResponse {
  success: true;
  message: string;
  data: {
    subjectId: number;
    classDate: string;
    updatedCount: number;
    records: Array<{
      attendanceId: number;
      studentId: number;
      studentName: string;
      studentNumber: string;
      status: string;
      earlyWarningTriggered: boolean;
    }>;
  };
}

export interface LockSessionResponse {
  success: true;
  message: string;
  data: {
    sessionId: number;
    subjectId: number;
    subjectCode: string;
    subjectName: string;
    classDate: string;
    sessionStatus: 'scheduled' | 'held' | 'no_class';
    isLocked: boolean;
    recordedCount: number;
  };
}