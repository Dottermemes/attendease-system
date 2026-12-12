export interface TeachingLoadItem {
  id: number;
  code: string;
  name: string;
  section: string;
  schedule: string;
  room: string | null;
  enrolledCount: number;
}

export interface TeachingLoadResponse {
  teacher: {
    id: number;
    fullName: string;
    role: string;
  };
  academicTerm: {
    semester: string | null;
    academicYear: string | null;
  };
  summary: {
    totalSubjects: number;
    totalStudents: number;
    sections: string[];
  };
  subjects: TeachingLoadItem[];
}

export interface CancelledSessionItem {
  sessionId: number;
  date: string;
  reason: string | null;
}

export interface SubjectDetailsResponse {
  subject: {
    id: number;
    code: string;
    name: string;
    section: string;
    schedule: string;
    room: string | null;
    semester: string | null;
    academicYear: string | null;
    enrolledCount: number;
  };
  latestSessionDate: string | null;
  cancellations: {
    month: string;
    count: number;
    message: string;
    sessions: CancelledSessionItem[];
  };
}

export interface SubjectUpdateResponse {
  success: true;
  message: string;
  data: {
    id: number;
    code: string;
    name: string;
    section: string;
    schedule: string;
    room: string | null;
  };
}