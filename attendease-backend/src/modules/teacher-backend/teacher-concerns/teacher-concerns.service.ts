import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AttendanceStatus,
  ExcuseStatus,
  SessionStatus,
  WarningRiskLevel,
  WarningStatus,
} from '@prisma/client';
import { formatDateOnly } from '../../../common/utils/date.util.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { TeacherDashboardService } from '../teacher-dashboard/teacher-dashboard.service.js';
import {
  ReviewExcuseRequestDto,
  UpdateAppointmentDto,
} from './dto/teacher-concerns.dto.js';
import type {
  DerivedConcernPriority,
  TeacherAppointmentItem,
  TeacherConcernsResponse,
  TeacherExcuseRequestItem,
} from './interfaces/teacher-concerns-response.interface.js';

const OPEN_WARNING_STATUSES: WarningStatus[] = [
  WarningStatus.active,
  WarningStatus.acknowledged,
  WarningStatus.monitoring,
  WarningStatus.escalated,
];

const EXCUSE_TAG_REGEX = /^\[Excuse #(\d+)\]\s*(.*)$/;

@Injectable()
export class TeacherConcernsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly teacherDashboardService: TeacherDashboardService,
  ) {}

  private toDisplayExcuseStatus(
    status: ExcuseStatus,
  ): 'Pending' | 'Approved' | 'Rejected' {
    if (status === ExcuseStatus.approved) return 'Approved';
    if (status === ExcuseStatus.rejected) return 'Rejected';
    return 'Pending';
  }

  private toDisplayAttendanceStatus(status: AttendanceStatus): string {
    return status.charAt(0).toUpperCase() + status.slice(1);
  }

  private rankPriority(priority: DerivedConcernPriority): number {
    if (priority === 'High') return 3;
    if (priority === 'Medium') return 2;
    return 1;
  }

  private derivePriorityFromWarning(
    warningStatus: WarningStatus,
    riskLevel: WarningRiskLevel,
  ): DerivedConcernPriority {
    if (
      warningStatus === WarningStatus.escalated ||
      riskLevel === WarningRiskLevel.high
    ) {
      return 'High';
    }
    if (riskLevel === WarningRiskLevel.moderate) {
      return 'Medium';
    }
    return 'Low';
  }

  private async ensureAppointmentStatus(statusName: string) {
    return this.prisma.appointmentStatus.upsert({
      where: { statusName },
      update: {},
      create: { statusName },
    });
  }

  async getConcerns(facultyId: number): Promise<TeacherConcernsResponse> {
    const [excuseRows, appointmentRows, openWarnings, submittedNotifications] =
      await Promise.all([
        this.prisma.excuseRequest.findMany({
          where: {
            attendanceRecord: {
              session: {
                subject: { facultyId },
              },
            },
          },
          include: {
            student: { select: { id: true, idNumber: true, fullName: true } },
            reviewer: { select: { fullName: true } },
            attendanceRecord: {
              include: {
                session: {
                  include: {
                    subject: {
                      select: {
                        id: true,
                        subjectCode: true,
                        subjectName: true,
                      },
                    },
                  },
                },
              },
            },
          },
          orderBy: { id: 'desc' },
        }),
        this.prisma.appointment.findMany({
          where: { adviserId: facultyId },
          include: {
            student: { select: { id: true, idNumber: true, fullName: true } },
            status: { select: { statusName: true } },
            earlyWarning: {
              include: {
                enrollment: {
                  include: {
                    subject: {
                      select: { subjectCode: true, subjectName: true },
                    },
                  },
                },
              },
            },
          },
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.earlyWarning.findMany({
          where: {
            warningStatus: { in: OPEN_WARNING_STATUSES },
            enrollment: {
              subject: { facultyId },
            },
          },
          select: {
            id: true,
            warningStatus: true,
            riskLevel: true,
            enrollment: {
              select: {
                studentId: true,
                subjectId: true,
              },
            },
          },
        }),
        this.prisma.notification.findMany({
          where: {
            userId: facultyId,
            type: 'EXCUSE_SUBMITTED',
          },
          orderBy: { createdAt: 'desc' },
        }),
      ]);

    const studentIds = [
      ...new Set(excuseRows.map((row) => row.student.id)),
    ];
    const reviewNotifications =
      studentIds.length > 0
        ? await this.prisma.notification.findMany({
            where: {
              userId: { in: studentIds },
              type: 'EXCUSE_REVIEW',
            },
            orderBy: { createdAt: 'desc' },
          })
        : [];

    const submittedAtByExcuseId = new Map<number, string>();
    for (const notif of submittedNotifications) {
      const match = notif.message.match(EXCUSE_TAG_REGEX);
      if (!match) continue;
      const excuseId = Number(match[1]);
      if (!submittedAtByExcuseId.has(excuseId)) {
        submittedAtByExcuseId.set(excuseId, notif.createdAt.toISOString());
      }
    }

    const responseByExcuseId = new Map<number, string>();
    for (const notif of reviewNotifications) {
      const match = notif.message.match(EXCUSE_TAG_REGEX);
      if (!match) continue;
      const excuseId = Number(match[1]);
      if (!responseByExcuseId.has(excuseId) && match[2]) {
        responseByExcuseId.set(excuseId, match[2]);
      }
    }

    const priorityByStudentSubject = new Map<string, DerivedConcernPriority>();
    const priorityByStudent = new Map<number, DerivedConcernPriority>();
    const priorityByWarningId = new Map<number, DerivedConcernPriority>();

    for (const warning of openWarnings) {
      const p = this.derivePriorityFromWarning(
        warning.warningStatus,
        warning.riskLevel,
      );
      priorityByWarningId.set(warning.id, p);

      const pairKey = `${warning.enrollment.studentId}-${warning.enrollment.subjectId}`;
      const existingPair = priorityByStudentSubject.get(pairKey);
      if (!existingPair || this.rankPriority(p) > this.rankPriority(existingPair)) {
        priorityByStudentSubject.set(pairKey, p);
      }

      const existingStudent = priorityByStudent.get(warning.enrollment.studentId);
      if (
        !existingStudent ||
        this.rankPriority(p) > this.rankPriority(existingStudent)
      ) {
        priorityByStudent.set(warning.enrollment.studentId, p);
      }
    }

    const excuseRequests: TeacherExcuseRequestItem[] = excuseRows.map((row) => {
      const subject = row.attendanceRecord.session.subject;
      const pairKey = `${row.student.id}-${subject.id}`;
      const priority = priorityByStudentSubject.get(pairKey) ?? 'Low';

      return {
        id: row.id,
        attendanceRecordId: row.attendanceRecordId,
        studentId: row.student.id,
        studentNumber: row.student.idNumber,
        studentName: row.student.fullName,
        subjectId: subject.id,
        subjectCode: subject.subjectCode,
        subjectName: subject.subjectName,
        sessionDate: formatDateOnly(row.attendanceRecord.session.sessionDate),
        attendanceStatus: this.toDisplayAttendanceStatus(
          row.attendanceRecord.status,
        ),
        isSessionLocked: row.attendanceRecord.session.isAttendanceLocked,
        reason: row.reason,
        attachmentUrl: row.attachmentUrl,
        status: row.status,
        displayStatus: this.toDisplayExcuseStatus(row.status),
        priority,
        submittedAt:
          submittedAtByExcuseId.get(row.id) ??
          row.attendanceRecord.recordedAt.toISOString(),
        reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
        reviewerName: row.reviewer?.fullName ?? null,
        teacherResponse: responseByExcuseId.get(row.id) ?? null,
      };
    });

    const appointments: TeacherAppointmentItem[] = appointmentRows.map(
      (row) => {
        const priority =
          (row.earlyWarningId
            ? priorityByWarningId.get(row.earlyWarningId)
            : undefined) ??
          priorityByStudent.get(row.student.id) ??
          'Low';

        return {
          id: row.id,
          studentId: row.student.id,
          studentNumber: row.student.idNumber,
          studentName: row.student.fullName,
          earlyWarningId: row.earlyWarningId,
          earlyWarningSubjectCode:
            row.earlyWarning?.enrollment.subject.subjectCode ?? null,
          earlyWarningSubjectName:
            row.earlyWarning?.enrollment.subject.subjectName ?? null,
          scheduledAt: row.scheduledAt.toISOString(),
          purpose: row.purpose,
          notes: row.notes,
          status: row.status.statusName,
          priority,
          createdAt: row.createdAt.toISOString(),
          updatedAt: row.updatedAt.toISOString(),
        };
      },
    );

    const pendingExcuses = excuseRequests.filter(
      (e) => e.status === 'pending',
    ).length;
    const pendingAppointments = appointments.filter(
      (a) => a.status === 'Pending',
    ).length;
    const completedItems =
      excuseRequests.filter(
        (e) => e.status === 'approved' || e.status === 'rejected',
      ).length +
      appointments.filter(
        (a) => a.status === 'Completed' || a.status === 'Cancelled',
      ).length;

    return {
      summary: {
        totalItems: excuseRequests.length + appointments.length,
        pendingExcuses,
        pendingAppointments,
        completedItems,
      },
      excuseRequests,
      appointments,
    };
  }

  async reviewExcuseRequest(
    facultyId: number,
    excuseId: number,
    dto: ReviewExcuseRequestDto,
  ) {
    const excuse = await this.prisma.excuseRequest.findUnique({
      where: { id: excuseId },
      include: {
        attendanceRecord: {
          include: {
            session: {
              include: {
                subject: {
                  select: {
                    id: true,
                    facultyId: true,
                    subjectCode: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!excuse) {
      throw new NotFoundException('Excuse request was not found.');
    }

    if (excuse.attendanceRecord.session.subject.facultyId !== facultyId) {
      throw new ForbiddenException(
        'You are not authorized to review this excuse request.',
      );
    }

    const targetStatus =
      dto.status === 'approved' ? ExcuseStatus.approved : ExcuseStatus.rejected;

    const responseText =
      dto.responseNote?.trim() ||
      (targetStatus === ExcuseStatus.approved
        ? 'Excuse request approved and attendance updated to Excused.'
        : 'Excuse request declined after review.');

    const result = await this.prisma.$transaction(async (tx) => {
      const updatedExcuse = await tx.excuseRequest.update({
        where: { id: excuseId },
        data: {
          status: targetStatus,
          reviewedBy: facultyId,
          reviewedAt: new Date(),
        },
      });

      let attendanceUpdated = false;
      let earlyWarningSynced = false;

      if (
        targetStatus === ExcuseStatus.approved &&
        excuse.attendanceRecord.status !== AttendanceStatus.excused &&
        excuse.attendanceRecord.session.status !== SessionStatus.no_class
      ) {
        const lockNote = excuse.attendanceRecord.session.isAttendanceLocked
          ? ' (locked session)'
          : '';
        const auditDetail = dto.responseNote?.trim() || excuse.reason;

        await tx.attendanceRecord.update({
          where: { id: excuse.attendanceRecordId },
          data: {
            status: AttendanceStatus.excused,
            markedBy: facultyId,
          },
        });

        await tx.attendanceAuditLog.create({
          data: {
            attendanceRecordId: excuse.attendanceRecordId,
            oldStatus: excuse.attendanceRecord.status,
            newStatus: AttendanceStatus.excused,
            changedBy: facultyId,
            reason: `Excuse #${excuseId} approved${lockNote}: ${auditDetail}`.slice(
              0,
              255,
            ),
          },
        });

        await this.teacherDashboardService.syncEarlyWarningForEnrollment(
          tx,
          excuse.attendanceRecord.enrollmentId,
        );

        attendanceUpdated = true;
        earlyWarningSynced = true;
      }

      await tx.notification.create({
        data: {
          userId: excuse.studentId,
          type: 'EXCUSE_REVIEW',
          message: `[Excuse #${excuseId}] ${responseText}`.slice(0, 255),
        },
      });

      return { updatedExcuse, attendanceUpdated, earlyWarningSynced };
    });

    return {
      success: true as const,
      message:
        targetStatus === ExcuseStatus.approved
          ? result.attendanceUpdated
            ? 'Excuse request approved and attendance updated to Excused.'
            : 'Excuse request approved.'
          : 'Excuse request rejected.',
      data: {
        id: result.updatedExcuse.id,
        status: result.updatedExcuse.status,
        attendanceUpdated: result.attendanceUpdated,
        earlyWarningSynced: result.earlyWarningSynced,
        teacherResponse: responseText,
      },
    };
  }

  async updateAppointment(
    facultyId: number,
    appointmentId: number,
    dto: UpdateAppointmentDto,
  ) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: { status: true },
    });

    if (!appointment) {
      throw new NotFoundException('Consultation appointment was not found.');
    }

    if (appointment.adviserId !== facultyId) {
      throw new ForbiddenException(
        'You are not authorized to manage this consultation appointment.',
      );
    }

    let nextScheduledAt: Date | undefined;
    if (dto.scheduledAt !== undefined) {
      const parsed = new Date(dto.scheduledAt);
      if (Number.isNaN(parsed.getTime())) {
        throw new BadRequestException(
          'scheduledAt must be a valid date and time.',
        );
      }
      nextScheduledAt = parsed;
    }

    const targetStatusRow = await this.ensureAppointmentStatus(dto.status);

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.appointment.update({
        where: { id: appointmentId },
        data: {
          statusId: targetStatusRow.id,
          ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
          ...(nextScheduledAt ? { scheduledAt: nextScheduledAt } : {}),
        },
      });

      const noteSnippet = dto.notes ? ` — ${dto.notes}` : '';
      const message =
        `[Appointment #${appointmentId}] Status updated to ${dto.status}${noteSnippet}`.slice(
          0,
          255,
        );

      await tx.notification.create({
        data: {
          userId: appointment.studentId,
          type: 'APPOINTMENT_UPDATE',
          message,
        },
      });

      return saved;
    });

    return {
      success: true as const,
      message: `Consultation appointment updated to ${dto.status}.`,
      data: {
        id: updated.id,
        status: targetStatusRow.statusName,
        scheduledAt: updated.scheduledAt.toISOString(),
        notes: updated.notes,
      },
    };
  }
}
