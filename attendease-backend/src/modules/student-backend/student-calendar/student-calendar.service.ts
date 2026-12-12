import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AttendanceStatus,
  SessionStatus,
  WarningStatus,
} from '@prisma/client';
import {
  formatDateOnly,
  getCurrentManilaMonthString,
  getMonthDateRange,
  getTodayManilaDateString,
} from '../../../common/utils/date.util.js';
import { evaluateStudentRisk } from '../../../common/utils/early-warning-rules.util.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { StudentCalendarQueryDto } from './dto/student-calendar-query.dto.js';
import {
  StudentCalendarDisplayStatus,
  StudentCalendarEntry,
  StudentCalendarMonitoringSummary,
  StudentCalendarNoClassNotice,
  StudentCalendarOpenWarningStatus,
  StudentCalendarRiskLevel,
  StudentCalendarRiskSummary,
  StudentCalendarSessionsResponse,
  StudentCalendarStandingLabel,
  StudentCalendarSubjectItem,
} from './interfaces/student-calendar-response.interface.js';

const OPEN_WARNING_STATUSES: WarningStatus[] = [
  WarningStatus.active,
  WarningStatus.acknowledged,
  WarningStatus.monitoring,
  WarningStatus.escalated,
];

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const WEEKDAY_RULES: Array<{ dayIndex: number; label: string; pattern: RegExp }> =
  [
    { dayIndex: 1, label: 'Monday', pattern: /\bmon(?:day)?\b/i },
    { dayIndex: 2, label: 'Tuesday', pattern: /\btue(?:s(?:day)?)?\b/i },
    { dayIndex: 3, label: 'Wednesday', pattern: /\bwed(?:nesday)?\b/i },
    { dayIndex: 4, label: 'Thursday', pattern: /\bthu(?:r(?:s(?:day)?)?)?\b/i },
    { dayIndex: 5, label: 'Friday', pattern: /\bfri(?:day)?\b/i },
    { dayIndex: 6, label: 'Saturday', pattern: /\bsat(?:urday)?\b/i },
    { dayIndex: 0, label: 'Sunday', pattern: /\bsun(?:day)?\b/i },
  ];

@Injectable()
export class StudentCalendarService {
  constructor(private readonly prisma: PrismaService) {}

  private formatDisplayStatus(
    status: AttendanceStatus,
  ): Exclude<StudentCalendarDisplayStatus, 'No Class' | 'Not Recorded'> {
    switch (status) {
      case AttendanceStatus.present:
        return 'Present';
      case AttendanceStatus.absent:
        return 'Absent';
      case AttendanceStatus.late:
        return 'Late';
      case AttendanceStatus.excused:
        return 'Excused';
    }
  }

  private toOpenWarningStatus(
    status: WarningStatus,
  ): StudentCalendarOpenWarningStatus {
    switch (status) {
      case WarningStatus.acknowledged:
        return 'acknowledged';
      case WarningStatus.monitoring:
        return 'monitoring';
      case WarningStatus.escalated:
        return 'escalated';
      default:
        return 'active';
    }
  }

  private resolveStanding(
    openStatus: StudentCalendarOpenWarningStatus | null,
    riskLevel: StudentCalendarRiskLevel,
  ): StudentCalendarStandingLabel {
    if (openStatus === 'escalated' || riskLevel === 'high') {
      return 'Critical';
    }
    if (openStatus === 'monitoring') {
      return 'Under monitoring';
    }
    if (openStatus !== null) {
      return riskLevel === 'low' ? 'Early sign' : 'At risk';
    }
    if (riskLevel === 'moderate') return 'At risk';
    if (riskLevel === 'low') return 'Early sign';
    return 'Good standing';
  }

  private parseScheduledWeekdays(schedule: string): {
    dayIndices: Set<number>;
    labels: string[];
  } {
    const dayIndices = new Set<number>();
    const labels: string[] = [];

    for (const rule of WEEKDAY_RULES) {
      if (rule.pattern.test(schedule)) {
        dayIndices.add(rule.dayIndex);
        labels.push(rule.label);
      }
    }

    return { dayIndices, labels };
  }

  private getAdjacentMonths(monthStr: string): {
    previousMonth: string;
    nextMonth: string;
  } {
    const [year, month] = monthStr.split('-').map(Number);

    const prevYear = month === 1 ? year - 1 : year;
    const prevMonth = month === 1 ? 12 : month - 1;

    const nextYear = month === 12 ? year + 1 : year;
    const nextMonth = month === 12 ? 1 : month + 1;

    return {
      previousMonth: `${prevYear}-${String(prevMonth).padStart(2, '0')}`,
      nextMonth: `${nextYear}-${String(nextMonth).padStart(2, '0')}`,
    };
  }

  private buildUpcomingNote(upcomingDates: string[]): string | null {
    if (upcomingDates.length === 0) {
      return null;
    }

    const [, monthPart] = upcomingDates[0].split('-');
    const shortMonth = SHORT_MONTHS[Number(monthPart) - 1] ?? monthPart;
    const dayTokens = upcomingDates.map((d) => String(Number(d.split('-')[2])));

    if (dayTokens.length === 1) {
      return `${dayTokens[0]} ${shortMonth} is an upcoming scheduled session. Not Recorded dates do not affect your totals.`;
    }

    const formattedDays = `${dayTokens.slice(0, -1).join(', ')} and ${dayTokens[dayTokens.length - 1]}`;
    return `${formattedDays} ${shortMonth} are upcoming scheduled sessions. Not Recorded dates do not affect your totals.`;
  }

  private async getFacultyNameMap(facultyIds: number[]) {
    const uniqueIds = [...new Set(facultyIds)];
    if (uniqueIds.length === 0) {
      return new Map<number, string>();
    }

    const facultyUsers = await this.prisma.user.findMany({
      where: { id: { in: uniqueIds } },
      select: { id: true, fullName: true },
    });

    return new Map<number, string>(
      facultyUsers.map((user) => [user.id, user.fullName]),
    );
  }

  async getEnrolledSubjects(
    studentId: number,
  ): Promise<StudentCalendarSubjectItem[]> {
    const enrollments = await this.prisma.enrollment.findMany({
      where: { studentId },
      include: {
        subject: {
          select: {
            id: true,
            subjectCode: true,
            subjectName: true,
            section: true,
            schedule: true,
            room: true,
            facultyId: true,
          },
        },
      },
      orderBy: {
        subject: { subjectCode: 'asc' },
      },
    });

    const facultyNameById = await this.getFacultyNameMap(
      enrollments.map((e) => e.subject.facultyId),
    );

    return enrollments.map((enrollment) => ({
      id: enrollment.subject.id,
      code: enrollment.subject.subjectCode,
      name: enrollment.subject.subjectName,
      section: enrollment.subject.section,
      schedule: enrollment.subject.schedule,
      room: enrollment.subject.room,
      facultyName:
        facultyNameById.get(enrollment.subject.facultyId) ?? 'Assigned Faculty',
    }));
  }

  async getCalendarSessions(
    studentId: number,
    query: StudentCalendarQueryDto,
  ): Promise<StudentCalendarSessionsResponse> {
    const student = await this.prisma.user.findUnique({
      where: { id: studentId },
      select: { id: true, fullName: true, idNumber: true },
    });

    if (!student) {
      throw new NotFoundException('Student account was not found.');
    }

    const allEnrollments = await this.prisma.enrollment.findMany({
      where: { studentId },
      include: {
        subject: {
          select: {
            id: true,
            subjectCode: true,
            subjectName: true,
            section: true,
            schedule: true,
            room: true,
            facultyId: true,
          },
        },
      },
      orderBy: {
        subject: { subjectCode: 'asc' },
      },
    });

    if (allEnrollments.length === 0) {
      throw new NotFoundException(
        'No enrolled subjects were found for your account.',
      );
    }

    let selectedEnrollment = allEnrollments[0];
    if (query.subjectId !== undefined) {
      const matched = allEnrollments.find(
        (enrollment) => enrollment.subjectId === query.subjectId,
      );

      if (!matched) {
        const subjectExists = await this.prisma.subject.findUnique({
          where: { id: query.subjectId },
          select: { id: true },
        });

        if (!subjectExists) {
          throw new NotFoundException('Selected subject was not found.');
        }

        throw new ForbiddenException(
          'You are not enrolled in the selected subject.',
        );
      }

      selectedEnrollment = matched;
    }

    const targetMonth = query.month ?? getCurrentManilaMonthString();
    const { start, end } = getMonthDateRange(targetMonth);
    const { previousMonth, nextMonth } = this.getAdjacentMonths(targetMonth);
    const todayDate = getTodayManilaDateString();
    const currentMonth = getCurrentManilaMonthString();

    const allEnrollmentIds = allEnrollments.map((e) => e.id);
    const subject = selectedEnrollment.subject;

    const [
      facultyNameById,
      activeWarningsCount,
      monthlySessions,
      fullSubjectAttendance,
      openWarning,
    ] = await Promise.all([
      this.getFacultyNameMap([subject.facultyId]),
      this.prisma.earlyWarning.count({
        where: {
          enrollmentId: { in: allEnrollmentIds },
          warningStatus: { in: OPEN_WARNING_STATUSES },
        },
      }),
      this.prisma.classSession.findMany({
        where: {
          subjectId: subject.id,
          sessionDate: { gte: start, lt: end },
        },
        include: {
          attendanceRecords: {
            where: { enrollmentId: selectedEnrollment.id },
            take: 1,
          },
        },
        orderBy: { sessionDate: 'asc' },
      }),
      this.prisma.attendanceRecord.findMany({
        where: { enrollmentId: selectedEnrollment.id },
        include: {
          session: {
            select: { sessionDate: true, status: true },
          },
        },
        orderBy: {
          session: { sessionDate: 'asc' },
        },
      }),
      this.prisma.earlyWarning.findFirst({
        where: {
          enrollmentId: selectedEnrollment.id,
          warningStatus: { in: OPEN_WARNING_STATUSES },
        },
        include: {
          monitoringLogs: {
            select: { actionTaken: true, createdAt: true },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
        orderBy: { triggeredAt: 'desc' },
      }),
    ]);

    const facultyName =
      facultyNameById.get(subject.facultyId) ?? 'Assigned Faculty';

    const { dayIndices: scheduledDayIndices, labels: scheduledWeekdays } =
      this.parseScheduledWeekdays(subject.schedule);

    const sessionByDate = new Map(
      monthlySessions.map((session) => [
        formatDateOnly(session.sessionDate),
        session,
      ]),
    );

    const nextReviewDateStr = openWarning?.nextReviewDate
      ? formatDateOnly(openWarning.nextReviewDate)
      : null;

    const [yearNum, monthNum] = targetMonth.split('-').map(Number);
    const daysInMonth = new Date(Date.UTC(yearNum, monthNum, 0)).getUTCDate();

    const entries: StudentCalendarEntry[] = [];
    const noClassNotices: StudentCalendarNoClassNotice[] = [];

    let present = 0;
    let absent = 0;
    let late = 0;
    let excused = 0;
    let noClass = 0;
    let notRecorded = 0;
    let firstRecordedDate: string | null = null;
    let lastRecordedDate: string | null = null;

    for (let day = 1; day <= daysInMonth; day++) {
      const currentDate = new Date(Date.UTC(yearNum, monthNum - 1, day));
      const isoDate = formatDateOnly(currentDate);
      const dayOfWeek = currentDate.getUTCDay();
      const isToday = isoDate === todayDate;
      const isMonitoringReviewDate =
        nextReviewDateStr !== null && isoDate === nextReviewDateStr;

      const session = sessionByDate.get(isoDate);

      if (session) {
        if (session.status === SessionStatus.no_class) {
          noClass++;
          const reason = session.cancellationReason?.trim() || null;

          entries.push({
            date: isoDate,
            dayOfMonth: day,
            sessionId: session.id,
            attendanceId: null,
            status: 'No Class',
            eventType: 'no_class',
            label: reason,
            isExcludedFromTotals: true,
            isToday,
            isMonitoringReviewDate,
            source: 'session',
          });

          noClassNotices.push({
            sessionId: session.id,
            date: isoDate,
            subjectCode: subject.subjectCode,
            reason,
            message: reason
              ? `${subject.subjectCode} · ${reason}. This date is not an absence and is excluded from your attendance percentage and warning sequence.`
              : `${subject.subjectCode} · No Class. This date is not an absence and is excluded from your attendance percentage and warning sequence.`,
          });
          continue;
        }

        const record = session.attendanceRecords[0];
        if (record) {
          if (record.status === AttendanceStatus.present) present++;
          else if (record.status === AttendanceStatus.absent) absent++;
          else if (record.status === AttendanceStatus.late) late++;
          else if (record.status === AttendanceStatus.excused) excused++;

          if (!firstRecordedDate) firstRecordedDate = isoDate;
          lastRecordedDate = isoDate;

          entries.push({
            date: isoDate,
            dayOfMonth: day,
            sessionId: session.id,
            attendanceId: record.id,
            status: this.formatDisplayStatus(record.status),
            eventType: record.status,
            label: record.remarks?.trim() || null,
            isExcludedFromTotals: false,
            isToday,
            isMonitoringReviewDate,
            source: 'recorded',
          });
          continue;
        }

        notRecorded++;
        entries.push({
          date: isoDate,
          dayOfMonth: day,
          sessionId: session.id,
          attendanceId: null,
          status: 'Not Recorded',
          eventType: 'not_recorded',
          label: null,
          isExcludedFromTotals: true,
          isToday,
          isMonitoringReviewDate,
          source: 'session',
        });
        continue;
      }

      if (scheduledDayIndices.has(dayOfWeek)) {
        notRecorded++;
        entries.push({
          date: isoDate,
          dayOfMonth: day,
          sessionId: null,
          attendanceId: null,
          status: 'Not Recorded',
          eventType: 'not_recorded',
          label: null,
          isExcludedFromTotals: true,
          isToday,
          isMonitoringReviewDate,
          source: 'schedule',
        });
      }
    }

    const recordedSessions = present + absent + late + excused;
    const attendanceRatePercent =
      recordedSessions > 0
        ? Number((((present + late) / recordedSessions) * 100).toFixed(1))
        : 0;

    const upcomingNotRecordedDates = entries
      .filter((entry) => {
        if (entry.eventType !== 'not_recorded') return false;
        if (targetMonth === currentMonth) {
          return entry.date >= todayDate;
        }
        if (lastRecordedDate) {
          return entry.date > lastRecordedDate;
        }
        return true;
      })
      .map((entry) => entry.date);

    const liveAssessment = evaluateStudentRisk(
      fullSubjectAttendance.map((rec) => ({
        status: rec.status,
        sessionDate: rec.session.sessionDate,
        sessionStatus: rec.session.status,
      })),
    );

    const openStatus = openWarning
      ? this.toOpenWarningStatus(openWarning.warningStatus)
      : null;

    const preserveStoredTier =
      openWarning !== null &&
      (openStatus === 'escalated' || liveAssessment.level === 'none');

    const effectiveLevel: StudentCalendarRiskLevel =
      preserveStoredTier && openWarning
        ? openWarning.riskLevel
        : liveAssessment.level;

    const effectiveRangeLabel =
      preserveStoredTier && openWarning
        ? openWarning.rangeLabel
        : liveAssessment.rangeLabel;

    const riskAssessment: StudentCalendarRiskSummary = {
      level: effectiveLevel,
      rangeLabel: effectiveRangeLabel,
      basis: openWarning?.triggerBasis ?? liveAssessment.basis,
      consecutiveAbsences:
        liveAssessment.consecutiveAbsences > 0
          ? liveAssessment.consecutiveAbsences
          : (openWarning?.consecutiveAbsences ?? 0),
      totalAbsences:
        liveAssessment.totalAbsences > 0
          ? liveAssessment.totalAbsences
          : (openWarning?.absenceCount ?? 0),
      lateCount: liveAssessment.lateCount,
      heldSessionsCount: liveAssessment.heldSessionsCount,
      absenceRatePercent: liveAssessment.absenceRatePercent,
      firstAbsenceDate: liveAssessment.firstAbsenceDate,
      latestAbsenceDate: liveAssessment.latestAbsenceDate,
      absenceDates: liveAssessment.absenceDates,
      evaluatedAsOf: liveAssessment.evaluatedAsOf,
    };

    const activeWarning: StudentCalendarMonitoringSummary | null =
      openWarning && openStatus
        ? {
            warningId: openWarning.id,
            warningStatus: openStatus,
            monitoringStartedAt: openWarning.monitoringStartedAt
              ? openWarning.monitoringStartedAt.toISOString()
              : null,
            nextReviewDate: nextReviewDateStr,
            recoveryStreak: Math.max(
              openWarning.recoveryStreak,
              liveAssessment.recoveryStreak,
            ),
            latestActionTaken:
              openWarning.monitoringLogs[0]?.actionTaken ?? null,
            latestActionAt: openWarning.monitoringLogs[0]?.createdAt
              ? openWarning.monitoringLogs[0].createdAt.toISOString()
              : null,
          }
        : null;

    return {
      asOfDate: todayDate,
      todayDate,
      generatedAt: new Date().toISOString(),
      student: {
        id: student.id,
        fullName: student.fullName,
        idNumber: student.idNumber,
        section: allEnrollments[0]?.subject.section ?? null,
        activeWarningsCount,
        viewOnly: true,
      },
      subject: {
        id: subject.id,
        code: subject.subjectCode,
        name: subject.subjectName,
        section: subject.section,
        schedule: subject.schedule,
        room: subject.room,
        facultyName,
      },
      period: {
        month: targetMonth,
        previousMonth,
        nextMonth,
        scheduledWeekdays,
      },
      entries,
      noClassNotices,
      summary: {
        recordedSessions,
        present,
        absent,
        late,
        excused,
        noClass,
        notRecorded,
        attendanceRatePercent,
        recordedDateRange: {
          firstDate: firstRecordedDate,
          lastDate: lastRecordedDate,
        },
        upcomingNotRecordedDates,
        upcomingNote: this.buildUpcomingNote(upcomingNotRecordedDates),
        standing: this.resolveStanding(openStatus, effectiveLevel),
        riskAssessment,
        activeWarning,
      },
      legend: {
        note: `Blank dates have no scheduled ${subject.subjectCode} session. No Class is a cancelled session; Not Recorded is a scheduled session without a record.`,
      },
    };
  }
}