export type StudentExcuseStatusValue = 'pending' | 'approved' | 'rejected';

export interface StudentExcuseRequestItem {
  id: number;
  attendanceRecordId: number;
  subjectId: number;
  subjectCode: string;
  subjectName: string;
  facultyName: string;
  sessionDate: string;
  attendanceStatus: string;
  reason: string;
  attachmentUrl: string | null;
  status: StudentExcuseStatusValue;
  displayStatus: 'Pending' | 'Approved' | 'Rejected';
  submittedAt: string;
  reviewedAt: string | null;
  reviewerName: string | null;
  teacherResponse: string | null;
}

export interface StudentAppointmentItem {
  id: number;
  adviserId: number;
  adviserName: string;
  adviserRole: string;
  earlyWarningId: number | null;
  earlyWarningSubjectCode: string | null;
  scheduledAt: string;
  purpose: string;
  notes: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudentEligibleAttendanceItem {
  attendanceRecordId: number;
  subjectId: number;
  subjectCode: string;
  subjectName: string;
  facultyName: string;
  sessionDate: string;
  status: 'Absent' | 'Late';
  hasPendingExcuse: boolean;
}

export interface StudentActionFacultyOption {
  facultyId: number;
  fullName: string;
  role: string;
  subjects: string[];
}

export interface StudentActionOpenWarningOption {
  warningId: number;
  subjectId: number;
  subjectCode: string;
  subjectName: string;
  facultyId: number;
  facultyName: string;
  rangeLabel: string;
  warningStatus: string;
}

export interface StudentActionCenterResponse {
  summary: {
    totalSubmissions: number;
    pendingCount: number;
    approvedOrConfirmedCount: number;
    closedCount: number;
  };
  excuseRequests: StudentExcuseRequestItem[];
  appointments: StudentAppointmentItem[];
  eligibleAttendanceRecords: StudentEligibleAttendanceItem[];
  facultyContacts: StudentActionFacultyOption[];
  openWarnings: StudentActionOpenWarningOption[];
}
