export type DerivedConcernPriority = 'Low' | 'Medium' | 'High';

export interface TeacherExcuseRequestItem {
  id: number;
  attendanceRecordId: number;
  studentId: number;
  studentNumber: string;
  studentName: string;
  subjectId: number;
  subjectCode: string;
  subjectName: string;
  sessionDate: string;
  attendanceStatus: string;
  isSessionLocked: boolean;
  reason: string;
  attachmentUrl: string | null;
  status: 'pending' | 'approved' | 'rejected';
  displayStatus: 'Pending' | 'Approved' | 'Rejected';
  priority: DerivedConcernPriority;
  submittedAt: string;
  reviewedAt: string | null;
  reviewerName: string | null;
  teacherResponse: string | null;
}

export interface TeacherAppointmentItem {
  id: number;
  studentId: number;
  studentNumber: string;
  studentName: string;
  earlyWarningId: number | null;
  earlyWarningSubjectCode: string | null;
  earlyWarningSubjectName: string | null;
  scheduledAt: string;
  purpose: string;
  notes: string | null;
  status: string;
  priority: DerivedConcernPriority;
  createdAt: string;
  updatedAt: string;
}

export interface TeacherConcernsResponse {
  summary: {
    totalItems: number;
    pendingExcuses: number;
    pendingAppointments: number;
    completedItems: number;
  };
  excuseRequests: TeacherExcuseRequestItem[];
  appointments: TeacherAppointmentItem[];
}
