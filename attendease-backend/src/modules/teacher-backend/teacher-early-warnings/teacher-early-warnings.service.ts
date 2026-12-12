import {
  BadRequestException,
  ConflictException,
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
import { TeacherDashboardService } from '../teacher-dashboard/teacher-dashboard.service.js';
import { EarlyWarningQueryDto } from './dto/early-warning-query.dto.js';
import {
  CreateMonitoringLogDto,
  ResolveWarningDto,
  StartMonitoringDto,
  VerifyWarningDto,
} from './dto/monitoring-workflow.dto.js';
import { UpdateWarningStatusDto } from './dto/update-warning-status.dto.js';
import {
  CreateMonitoringLogResponse,
  EarlyWarningDetailResponse,
  EarlyWarningRegisterItem,
  EarlyWarningRegisterResponse,
  SessionSequenceItem,
  UpdateWarningStatusResponse,
} from './interfaces/early-warning-response.interface.js';

const COUNTING_RULE_TEXT =
  'Only recorded held sessions in the same subject are evaluated (No Class and Not Recorded dates are excluded). Tiered labels: Early Sign (2 non-consecutive absences or 3+ lates), At Risk (2 consecutive absences or 10%–19% absence rate), Critical (3+ consecutive absences, >=20% absence rate, or relapse during monitoring).';

const OPEN_WARNING_STATUSES: WarningStatus[] = [
  WarningStatus.active,
  WarningStatus.acknowledged,
  WarningStatus.monitoring,
  WarningStatus.escalated,
];

@Injectable()
export class TeacherEarlyWarningsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly teacherDashboardService: TeacherDashboardService,
  ) {}

  private formatDisplayStatus(status: AttendanceStatus): string {
    return status.charAt(0).toUpperCase() + status.slice(1);
  }

  private getOrdinalAbsenceLabel(streakCount: number): string {
    if (streakCount === 1) return 'First absence';
    if (streakCount === 2) return 'Second absence · warning';
    if (streakCount === 3) return 'Third absence · critical';
    return `${streakCount}th absence · critical`;
  }

  private resolveStandingLabel(
    status: WarningStatus,
    riskLevel: WarningRiskLevel,
  ): EarlyWarningRegisterItem['standing'] {
    if (status === WarningStatus.resolved) return 'Resolved';
    if (status === WarningStatus.escalated || riskLevel === WarningRiskLevel.high) {
      return 'Critical';
    }
    if (status === WarningStatus.monitoring) return 'Under monitoring';
    if (riskLevel === WarningRiskLevel.low) return 'Early sign';
    return 'At risk';
  }

  private async verifySubjectOwnership(facultyId: number, subjectId: number) {
    const subject = await this.prisma.subject.findUnique({
      where: { id: subjectId },
    });

    if (!subject) {
      throw new NotFoundException('Selected subject was not found.');
    }

    if (subject.facultyId !== facultyId) {
      throw new ForbiddenException(
        'You are not authorized to access early warnings for this subject.',
      );
    }

    return subject;
  }

  private async findOwnedWarningOrThrow(facultyId: number, warningId: number) {
    const existing = await this.prisma.earlyWarning.findUnique({
      where: { id: warningId },
      include: {
        enrollment: {
          include: {
            student: { select: { id: true, fullName: true } },
            subject: { select: { facultyId: true, subjectCode: true } },
          },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException('Early warning record was not found.');
    }

    if (existing.enrollment.subject.facultyId !== facultyId) {
      throw new ForbiddenException(
        'You are not authorized to manage this early warning record.',
      );
    }

    return existing;
  }

  private mapWarningRecord(warning: {
    id: number;
    enrollmentId: number;
    absenceCount: number;
    consecutiveAbsences: number;
    warningStatus: WarningStatus;
    riskLevel: WarningRiskLevel;
    rangeLabel: string;
    triggerBasis: string | null;
    acknowledgedBy: number | null;
    acknowledgedAt: Date | null;
    verificationNotes: string | null;
    monitoringStartedAt: Date | null;
    nextReviewDate: Date | null;
    recoveryStreak: number;
    resolutionNotes: string | null;
    triggeredAt: Date;
    resolvedAt: Date | null;
    category: { name: string };
    enrollment: {
      student: { id: number; idNumber: string; fullName: string };
      subject: {
        id: number;
        subjectCode: string;
        subjectName: string;
        section: string;
      };
      attendanceRecords: Array<{
        status: AttendanceStatus;
        session: { sessionDate: Date; status: SessionStatus };
      }>;
    };
  }): EarlyWarningRegisterItem {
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

    return {
      warningId: warning.id,
      enrollmentId: warning.enrollmentId,
      category: warning.category.name,
      studentId: warning.enrollment.student.id,
      studentNumber: warning.enrollment.student.idNumber,
      studentName: warning.enrollment.student.fullName,
      subjectId: warning.enrollment.subject.id,
      subjectCode: warning.enrollment.subject.subjectCode,
      subjectName: warning.enrollment.subject.subjectName,
      section: warning.enrollment.subject.section,
      consecutiveAbsences:
        !isResolved && liveAssessment.consecutiveAbsences > 0
          ? liveAssessment.consecutiveAbsences
          : warning.consecutiveAbsences,
      totalAbsences:
        liveAssessment.totalAbsences > 0
          ? liveAssessment.totalAbsences
          : warning.absenceCount,
      absenceDates: liveAssessment.absenceDates,
      standing: this.resolveStandingLabel(warning.warningStatus, effectiveLevel),
      warningStatus: warning.warningStatus,
      riskAssessment: {
        level: effectiveLevel,
        rangeLabel: effectiveRangeLabel,
        basis: effectiveBasis,
        consecutiveAbsences:
          !isResolved && liveAssessment.consecutiveAbsences > 0
            ? liveAssessment.consecutiveAbsences
            : warning.consecutiveAbsences,
        totalAbsences:
          liveAssessment.totalAbsences > 0
            ? liveAssessment.totalAbsences
            : warning.absenceCount,
        lateCount: liveAssessment.lateCount,
        heldSessionsCount: liveAssessment.heldSessionsCount,
        absenceRatePercent: liveAssessment.absenceRatePercent,
        firstAbsenceDate: liveAssessment.firstAbsenceDate,
        latestAbsenceDate: liveAssessment.latestAbsenceDate,
        absenceDates: liveAssessment.absenceDates,
        evaluatedAsOf: liveAssessment.evaluatedAsOf,
      },
      monitoring: {
        acknowledgedBy: warning.acknowledgedBy,
        acknowledgedAt: warning.acknowledgedAt
          ? warning.acknowledgedAt.toISOString()
          : null,
        verificationNotes: warning.verificationNotes,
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

  async getAssignedSubjects(facultyId: number) {
    return this.teacherDashboardService.getAssignedSubjects(facultyId);
  }

  async getEarlyWarnings(
    facultyId: number,
    query: EarlyWarningQueryDto,
  ): Promise<EarlyWarningRegisterResponse> {
    if (query.subjectId !== undefined) {
      await this.verifySubjectOwnership(facultyId, query.subjectId);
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

    const searchTerm = query.search?.trim();

    const warningWhere: Prisma.EarlyWarningWhereInput = {
      ...(statusFilter ? { warningStatus: statusFilter } : {}),
      ...(query.riskLevel
        ? { riskLevel: query.riskLevel as WarningRiskLevel }
        : {}),
      enrollment: {
        subject: {
          facultyId,
          ...(query.subjectId !== undefined ? { id: query.subjectId } : {}),
        },
        ...(searchTerm
          ? {
              student: {
                OR: [
                  {
                    idNumber: {
                      contains: searchTerm,
                      mode: 'insensitive',
                    },
                  },
                  {
                    fullName: {
                      contains: searchTerm,
                      mode: 'insensitive',
                    },
                  },
                ],
              },
            }
          : {}),
      },
    };

    const [assignedSubjects, openWarnings, filteredWarnings] =
      await Promise.all([
        this.prisma.subject.findMany({
          where: { facultyId },
          orderBy: { subjectCode: 'asc' },
          select: { id: true, subjectCode: true, subjectName: true },
        }),
        this.prisma.earlyWarning.findMany({
          where: {
            warningStatus: { in: OPEN_WARNING_STATUSES },
            enrollment: { subject: { facultyId } },
          },
          select: {
            id: true,
            warningStatus: true,
            riskLevel: true,
            enrollment: { select: { subjectId: true } },
          },
        }),
        this.prisma.earlyWarning.findMany({
          where: warningWhere,
          include: {
            category: { select: { name: true } },
            enrollment: {
              include: {
                student: {
                  select: { id: true, idNumber: true, fullName: true },
                },
                subject: {
                  select: {
                    id: true,
                    subjectCode: true,
                    subjectName: true,
                    section: true,
                  },
                },
                attendanceRecords: {
                  include: {
                    session: { select: { sessionDate: true, status: true } },
                  },
                  orderBy: {
                    session: { sessionDate: 'asc' },
                  },
                },
              },
            },
          },
          orderBy: [
            { triggeredAt: 'desc' },
            { enrollment: { student: { fullName: 'asc' } } },
          ],
        }),
      ]);

    const subjectIdsWithOpenWarnings = new Set(
      openWarnings.map((w) => w.enrollment.subjectId),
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

    for (const w of openWarnings) {
      if (w.warningStatus in byStatus) {
        byStatus[w.warningStatus as keyof typeof byStatus]++;
      }
      byRiskLevel[w.riskLevel]++;
    }

    const subjectsWithoutWarnings = assignedSubjects
      .filter((subject) => !subjectIdsWithOpenWarnings.has(subject.id))
      .map((subject) => ({
        id: subject.id,
        code: subject.subjectCode,
        name: subject.subjectName,
      }));

    const mappedWarnings = filteredWarnings.map((warning) =>
      this.mapWarningRecord(warning),
    );

    return {
      asOfDate: getTodayManilaDateString(),
      countingRule: COUNTING_RULE_TEXT,
      summary: {
        activeWarnings: openWarnings.length,
        filteredWarnings: mappedWarnings.length,
        byStatus,
        byRiskLevel,
      },
      warnings: mappedWarnings,
      subjectsWithoutWarnings,
    };
  }

  async getEarlyWarningDetails(
    facultyId: number,
    warningId: number,
  ): Promise<EarlyWarningDetailResponse> {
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
            student: {
              select: { id: true, idNumber: true, fullName: true },
            },
            subject: {
              select: {
                id: true,
                facultyId: true,
                subjectCode: true,
                subjectName: true,
                section: true,
              },
            },
            attendanceRecords: {
              include: {
                session: { select: { id: true, sessionDate: true, status: true } },
              },
              orderBy: {
                session: { sessionDate: 'desc' },
              },
            },
          },
        },
      },
    });

    if (!warning) {
      throw new NotFoundException('Early warning record was not found.');
    }

    if (warning.enrollment.subject.facultyId !== facultyId) {
      throw new ForbiddenException(
        'You are not authorized to access this early warning record.',
      );
    }

    const recordedNonCancelled = warning.enrollment.attendanceRecords.filter(
      (rec) => rec.session.status !== SessionStatus.no_class,
    );

    const latestRecordedDate =
      recordedNonCancelled.length > 0
        ? recordedNonCancelled[0].session.sessionDate
        : null;

    const subjectSessions = await this.prisma.classSession.findMany({
      where: {
        subjectId: warning.enrollment.subject.id,
        ...(latestRecordedDate
          ? { sessionDate: { lte: latestRecordedDate } }
          : {}),
      },
      orderBy: { sessionDate: 'asc' },
    });

    const recordBySessionId = new Map(
      warning.enrollment.attendanceRecords.map((rec) => [rec.sessionId, rec]),
    );

    const sessionSequence: SessionSequenceItem[] = [];
    let consecutiveStreak = 0;

    for (const session of subjectSessions) {
      const dateStr = formatDateOnly(session.sessionDate);

      if (session.status === SessionStatus.no_class) {
        sessionSequence.push({
          sessionId: session.id,
          date: dateStr,
          status: 'No Class',
          eventType: 'no_class',
          label: session.cancellationReason
            ? `Excluded · ${session.cancellationReason}`
            : 'Excluded · No Class',
          excluded: true,
          reason: session.cancellationReason,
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
          label: this.getOrdinalAbsenceLabel(consecutiveStreak),
          excluded: false,
          reason: record.remarks,
        });
      } else {
        consecutiveStreak = 0;
        sessionSequence.push({
          sessionId: session.id,
          date: dateStr,
          status: this.formatDisplayStatus(record.status),
          eventType: record.status,
          label:
            record.status === AttendanceStatus.excused
              ? 'Excused · sequence reset'
              : 'Sequence reset',
          excluded: false,
          reason: record.remarks,
        });
      }
    }

    return {
      warning: this.mapWarningRecord(warning),
      sessionSequence,
      monitoringLogs: warning.monitoringLogs.map((log) => ({
        logId: log.id,
        warningId: log.warningId,
        monitoredBy: {
          id: log.monitor.id,
          fullName: log.monitor.fullName,
        },
        actionTaken: log.actionTaken,
        notes: log.notes,
        createdAt: log.createdAt.toISOString(),
      })),
    };
  }

  async verifyWarning(
    facultyId: number,
    warningId: number,
    dto: VerifyWarningDto,
  ): Promise<UpdateWarningStatusResponse> {
    const existing = await this.findOwnedWarningOrThrow(facultyId, warningId);

    if (existing.warningStatus === WarningStatus.resolved) {
      throw new BadRequestException(
        'Cannot verify an already resolved early warning.',
      );
    }

    const parsedNextReview = dto.nextReviewDate
      ? parseStrictDateOnly(dto.nextReviewDate, 'nextReviewDate')
      : existing.nextReviewDate;

    const now = new Date();
    const nextStatus = dto.startMonitoring
      ? WarningStatus.monitoring
      : WarningStatus.acknowledged;

    const updated = await this.prisma.$transaction(async (tx) => {
      const record = await tx.earlyWarning.update({
        where: { id: warningId },
        data: {
          warningStatus: nextStatus,
          acknowledgedBy: facultyId,
          acknowledgedAt: existing.acknowledgedAt ?? now,
          ...(dto.verificationNotes !== undefined
            ? { verificationNotes: dto.verificationNotes }
            : {}),
          ...(dto.startMonitoring
            ? {
                monitoringStartedAt: existing.monitoringStartedAt ?? now,
                nextReviewDate: parsedNextReview,
              }
            : {}),
        },
      });

      await tx.earlyWarningMonitoringLog.create({
        data: {
          warningId,
          monitoredBy: facultyId,
          actionTaken: dto.startMonitoring
            ? 'Verified & Placed Under Monitoring'
            : 'Warning Verified',
          notes:
            dto.verificationNotes ??
            'Attendance dates and early warning record verified by faculty.',
        },
      });

      return record;
    });

    return {
      success: true,
      message: dto.startMonitoring
        ? 'Early warning verified and moved to active monitoring.'
        : 'Early warning verified and acknowledged.',
      data: {
        warningId: updated.id,
        studentId: existing.enrollment.student.id,
        studentName: existing.enrollment.student.fullName,
        subjectCode: existing.enrollment.subject.subjectCode,
        warningStatus: updated.warningStatus,
        riskLevel: updated.riskLevel,
        rangeLabel: updated.rangeLabel,
        nextReviewDate: updated.nextReviewDate
          ? formatDateOnly(updated.nextReviewDate)
          : null,
        resolvedAt: updated.resolvedAt ? updated.resolvedAt.toISOString() : null,
      },
    };
  }

  async startMonitoring(
    facultyId: number,
    warningId: number,
    dto: StartMonitoringDto,
  ): Promise<UpdateWarningStatusResponse> {
    const existing = await this.findOwnedWarningOrThrow(facultyId, warningId);

    if (existing.warningStatus === WarningStatus.resolved) {
      throw new BadRequestException(
        'Cannot place a resolved early warning under monitoring.',
      );
    }

    const nextReviewDate = parseStrictDateOnly(
      dto.nextReviewDate,
      'nextReviewDate',
    );
    const now = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      const record = await tx.earlyWarning.update({
        where: { id: warningId },
        data: {
          warningStatus: WarningStatus.monitoring,
          acknowledgedBy: existing.acknowledgedBy ?? facultyId,
          acknowledgedAt: existing.acknowledgedAt ?? now,
          monitoringStartedAt: existing.monitoringStartedAt ?? now,
          nextReviewDate,
        },
      });

      await tx.earlyWarningMonitoringLog.create({
        data: {
          warningId,
          monitoredBy: facultyId,
          actionTaken: dto.actionTaken ?? 'Monitoring Started',
          notes:
            dto.notes ??
            `Student placed under post-verification monitoring. Next review scheduled for ${dto.nextReviewDate}.`,
        },
      });

      return record;
    });

    return {
      success: true,
      message: 'Student placed under active post-verification monitoring.',
      data: {
        warningId: updated.id,
        studentId: existing.enrollment.student.id,
        studentName: existing.enrollment.student.fullName,
        subjectCode: existing.enrollment.subject.subjectCode,
        warningStatus: updated.warningStatus,
        riskLevel: updated.riskLevel,
        rangeLabel: updated.rangeLabel,
        nextReviewDate: updated.nextReviewDate
          ? formatDateOnly(updated.nextReviewDate)
          : null,
        resolvedAt: updated.resolvedAt ? updated.resolvedAt.toISOString() : null,
      },
    };
  }

  async addMonitoringLog(
    facultyId: number,
    warningId: number,
    dto: CreateMonitoringLogDto,
  ): Promise<CreateMonitoringLogResponse> {
    const existing = await this.findOwnedWarningOrThrow(facultyId, warningId);

    if (existing.warningStatus === WarningStatus.resolved) {
      throw new BadRequestException(
        'Cannot add monitoring logs to a resolved early warning.',
      );
    }

    const parsedNextReview = dto.nextReviewDate
      ? parseStrictDateOnly(dto.nextReviewDate, 'nextReviewDate')
      : undefined;

    const { log, updatedWarning } = await this.prisma.$transaction(async (tx) => {
      const createdLog = await tx.earlyWarningMonitoringLog.create({
        data: {
          warningId,
          monitoredBy: facultyId,
          actionTaken: dto.actionTaken,
          notes: dto.notes ?? null,
        },
        include: {
          monitor: { select: { id: true, fullName: true } },
        },
      });

      const warning = parsedNextReview
        ? await tx.earlyWarning.update({
            where: { id: warningId },
            data: { nextReviewDate: parsedNextReview },
          })
        : existing;

      return { log: createdLog, updatedWarning: warning };
    });

    return {
      success: true,
      message: 'Monitoring check-in recorded successfully.',
      data: {
        log: {
          logId: log.id,
          warningId: log.warningId,
          monitoredBy: {
            id: log.monitor.id,
            fullName: log.monitor.fullName,
          },
          actionTaken: log.actionTaken,
          notes: log.notes,
          createdAt: log.createdAt.toISOString(),
        },
        warningStatus: updatedWarning.warningStatus,
        nextReviewDate: updatedWarning.nextReviewDate
          ? formatDateOnly(updatedWarning.nextReviewDate)
          : null,
      },
    };
  }

  async resolveWarning(
    facultyId: number,
    warningId: number,
    dto: ResolveWarningDto,
  ): Promise<UpdateWarningStatusResponse> {
    const existing = await this.findOwnedWarningOrThrow(facultyId, warningId);

    if (existing.warningStatus === WarningStatus.resolved) {
      throw new ConflictException('This early warning is already resolved.');
    }

    const now = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      const record = await tx.earlyWarning.update({
        where: { id: warningId },
        data: {
          warningStatus: WarningStatus.resolved,
          resolvedAt: now,
          resolutionNotes: dto.resolutionNotes,
        },
      });

      await tx.earlyWarningMonitoringLog.create({
        data: {
          warningId,
          monitoredBy: facultyId,
          actionTaken: 'Case Resolved',
          notes: dto.resolutionNotes,
        },
      });

      return record;
    });

    return {
      success: true,
      message: 'Early warning resolved and closed.',
      data: {
        warningId: updated.id,
        studentId: existing.enrollment.student.id,
        studentName: existing.enrollment.student.fullName,
        subjectCode: existing.enrollment.subject.subjectCode,
        warningStatus: updated.warningStatus,
        riskLevel: updated.riskLevel,
        rangeLabel: updated.rangeLabel,
        nextReviewDate: updated.nextReviewDate
          ? formatDateOnly(updated.nextReviewDate)
          : null,
        resolvedAt: updated.resolvedAt ? updated.resolvedAt.toISOString() : null,
      },
    };
  }

  async updateWarningStatus(
    facultyId: number,
    warningId: number,
    dto: UpdateWarningStatusDto,
  ): Promise<UpdateWarningStatusResponse> {
    const existing = await this.findOwnedWarningOrThrow(facultyId, warningId);
    const nextStatus = dto.status as WarningStatus;
    const now = new Date();

    const updated = await this.prisma.earlyWarning.update({
      where: { id: warningId },
      data: {
        warningStatus: nextStatus,
        ...(nextStatus === WarningStatus.acknowledged
          ? {
              acknowledgedBy: existing.acknowledgedBy ?? facultyId,
              acknowledgedAt: existing.acknowledgedAt ?? now,
              resolvedAt: null,
            }
          : {
              resolvedAt: now,
            }),
      },
    });

    return {
      success: true,
      message:
        nextStatus === WarningStatus.resolved
          ? 'Early warning marked as resolved.'
          : 'Early warning acknowledged.',
      data: {
        warningId: updated.id,
        studentId: existing.enrollment.student.id,
        studentName: existing.enrollment.student.fullName,
        subjectCode: existing.enrollment.subject.subjectCode,
        warningStatus: updated.warningStatus,
        riskLevel: updated.riskLevel,
        rangeLabel: updated.rangeLabel,
        nextReviewDate: updated.nextReviewDate
          ? formatDateOnly(updated.nextReviewDate)
          : null,
        resolvedAt: updated.resolvedAt ? updated.resolvedAt.toISOString() : null,
      },
    };
  }
}