export type CalendarDisplayStatus = 'recorded' | 'not_recorded' | 'no_class';

export interface CalendarSessionItem {
  sessionId: number;
  date: string;
  startTime: string | null;
  endTime: string | null;
  sessionStatus: 'scheduled' | 'held' | 'no_class';
  displayStatus: CalendarDisplayStatus;
  recordedCount: number;
  cancellationReason: string | null;
  isLocked: boolean;
}

export interface CancelledClassItem {
  sessionId: number;
  date: string;
  subjectId: number;
  subjectCode: string;
  subjectName: string;
  reason: string | null;
  status: 'No Class';
  isLocked: boolean;
}

export interface CalendarSessionsResponse {
  subject: {
    id: number;
    code: string;
    name: string;
    section: string;
    schedule: string;
    room: string | null;
  };
  month: string;
  summary: {
    totalSessions: number;
    recordedSessions: number;
    notRecordedSessions: number;
    cancelledSessions: number;
  };
  sessions: CalendarSessionItem[];
  cancelledClasses: CancelledClassItem[];
}

export interface CancelledClassesResponse {
  month: string;
  subjectId: number | null;
  totalCancelled: number;
  cancelledClasses: CancelledClassItem[];
}

export interface MarkNoClassResponse {
  success: true;
  message: string;
  data: {
    sessionId: number;
    subjectId: number;
    subjectCode: string;
    subjectName: string;
    date: string;
    status: 'No Class';
    reason: string;
    existingRecordsCount: number;
    earlyWarningsSynced: boolean;
  };
}

export interface RestoreSessionResponse {
  success: true;
  message: string;
  data: {
    sessionId: number;
    subjectId: number;
    subjectCode: string;
    subjectName: string;
    date: string;
    sessionStatus: 'scheduled' | 'held';
    displayStatus: 'recorded' | 'not_recorded';
    recordedCount: number;
    earlyWarningsSynced: boolean;
  };
}