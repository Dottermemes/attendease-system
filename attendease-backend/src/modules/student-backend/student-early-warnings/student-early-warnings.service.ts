import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AttendanceStatus,
  Prisma,
  SessionStatus,
  WarningRiskLevel,
  WarningStatus,
} from '@prisma/client';
import {
  formatDateOnly,
  getTodayManilaDateString,
  parseStrictDateOnly,
} from '../../../common/utils/date.util.js';
import { evaluateStudentRisk } from '../../../common/utils/early-warning-rules.util.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { StudentEarlyWarningQueryDto } from './dto/student-early-warning-query.dto.js';
import {
  StudentAdviserBanner,
  StudentEarlyWarningDetailResponse,
  StudentEarlyWarningItem,
  StudentEarlyWarningsListResponse,
  StudentSafeMonitoringTimelineItem,
  StudentWarningNextSteps,
  StudentWarningRiskLevelValue,
  StudentWarningSequenceItem,
  StudentWarningStandingLabel,
} from './interfaces/student-early-warning-response.interface.js';

const OPEN_WARNING_STATUSES: WarningStatus[] = [
  WarningStatus.active,
  WarningStatus.acknowledged,
  WarningStatus.monitoring,
  WarningStatus.escalated,
];

const COUNTING_RULE_TEXT =
  'Only recorded held sessions in the same subject are evaluated (No Class and Not Recorded dates are excluded). Tiered labels: Early Sign (2 non-consecutive absences or 3+ lates), At Risk (2 consecutive absences or 10%–19% absence rate), Critical (3+ consecutive absences, >=20% absence rate, or relapse during monitoring).';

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

const WEEKDAY_RULES: Array<{ dayIndex: number; pattern: RegExp }> = [
  { dayIndex: 1, pattern: /\bmon(?:day)?\b/i },
  { dayIndex: 2, pattern: /\btue(?:s(?:day)?)?\b/i },
  { dayIndex: 3, pattern: /\bwed(?:nesday)?\b/i },
  { dayIndex: 4, pattern: /\bthu(?:r(?:s(?:day)?)?)?\b/i },
  { dayIndex: 5, pattern: /\bfri(?:day)?\b/i },
  { dayIndex: 6, pattern: /\bsat(?:urday)?\b/i },
  { dayIndex: 0, pattern: /\bsun(?:day)?\b/i },
];

type WarningWithRelations = Prisma.EarlyWarningGetPayload<{
  include: {
    category: { select: { name: true } };
    monitoringLogs: {
      include: {
        monitor: { select: { id: true; fullName: true } };
      };
    };
    enrollment: {
      include: {
        subject: {
          select: {
            id: true;
            facultyId: true;
            subjectCode: true;
            subjectName: true;
            section: true;
            schedule: true;
            room: true;
          };
        };
        attendanceRecords: {
          include: {
            session: { select: { id: true; sessionDate: true; status: true } };
          };
        };
      };
    };
  };
}>;

@Injectable()
export class StudentEarlyWarningsService {
  constructor(private readonly prisma: PrismaService) {}

  private formatDisplayStatus(status: AttendanceStatus): string {
    return status.charAt(0).toUpperCase() + status.slice(1);
  }

  private formatShortDayMonth(isoDate: string): string {
    const [, monthPart, dayPart] = isoDate.split('-');
    const shortMonth = SHORT_MONTHS[Number(monthPart) - 1] ?? monthPart;
    return `${Number(dayPart)} ${shortMonth}`;
  }

  private resolveStandingLabel(
    status: WarningStatus,
    riskLevel: WarningRiskLevel,
  ): StudentWarningStandingLabel {
    if (status === WarningStatus.resolved) return 'Resolved';
    if (
      status === WarningStatus.escalated ||
      riskLevel === WarningRiskLevel.high
    ) {
      return 'Critical';
    }
    if (status === WarningStatus.monitoring) return 'Under monitoring';
    if (riskLevel === WarningRiskLevel.low) return 'Early sign';
    return 'At risk';
  }

  private getAbsenceEffectLabel(streakCount: number): string {
    if (streakCount === 1) return 'First consecutive absence';
    if (streakCount === 2) return 'Second consecutive absence · warning issued';
    if (streakCount === 3) return 'Third consecutive absence · critical';
    return `${streakCount}th consecutive absence · critical`;
  }

  private parseScheduledWeekdayIndices(schedule: string): Set<number> {
    const indices = new Set<number>();
    for (const rule of WEEKDAY_RULES) {
      if (rule.pattern.test(schedule)) {
        indices.add(rule.dayIndex);
      }
    }
    return indices;
  }

  private extractStartTimeLabel(schedule: string): string | null {
    const match = schedule.match(
      /(\d{1,2}:\d{2})(?:\s*(AM|PM))?(?:\s*[–-]\s*\d{1,2}:\d{2}\s*(AM|PM))?/i,
    );
    if (!match) return null;
    const startTime = match[1];
    const meridiem = (match[2] ?? match[3] ?? '').toUpperCase();
    return meridiem ? `${startTime} ${meridiem}` : startTime;
  }

  private findNextScheduledDate(
    anchorDateStr: string,
    schedule: string,
    cancelledDates: Set<string>,
  ): string | null {
    const scheduledDays = this.parseScheduledWeekdayIndices(schedule);
    if (scheduledDays.size === 0) {
      return null;
    }

    const cursor = parseStrictDateOnly(anchorDateStr, 'anchorDate');
    for (let offset = 1; offset <= 21; offset++) {
      const candidate = new Date(cursor.getTime());
      candidate.setUTCDate(cursor.getUTCDate() + offset);
      const iso = formatDateOnly(candidate);

      if (
        scheduledDays.has(candidate.getUTCDay()) &&
        !cancelledDates.has(iso)
      ) {
        return iso;
      }
    }

    return null;
  }

  private async getFacultyNameMap(facultyIds: number[]) {
    const uniqueIds = [...new Set(facultyIds)];
    if (uniqueIds.length === 0) {
      return new Map<number, string>();
    }

    const users = await this.prisma.user.findMany({
      where: { id: { in: uniqueIds } },
      select: { id: true, fullName: true },
    });

    return new Map<number, string>(users.map((u) => [u.id, u.fullName]));
  }

  private mapWarningItem(
    warning: WarningWithRelations,
    facultyNameById: Map<number, string>,
  ): StudentEarlyWarningItem {
    const liveAssessment = evaluateStudentRisk(
      warning.enrollment.attendanceRecords.map((rec) => ({
        status: rec.status,
        sessionDate: rec.session.sessionDate,
        sessionStatus: rec.session.status,
      })),
    );

    const preserveStoredTier =
      warning.warningStatus === WarningStatus.escalated ||
      warning.warningStatus === WarningStatus.resolved;

    const effectiveLevel: WarningRiskLevel =
      preserveStoredTier || liveAssessment.level === 'none'
        ? warning.riskLevel
        : liveAssessment.level;

    const effectiveRangeLabel =
      preserveStoredTier || liveAssessment.level === 'none'
        ? warning.rangeLabel
        : liveAssessment.rangeLabel;

    const effectiveBasis =
      warning.triggerBasis ??
      (liveAssessment.level !== 'none'
        ? liveAssessment.basis
        : 'Recorded early warning triggered by attendance rules.');

    const isResolved = warning.warningStatus === WarningStatus.resolved;
    const effectiveConsecutive =
      !isResolved && liveAssessment.consecutiveAbsences > 0
        ? liveAssessment.consecutiveAbsences
        : warning.consecutiveAbsences;

    const effectiveTotal =
      liveAssessment.totalAbsences > 0
        ? liveAssessment.totalAbsences
        : warning.absenceCount;

    const subject = warning.enrollment.subject;
    const facultyName =
      facultyNameById.get(subject.facultyId) ?? 'Assigned Faculty';

    const issuedDate =
      liveAssessment.latestAbsenceDate ?? formatDateOnly(warning.triggeredAt);

    return {
      warningId: warning.id,
      enrollmentId: warning.enrollmentId,
      category: warning.category.name,
      subjectId: subject.id,
      subjectCode: subject.subjectCode,
      subjectName: subject.subjectName,
      section: subject.section,
      schedule: subject.schedule,
      room: subject.room,
      facultyName,
      issuedDate,
      consecutiveAbsences: effectiveConsecutive,
      totalAbsences: effectiveTotal,
      absenceDates: liveAssessment.absenceDates,
      standing: this.resolveStandingLabel(
        warning.warningStatus,
        effectiveLevel,
      ),
      warningStatus: warning.warningStatus,
      riskAssessment: {
        level: effectiveLevel,
        rangeLabel: effectiveRangeLabel,
        basis: effectiveBasis,
        consecutiveAbsences: effectiveConsecutive,
        totalAbsences: effectiveTotal,
        lateCount: liveAssessment.lateCount,
        heldSessionsCount: liveAssessment.heldSessionsCount,
        absenceRatePercent: liveAssessment.absenceRatePercent,
        firstAbsenceDate: liveAssessment.firstAbsenceDate,
        latestAbsenceDate: liveAssessment.latestAbsenceDate,
        absenceDates: liveAssessment.absenceDates,
        evaluatedAsOf: liveAssessment.evaluatedAsOf,
      },
      monitoring: {
        acknowledgedAt: warning.acknowledgedAt
          ? warning.acknowledgedAt.toISOString()
          : null,
        monitoringStartedAt: warning.monitoringStartedAt
          ? warning.monitoringStartedAt.toISOString()
          : null,
        nextReviewDate: warning.nextReviewDate
          ? formatDateOnly(warning.nextReviewDate)
          : null,
        recoveryStreak: Math.max(
          warning.recoveryStreak,
          liveAssessment.recoveryStreak,
        ),
        resolutionNotes: warning.resolutionNotes,
      },
      triggeredAt: warning.triggeredAt.toISOString(),
      resolvedAt: warning.resolvedAt ? warning.resolvedAt.toISOString() : null,
    };
  }

  private mapSafeMonitoringTimeline(
    warning: WarningWithRelations,
  ): StudentSafeMonitoringTimelineItem[] {
    return warning.monitoringLogs.map((log) => ({
      logId: log.id,
      warningId: log.warningId,
      actionTaken: log.actionTaken,
      monitoredByName: log.monitor.fullName,
      createdAt: log.createdAt.toISOString(),
    }));
  }

  private buildAdviserBanner(
    primary: StudentEarlyWarningItem,
  ): StudentAdviserBanner {
    const headline =
      primary.warningStatus === 'escalated'
        ? 'Urgent: Speak with your class adviser immediately'
        : primary.warningStatus === 'monitoring'
          ? 'Active attendance monitoring in progress'
          : 'Please speak with your class adviser';

    let detail: string;
    if (primary.consecutiveAbsences >= 2) {
      detail = `You have ${primary.consecutiveAbsences} consecutive recorded absences in ${primary.subjectName}.`;
    } else {
      detail = `${primary.riskAssessment.rangeLabel} flagged in ${primary.subjectName} (${primary.riskAssessment.basis}).`;
    }

    const monitoringSuffix =
      primary.warningStatus === 'monitoring' &&
      primary.monitoring.nextReviewDate
        ? ` Next monitoring review is scheduled on ${this.formatShortDayMonth(primary.monitoring.nextReviewDate)}.`
        : '';

    return {
      warningId: primary.warningId,
      headline,
      message: `${detail} Contact ${primary.facultyName} to discuss your attendance.${monitoringSuffix}`,
      facultyName: primary.facultyName,
      subjectCode: primary.subjectCode,
      subjectName: primary.subjectName,
      standing: primary.standing,
      warningStatus: primary.warningStatus,
    };
  }

  private async buildDetailSections(
    warning: WarningWithRelations,
    mappedItem: StudentEarlyWarningItem,
  ): Promise<{
    sessionSequence: StudentWarningSequenceItem[];
    monitoringTimeline: StudentSafeMonitoringTimelineItem[];
    nextSteps: StudentWarningNextSteps;
  }> {
    const recordedNonCancelled = warning.enrollment.attendanceRecords
      .filter((rec) => rec.session.status !== SessionStatus.no_class)
      .sort(
        (a, b) =>
          b.session.sessionDate.getTime() - a.session.sessionDate.getTime(),
      );

    const latestRecordedDate =
      recordedNonCancelled.length > 0
        ? recordedNonCancelled[0].session.sessionDate
        : null;

    const allSubjectSessions = await this.prisma.classSession.findMany({
      where: { subjectId: warning.enrollment.subject.id },
      orderBy: { sessionDate: 'asc' },
    });

    const recordBySessionId = new Map(
      warning.enrollment.attendanceRecords.map((rec) => [rec.sessionId, rec]),
    );

    const sessionSequence: StudentWarningSequenceItem[] = [];
    let consecutiveStreak = 0;

    for (const session of allSubjectSessions) {
      if (latestRecordedDate && session.sessionDate > latestRecordedDate) {
        continue;
      }

      const dateStr = formatDateOnly(session.sessionDate);

      if (session.status === SessionStatus.no_class) {
        const reason = session.cancellationReason?.trim() || null;
        sessionSequence.push({
          sessionId: session.id,
          date: dateStr,
          status: 'No Class',
          eventType: 'no_class',
          effectOnWarning: reason
            ? `${reason} · excluded`
            : 'No Class · excluded',
          excluded: true,
          reason,
        });
        continue;
      }

      const record = recordBySessionId.get(session.id);
      if (!record) {
        continue;
      }

      if (record.status === AttendanceStatus.absent) {
        consecutiveStreak++;
        sessionSequence.push({
          sessionId: session.id,
          date: dateStr,
          status: 'Absent',
          eventType: 'absent',
          effectOnWarning: this.getAbsenceEffectLabel(consecutiveStreak),
          excluded: false,
          reason: record.remarks,
        });
      } else {
        const brokeStreak = consecutiveStreak > 0;
        consecutiveStreak = 0;
        sessionSequence.push({
          sessionId: session.id,
          date: dateStr,
          status: this.formatDisplayStatus(record.status),
          eventType: record.status,
          effectOnWarning:
            record.status === AttendanceStatus.excused
              ? 'Excused · resets consecutive sequence'
              : brokeStreak
                ? 'Resets consecutive sequence'
                : 'No consecutive absence',
          excluded: false,
          reason: record.remarks,
        });
      }
    }

    const cancelledDateSet = new Set(
      allSubjectSessions
        .filter((s) => s.status === SessionStatus.no_class)
        .map((s) => formatDateOnly(s.sessionDate)),
    );

    const anchorDateStr = latestRecordedDate
      ? formatDateOnly(latestRecordedDate)
      : getTodayManilaDateString();

    const upcomingScheduledSession = allSubjectSessions.find(
      (s) =>
        s.status === SessionStatus.scheduled &&
        formatDateOnly(s.sessionDate) > anchorDateStr,
    );

    const nextScheduledDate = upcomingScheduledSession
      ? formatDateOnly(upcomingScheduledSession.sessionDate)
      : this.findNextScheduledDate(
          anchorDateStr,
          mappedItem.schedule,
          cancelledDateSet,
        );

    const startTime = this.extractStartTimeLabel(mappedItem.schedule);
    const dateTimeParts: string[] = [];
    if (nextScheduledDate) {
      dateTimeParts.push(this.formatShortDayMonth(nextScheduledDate));
    }
    if (startTime) {
      dateTimeParts.push(startTime);
    }

    const whenClause =
      dateTimeParts.length > 0 ? ` on ${dateTimeParts.join(', ')}` : '';
    const roomClause = mappedItem.room ? ` in ${mappedItem.room}` : '';

    const primaryInstruction = `Speak with ${mappedItem.facultyName} before your next ${mappedItem.subjectName} class${whenClause}${roomClause}.`;

    let monitoringNote: string | null = null;
    if (mappedItem.warningStatus === 'monitoring') {
      const reviewPart = mappedItem.monitoring.nextReviewDate
        ? ` Next review date: ${this.formatShortDayMonth(mappedItem.monitoring.nextReviewDate)}.`
        : '';
      monitoringNote = `Your attendance is under post-verification monitoring (current recovery streak: ${mappedItem.monitoring.recoveryStreak} held session(s)).${reviewPart}`;
    } else if (mappedItem.warningStatus === 'escalated') {
      monitoringNote =
        'This warning was escalated after an additional absence during monitoring. Coordinate with your instructor immediately.';
    } else if (mappedItem.warningStatus === 'resolved') {
      monitoringNote =
        mappedItem.monitoring.resolutionNotes ??
        'This early warning has been resolved and closed.';
    }

    return {
      sessionSequence,
      monitoringTimeline: this.mapSafeMonitoringTimeline(warning),
      nextSteps: {
        facultyName: mappedItem.facultyName,
        subjectCode: mappedItem.subjectCode,
        subjectName: mappedItem.subjectName,
        nextScheduledDate,
        schedule: mappedItem.schedule,
        room: mappedItem.room,
        primaryInstruction,
        disputeNote:
          'If an absence was recorded incorrectly, provide the subject and class date to your teacher. You cannot change records in the student portal.',
        recoveryRule:
          'A Present or Late record in the next recorded session breaks the consecutive-absence sequence.',
        monitoringNote,
      },
    };
  }

  async getMyEarlyWarnings(
    studentId: number,
    query: StudentEarlyWarningQueryDto,
  ): Promise<StudentEarlyWarningsListResponse> {
    const student = await this.prisma.user.findUnique({
      where: { id: studentId },
      select: { id: true, fullName: true, idNumber: true },
    });

    if (!student) {
      throw new NotFoundException('Student account was not found.');
    }

    const enrollments = await this.prisma.enrollment.findMany({
      where: { studentId },
      include: {
        subject: { select: { id: true, section: true } },
      },
      orderBy: { subject: { subjectCode: 'asc' } },
    });

    if (query.subjectId !== undefined) {
      const isEnrolled = enrollments.some(
        (enrollment) => enrollment.subjectId === query.subjectId,
      );

      if (!isEnrolled) {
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
    }

    const statusFilter:
      | Prisma.EnumWarningStatusFilter
      | WarningStatus
      | undefined =
      query.status === 'all'
        ? undefined
        : query.status
          ? (query.status as WarningStatus)
          : { in: OPEN_WARNING_STATUSES };

    const warningWhere: Prisma.EarlyWarningWhereInput = {
      ...(statusFilter ? { warningStatus: statusFilter } : {}),
      ...(query.riskLevel
        ? { riskLevel: query.riskLevel as WarningRiskLevel }
        : {}),
      enrollment: {
        studentId,
        ...(query.subjectId !== undefined
          ? { subjectId: query.subjectId }
          : {}),
      },
    };

    const [openWarningsSummaryRows, filteredWarnings] = await Promise.all([
      this.prisma.earlyWarning.findMany({
        where: {
          warningStatus: { in: OPEN_WARNING_STATUSES },
          enrollment: { studentId },
        },
        select: {
          id: true,
          warningStatus: true,
          riskLevel: true,
        },
      }),
      this.prisma.earlyWarning.findMany({
        where: warningWhere,
        include: {
          category: { select: { name: true } },
          monitoringLogs: {
            include: {
              monitor: { select: { id: true, fullName: true } },
            },
            orderBy: { createdAt: 'desc' },
          },
          enrollment: {
            include: {
              subject: {
                select: {
                  id: true,
                  facultyId: true,
                  subjectCode: true,
                  subjectName: true,
                  section: true,
                  schedule: true,
                  room: true,
                },
              },
              attendanceRecords: {
                include: {
                  session: {
                    select: { id: true, sessionDate: true, status: true },
                  },
                },
                orderBy: {
                  session: { sessionDate: 'asc' },
                },
              },
            },
          },
        },
        orderBy: [{ triggeredAt: 'desc' }, { id: 'desc' }],
      }),
    ]);

    const facultyNameById = await this.getFacultyNameMap(
      filteredWarnings.map((w) => w.enrollment.subject.facultyId),
    );

    const byStatus = {
      active: 0,
      acknowledged: 0,
      monitoring: 0,
      escalated: 0,
    };
    const byRiskLevel = {
      low: 0,
      moderate: 0,
      high: 0,
    };

    for (const row of openWarningsSummaryRows) {
      if (row.warningStatus in byStatus) {
        byStatus[row.warningStatus as keyof typeof byStatus]++;
      }
      byRiskLevel[row.riskLevel]++;
    }

    const mappedWarnings = filteredWarnings.map((warning) =>
      this.mapWarningItem(warning, facultyNameById),
    );

    const primaryWarningIndex = mappedWarnings.findIndex(
      (w) => w.warningStatus !== 'resolved',
    );
    const featuredIndex =
      primaryWarningIndex >= 0
        ? primaryWarningIndex
        : mappedWarnings.length > 0
          ? 0
          : -1;

    let featuredDetail: StudentEarlyWarningsListResponse['featuredDetail'] =
      null;
    if (featuredIndex >= 0) {
      const detailSections = await this.buildDetailSections(
        filteredWarnings[featuredIndex],
        mappedWarnings[featuredIndex],
      );
      featuredDetail = {
        warningId: mappedWarnings[featuredIndex].warningId,
        ...detailSections,
      };
    }

    const adviserBanner =
      primaryWarningIndex >= 0
        ? this.buildAdviserBanner(mappedWarnings[primaryWarningIndex])
        : null;

    return {
      asOfDate: getTodayManilaDateString(),
      generatedAt: new Date().toISOString(),
      countingRule: COUNTING_RULE_TEXT,
      student: {
        id: student.id,
        fullName: student.fullName,
        idNumber: student.idNumber,
        section: enrollments[0]?.subject.section ?? null,
        activeWarningsCount: openWarningsSummaryRows.length,
        viewOnly: true,
      },
      filters: {
        subjectId: query.subjectId ?? null,
        status: query.status ?? 'open',
        riskLevel: (query.riskLevel as StudentWarningRiskLevelValue) ?? null,
      },
      adviserBanner,
      summary: {
        activeWarnings: openWarningsSummaryRows.length,
        filteredWarnings: mappedWarnings.length,
        byStatus,
        byRiskLevel,
      },
      warnings: mappedWarnings,
      featuredDetail,
    };
  }

  async getMyEarlyWarningDetail(
    studentId: number,
    warningId: number,
  ): Promise<StudentEarlyWarningDetailResponse> {
    const warning = await this.prisma.earlyWarning.findUnique({
      where: { id: warningId },
      include: {
        category: { select: { name: true } },
        monitoringLogs: {
          include: {
            monitor: { select: { id: true, fullName: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
        enrollment: {
          include: {
            subject: {
              select: {
                id: true,
                facultyId: true,
                subjectCode: true,
                subjectName: true,
                section: true,
                schedule: true,
                room: true,
              },
            },
            attendanceRecords: {
              include: {
                session: {
                  select: { id: true, sessionDate: true, status: true },
                },
              },
              orderBy: {
                session: { sessionDate: 'asc' },
              },
            },
          },
        },
      },
    });

    if (!warning) {
      throw new NotFoundException('Early warning record was not found.');
    }

    if (warning.enrollment.studentId !== studentId) {
      throw new ForbiddenException(
        'You are not authorized to view this early warning record.',
      );
    }

    const facultyNameById = await this.getFacultyNameMap([
      warning.enrollment.subject.facultyId,
    ]);
    const mappedItem = this.mapWarningItem(warning, facultyNameById);
    const detailSections = await this.buildDetailSections(warning, mappedItem);

    return {
      asOfDate: getTodayManilaDateString(),
      generatedAt: new Date().toISOString(),
      warning: mappedItem,
      ...detailSections,
    };
  }
}