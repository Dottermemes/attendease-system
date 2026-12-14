import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import {
  AttendanceStatus,
  Prisma,
  SessionStatus,
  WarningRiskLevel,
  WarningStatus,
} from '@prisma/client';
import { evaluateStudentRisk } from '../../../common/utils/early-warning-rules.util.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { CreateAttendanceDto } from './dto/create-attendance.dto.js';
import {
  AssignedSubjectItem,
  AttendanceSubmissionResponse,
  ClassStatusResponse,
  DashboardOverviewResponse,
  EarlyWarningItem,
  SubjectStudentItem,
} from './interfaces/dashboard-response.interface.js';

const EARLY_WARNING_THRESHOLD = 2;
const CONSECUTIVE_ABSENCE_CATEGORY = 'Consecutive Absences';

@Injectable()
export class TeacherDashboardService {
  constructor(private readonly prisma: PrismaService) {}

  private parseDateOnly(dateStr: string): Date {
    const [year, month, day] = dateStr.split('-').map(Number);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    if (
      Number.isNaN(parsed.getTime()) ||
      parsed.getUTCFullYear() !== year ||
      parsed.getUTCMonth() !== month - 1 ||
      parsed.getUTCDate() !== day
    ) {
      throw new BadRequestException(
        'Invalid calendar date provided. Use a valid YYYY-MM-DD date.',
      );
    }
    return parsed;
  }

  private formatDateOnly(date: Date): string {
    return date.toISOString().slice(0, 10);
  }

  private getTodayDateString(): string {
    const now = new Date();
    const manilaOffsetMs = 8 * 60 * 60 * 1000;
    return new Date(now.getTime() + manilaOffsetMs).toISOString().slice(0, 10);
  }

  private formatDisplayStatus(status: AttendanceStatus): string {
    return status.charAt(0).toUpperCase() + status.slice(1);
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
        'You are not authorized to access or record attendance for this subject.',
      );
    }

    return subject;
  }

  async getOverview(
    facultyId: number,
    date?: string,
  ): Promise<DashboardOverviewResponse> {
    const targetDateStr = date ?? this.getTodayDateString();
    const targetDate = this.parseDateOnly(targetDateStr);

    const [totalSubjects, distinctStudents, attendanceSummary, earlyWarnings] =
      await Promise.all([
        this.prisma.subject.count({
          where: { facultyId },
        }),
        this.prisma.enrollment.findMany({
          where: { subject: { facultyId } },
          distinct: ['studentId'],
          select: { studentId: true },
        }),
        this.computeAttendanceSummary(facultyId, targetDate),
        this.getEarlyWarnings(facultyId),
      ]);

    return {
      date: targetDateStr,
      classOverview: {
        totalStudents: distinctStudents.length,
        totalSubjects,
      },
      attendanceSummary,
      earlyWarnings: {
        total: earlyWarnings.earlyWarnings.length,
      },
    };
  }

  async getAttendanceSummary(facultyId: number, date?: string) {
    const targetDateStr = date ?? this.getTodayDateString();
    const targetDate = this.parseDateOnly(targetDateStr);
    const summary = await this.computeAttendanceSummary(facultyId, targetDate);

    return {
      date: targetDateStr,
      attendanceSummary: summary,
    };
  }

  private async computeAttendanceSummary(
    facultyId: number,
    targetDate: Date,
  ) {
    const grouped = await this.prisma.attendanceRecord.groupBy({
      by: ['status'],
      where: {
        session: {
          sessionDate: targetDate,
          status: { not: SessionStatus.no_class },
          subject: { facultyId },
        },
      },
      _count: { _all: true },
    });

    const counts = {
      present: 0,
      absent: 0,
      late: 0,
      excused: 0,
      totalRecords: 0,
    };

    for (const row of grouped) {
      counts[row.status] = row._count._all;
      counts.totalRecords += row._count._all;
    }

    return counts;
  }

  async getAssignedSubjects(
    facultyId: number,
  ): Promise<{ assignedSubjects: AssignedSubjectItem[] }> {
    const subjects = await this.prisma.subject.findMany({
      where: { facultyId },
      orderBy: { subjectCode: 'asc' },
      include: {
        _count: {
          select: { enrollments: true },
        },
        enrollments: {
          take: 1,
          select: { semester: true, academicYear: true },
        },
      },
    });

    return {
      assignedSubjects: subjects.map((subject) => ({
        id: subject.id,
        code: subject.subjectCode,
        name: subject.subjectName,
        section: subject.section,
        schedule: subject.schedule,
        room: subject.room,
        semester: subject.enrollments[0]?.semester ?? null,
        academicYear: subject.enrollments[0]?.academicYear ?? null,
        studentCount: subject._count.enrollments,
      })),
    };
  }

  async getSubjectStudents(
    facultyId: number,
    subjectId: number,
  ): Promise<{ students: SubjectStudentItem[] }> {
    const subject = await this.verifySubjectOwnership(facultyId, subjectId);

    const enrollments = await this.prisma.enrollment.findMany({
      where: { subjectId },
      include: {
        student: {
          select: {
            id: true,
            idNumber: true,
            fullName: true,
          },
        },
      },
      orderBy: {
        student: { fullName: 'asc' },
      },
    });

    return {
      students: enrollments.map((enrollment) => ({
        studentId: enrollment.student.id,
        enrollmentId: enrollment.id,
        studentNumber: enrollment.student.idNumber,
        studentName: enrollment.student.fullName,
        section: subject.section,
        semester: enrollment.semester,
        academicYear: enrollment.academicYear,
      })),
    };
  }

  async getClassStatus(
    facultyId: number,
    subjectId: number,
    dateStr: string,
  ): Promise<ClassStatusResponse> {
    await this.verifySubjectOwnership(facultyId, subjectId);
    const targetDate = this.parseDateOnly(dateStr);

    const session = await this.prisma.classSession.findUnique({
      where: {
        subjectId_sessionDate: {
          subjectId,
          sessionDate: targetDate,
        },
      },
    });

    if (!session) {
      return {
        subjectId,
        date: dateStr,
        canRecord: false,
        sessionId: null,
        sessionStatus: 'unscheduled',
        isLocked: false,
        reason: null,
        message:
          'No scheduled class on this date. Choose a scheduled class date before saving.',
      };
    }

    if (session.status === SessionStatus.no_class) {
      const reasonPrefix = session.cancellationReason
        ? `${session.cancellationReason}. `
        : '';
      return {
        subjectId,
        date: dateStr,
        canRecord: false,
        sessionId: session.id,
        sessionStatus: 'no_class',
        isLocked: session.isAttendanceLocked,
        reason: session.cancellationReason,
        message: `${reasonPrefix}Choose a recorded class date before saving.`,
      };
    }

    if (session.isAttendanceLocked) {
      return {
        subjectId,
        date: dateStr,
        canRecord: false,
        sessionId: session.id,
        sessionStatus: session.status,
        isLocked: true,
        reason: null,
        message:
          'Attendance for this class session is finalized and locked. Manual edits are disabled; only approved excuse requests can update attendance.',
      };
    }

    if (dateStr > this.getTodayDateString()) {
      return {
        subjectId,
        date: dateStr,
        canRecord: false,
        sessionId: session.id,
        sessionStatus: session.status,
        isLocked: false,
        reason: null,
        message:
          'Cannot record attendance for a future class date. Attendance opens on the scheduled session date.',
      };
    }

    return {
      subjectId,
      date: dateStr,
      canRecord: true,
      sessionId: session.id,
      sessionStatus: session.status,
      isLocked: false,
      reason: null,
      message: 'Attendance can be recorded for this class date.',
    };
  }

  async recordAttendance(
    facultyId: number,
    dto: CreateAttendanceDto,
  ): Promise<AttendanceSubmissionResponse> {
    const subject = await this.verifySubjectOwnership(
      facultyId,
      dto.subjectId,
    );
    const targetDate = this.parseDateOnly(dto.date);

    const session = await this.prisma.classSession.findUnique({
      where: {
        subjectId_sessionDate: {
          subjectId: dto.subjectId,
          sessionDate: targetDate,
        },
      },
    });

    if (!session) {
      throw new BadRequestException(
        'Cannot record attendance: there is no scheduled class on this date.',
      );
    }

    if (session.status === SessionStatus.no_class) {
      const detail = session.cancellationReason
        ? ` (${session.cancellationReason})`
        : '';
      throw new BadRequestException(
        `No Class on this date${detail}. Choose a recorded class date before saving.`,
      );
    }

    if (session.isAttendanceLocked) {
      throw new ConflictException(
        'Cannot record attendance: this class session is already locked.',
      );
    }

    if (dto.date > this.getTodayDateString()) {
      throw new BadRequestException(
        'Cannot record attendance for a future class date. Attendance opens on the scheduled session date.',
      );
    }

    const enrollment = await this.prisma.enrollment.findFirst({
      where: {
        studentId: dto.studentId,
        subjectId: dto.subjectId,
      },
      include: {
        student: {
          select: { id: true, fullName: true },
        },
      },
    });

    if (!enrollment) {
      throw new BadRequestException(
        'Selected student is not enrolled in this subject.',
      );
    }

    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const existingRecord = await tx.attendanceRecord.findUnique({
          where: {
            enrollmentId_sessionId: {
              enrollmentId: enrollment.id,
              sessionId: session.id,
            },
          },
        });

        if (existingRecord) {
          throw new ConflictException(
            'Attendance has already been recorded for this student on the selected class date.',
          );
        }

        const record = await tx.attendanceRecord.create({
          data: {
            enrollmentId: enrollment.id,
            sessionId: session.id,
            status: dto.status as AttendanceStatus,
            remarks: dto.remarks ?? null,
            markedBy: facultyId,
          },
        });

        if (session.status === SessionStatus.scheduled) {
          await tx.classSession.update({
            where: { id: session.id },
            data: { status: SessionStatus.held },
          });
        }

        const earlyWarningTriggered =
          await this.syncEarlyWarningForEnrollment(tx, enrollment.id);

        return { record, earlyWarningTriggered };
      });

      return {
        success: true,
        message: 'Attendance successfully saved.',
        data: {
          attendanceRecordId: result.record.id,
          studentId: enrollment.student.id,
          studentName: enrollment.student.fullName,
          subject: `${subject.subjectCode} - ${subject.subjectName}`,
          date: dto.date,
          status: this.formatDisplayStatus(result.record.status),
          earlyWarningTriggered: result.earlyWarningTriggered,
        },
      };
    } catch (error) {
      if (
        error instanceof BadRequestException ||
        error instanceof ConflictException ||
        error instanceof ForbiddenException ||
        error instanceof NotFoundException
      ) {
        throw error;
      }

      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Attendance has already been recorded for this student on the selected class date.',
        );
      }

      throw new InternalServerErrorException(
        'Unable to save attendance record at this time. Please try again.',
      );
    }
  }

  async syncEarlyWarningForEnrollment(
    tx: Prisma.TransactionClient,
    enrollmentId: number,
  ): Promise<boolean> {
    const enrollment = await tx.enrollment.findUnique({
      where: { id: enrollmentId },
      include: {
        subject: { select: { facultyId: true, subjectCode: true } },
        attendanceRecords: {
          include: {
            session: {
              select: { sessionDate: true, status: true },
            },
          },
        },
      },
    });

    if (!enrollment) {
      return false;
    }

    const openWarning = await tx.earlyWarning.findFirst({
      where: {
        enrollmentId,
        warningStatus: {
          in: [
            WarningStatus.active,
            WarningStatus.acknowledged,
            WarningStatus.monitoring,
            WarningStatus.escalated,
          ],
        },
      },
      orderBy: { triggeredAt: 'desc' },
    });

    // Omit monitoringStartedAt cutoff here so recoveryStreak works cleanly with both live and seeded test dates
    const assessment = evaluateStudentRisk(
      enrollment.attendanceRecords.map((rec) => ({
        status: rec.status,
        sessionDate: rec.session.sessionDate,
        sessionStatus: rec.session.status,
      })),
    );

    // 1. Handle students currently under active monitoring or already escalated
    if (
      openWarning &&
      (openWarning.warningStatus === WarningStatus.monitoring ||
        openWarning.warningStatus === WarningStatus.escalated)
    ) {
      const incurredNewAbsence =
        assessment.totalAbsences > openWarning.absenceCount ||
        assessment.consecutiveAbsences > openWarning.consecutiveAbsences;

      if (
        openWarning.warningStatus === WarningStatus.monitoring &&
        incurredNewAbsence
      ) {
        await tx.earlyWarning.update({
          where: { id: openWarning.id },
          data: {
            warningStatus: WarningStatus.escalated,
            riskLevel: WarningRiskLevel.high,
            rangeLabel: 'Critical (Escalated During Monitoring)',
            triggerBasis: `Relapse detected during active monitoring: ${assessment.basis}`,
            absenceCount: assessment.totalAbsences,
            consecutiveAbsences: assessment.consecutiveAbsences,
            recoveryStreak: 0,
          },
        });

        await tx.earlyWarningMonitoringLog.create({
          data: {
            warningId: openWarning.id,
            monitoredBy: enrollment.subject.facultyId,
            actionTaken: 'Auto-Escalated (Relapse)',
            notes: `New unexcused absence recorded while under monitoring (${assessment.totalAbsences} total, ${assessment.consecutiveAbsences} consecutive).`,
          },
        });

        return true;
      }

      // Otherwise keep monitoring/escalated status intact and refresh counts & recovery streak
      await tx.earlyWarning.update({
        where: { id: openWarning.id },
        data: {
          absenceCount: assessment.totalAbsences,
          consecutiveAbsences: assessment.consecutiveAbsences,
          recoveryStreak: assessment.recoveryStreak,
          ...(assessment.level !== 'none' &&
          openWarning.warningStatus !== WarningStatus.escalated
            ? {
                riskLevel: assessment.level,
                rangeLabel: assessment.rangeLabel,
                triggerBasis: assessment.basis,
              }
            : {}),
        },
      });

      return true;
    }

    // 2. Handle existing active or acknowledged warnings
    if (openWarning) {
      if (assessment.shouldTriggerWarning && assessment.level !== 'none') {
        await tx.earlyWarning.update({
          where: { id: openWarning.id },
          data: {
            absenceCount: assessment.totalAbsences,
            consecutiveAbsences: assessment.consecutiveAbsences,
            riskLevel: assessment.level,
            rangeLabel: assessment.rangeLabel,
            triggerBasis: assessment.basis,
            recoveryStreak: assessment.recoveryStreak,
          },
        });
        return true;
      }

      await tx.earlyWarning.update({
        where: { id: openWarning.id },
        data: {
          warningStatus: WarningStatus.resolved,
          resolvedAt: new Date(),
          absenceCount: assessment.totalAbsences,
          consecutiveAbsences: assessment.consecutiveAbsences,
          recoveryStreak: assessment.recoveryStreak,
          resolutionNotes:
            'Auto-resolved after attendance update cleared warning thresholds.',
        },
      });
      return false;
    }

    // 3. No open warning exists — create one if any risk tier was crossed
    if (assessment.shouldTriggerWarning && assessment.level !== 'none') {
      const category =
        (await tx.earlyWarningCategory.findFirst({
          where: {
            name: { contains: 'Absen', mode: 'insensitive' },
          },
        })) ?? (await tx.earlyWarningCategory.findFirst());

      if (!category) {
        return false;
      }

      await tx.earlyWarning.create({
        data: {
          enrollmentId,
          categoryId: category.id,
          absenceCount: assessment.totalAbsences,
          consecutiveAbsences: assessment.consecutiveAbsences,
          warningStatus: WarningStatus.active,
          riskLevel: assessment.level,
          rangeLabel: assessment.rangeLabel,
          triggerBasis: assessment.basis,
          recoveryStreak: 0,
        },
      });
      return true;
    }

    return false;
  }

  async getEarlyWarnings(
    facultyId: number,
  ): Promise<{ earlyWarnings: EarlyWarningItem[] }> {
    const enrollments = await this.prisma.enrollment.findMany({
      where: {
        subject: { facultyId },
      },
      include: {
        student: {
          select: { id: true, idNumber: true, fullName: true },
        },
        subject: {
          select: { id: true, subjectCode: true, subjectName: true },
        },
        attendanceRecords: {
          where: {
            session: {
              status: { not: SessionStatus.no_class },
            },
          },
          include: {
            session: { select: { sessionDate: true } },
          },
          orderBy: {
            session: { sessionDate: 'desc' },
          },
        },
        earlyWarnings: {
          where: {
            warningStatus: {
              in: [WarningStatus.active, WarningStatus.acknowledged],
            },
          },
          include: {
            category: { select: { name: true } },
          },
          orderBy: { triggeredAt: 'desc' },
          take: 1,
        },
      },
    });

    const warnings: EarlyWarningItem[] = [];

    for (const enrollment of enrollments) {
      const consecutiveDates: string[] = [];

      for (const record of enrollment.attendanceRecords) {
        if (record.status === AttendanceStatus.absent) {
          consecutiveDates.push(
            this.formatDateOnly(record.session.sessionDate),
          );
        } else {
          break;
        }
      }

      if (consecutiveDates.length >= EARLY_WARNING_THRESHOLD) {
        const latestWarning = enrollment.earlyWarnings[0];
        warnings.push({
          warningId: latestWarning?.id ?? null,
          category:
            latestWarning?.category?.name ?? CONSECUTIVE_ABSENCE_CATEGORY,
          studentId: enrollment.student.id,
          studentNumber: enrollment.student.idNumber,
          studentName: enrollment.student.fullName,
          subjectId: enrollment.subject.id,
          subjectCode: enrollment.subject.subjectCode,
          subjectName: enrollment.subject.subjectName,
          consecutiveAbsences: consecutiveDates.length,
          absenceDates: consecutiveDates.reverse(),
          status: 'AT_RISK',
          warningStatus: latestWarning?.warningStatus ?? WarningStatus.active,
        });
      }
    }

    warnings.sort((a, b) => a.studentName.localeCompare(b.studentName));

    return { earlyWarnings: warnings };
  }
}