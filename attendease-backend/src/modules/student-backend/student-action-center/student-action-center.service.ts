import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AttendanceStatus,
  ExcuseStatus,
  SessionStatus,
  WarningStatus,
} from '@prisma/client';
import { formatDateOnly } from '../../../common/utils/date.util.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import {
  CreateAppointmentDto,
  CreateExcuseRequestDto,
} from './dto/student-action-center.dto.js';
import type {
  StudentActionCenterResponse,
  StudentActionFacultyOption,
  StudentAppointmentItem,
  StudentExcuseRequestItem,
} from './interfaces/student-action-center-response.interface.js';

const OPEN_WARNING_STATUSES: WarningStatus[] = [
  WarningStatus.active,
  WarningStatus.acknowledged,
  WarningStatus.monitoring,
  WarningStatus.escalated,
];

const EXCUSE_TAG_REGEX = /^\[Excuse #(\d+)\]\s*(.*)$/;

@Injectable()
export class StudentActionCenterService {
  constructor(private readonly prisma: PrismaService) {}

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

  private async ensureAppointmentStatus(statusName: string) {
    return this.prisma.appointmentStatus.upsert({
      where: { statusName },
      update: {},
      create: { statusName },
    });
  }

  async getActionCenter(
    studentId: number,
  ): Promise<StudentActionCenterResponse> {
    const [
      enrollments,
      excuseRows,
      appointmentRows,
      attendanceRows,
      openWarningRows,
      reviewNotifications,
    ] = await Promise.all([
      this.prisma.enrollment.findMany({
        where: { studentId },
        include: {
          subject: {
            include: {
              faculty: {
                select: { id: true, fullName: true, role: true },
              },
            },
          },
        },
        orderBy: { subject: { subjectCode: 'asc' } },
      }),
      this.prisma.excuseRequest.findMany({
        where: { studentId },
        include: {
          reviewer: { select: { fullName: true } },
          attendanceRecord: {
            include: {
              session: {
                include: {
                  subject: {
                    include: {
                      faculty: { select: { id: true, fullName: true } },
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
        where: { studentId },
        include: {
          adviser: { select: { id: true, fullName: true, role: true } },
          status: { select: { statusName: true } },
          earlyWarning: {
            include: {
              enrollment: {
                include: {
                  subject: { select: { subjectCode: true } },
                },
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.attendanceRecord.findMany({
        where: {
          enrollment: { studentId },
          status: { in: [AttendanceStatus.absent, AttendanceStatus.late] },
          session: { status: { not: SessionStatus.no_class } },
        },
        include: {
          session: {
            include: {
              subject: {
                include: {
                  faculty: { select: { fullName: true } },
                },
              },
            },
          },
        },
        orderBy: { session: { sessionDate: 'desc' } },
      }),
      this.prisma.earlyWarning.findMany({
        where: {
          enrollment: { studentId },
          warningStatus: { in: OPEN_WARNING_STATUSES },
        },
        include: {
          enrollment: {
            include: {
              subject: {
                include: {
                  faculty: { select: { id: true, fullName: true } },
                },
              },
            },
          },
        },
        orderBy: { triggeredAt: 'desc' },
      }),
      this.prisma.notification.findMany({
        where: {
          userId: studentId,
          type: 'EXCUSE_REVIEW',
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const facultyIds = [
      ...new Set(enrollments.map((e) => e.subject.faculty.id)),
    ];
    const submittedNotifications =
      facultyIds.length > 0
        ? await this.prisma.notification.findMany({
            where: {
              userId: { in: facultyIds },
              type: 'EXCUSE_SUBMITTED',
            },
            orderBy: { createdAt: 'desc' },
          })
        : [];

    const responseByExcuseId = new Map<number, string>();
    for (const notif of reviewNotifications) {
      const match = notif.message.match(EXCUSE_TAG_REGEX);
      if (!match) continue;
      const excuseId = Number(match[1]);
      if (!responseByExcuseId.has(excuseId) && match[2]) {
        responseByExcuseId.set(excuseId, match[2]);
      }
    }

    const submittedAtByExcuseId = new Map<number, string>();
    for (const notif of submittedNotifications) {
      const match = notif.message.match(EXCUSE_TAG_REGEX);
      if (!match) continue;
      const excuseId = Number(match[1]);
      if (!submittedAtByExcuseId.has(excuseId)) {
        submittedAtByExcuseId.set(excuseId, notif.createdAt.toISOString());
      }
    }

    const pendingRecordIds = new Set<number>();
    const excuseRequests: StudentExcuseRequestItem[] = excuseRows.map((row) => {
      if (row.status === ExcuseStatus.pending) {
        pendingRecordIds.add(row.attendanceRecordId);
      }
      const subject = row.attendanceRecord.session.subject;
      return {
        id: row.id,
        attendanceRecordId: row.attendanceRecordId,
        subjectId: subject.id,
        subjectCode: subject.subjectCode,
        subjectName: subject.subjectName,
        facultyName: subject.faculty.fullName,
        sessionDate: formatDateOnly(row.attendanceRecord.session.sessionDate),
        attendanceStatus: this.toDisplayAttendanceStatus(
          row.attendanceRecord.status,
        ),
        reason: row.reason,
        attachmentUrl: row.attachmentUrl,
        status: row.status,
        displayStatus: this.toDisplayExcuseStatus(row.status),
        submittedAt:
          submittedAtByExcuseId.get(row.id) ??
          row.attendanceRecord.recordedAt.toISOString(),
        reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
        reviewerName: row.reviewer?.fullName ?? null,
        teacherResponse: responseByExcuseId.get(row.id) ?? null,
      };
    });

    const appointments: StudentAppointmentItem[] = appointmentRows.map(
      (row) => ({
        id: row.id,
        adviserId: row.adviser.id,
        adviserName: row.adviser.fullName,
        adviserRole: row.adviser.role,
        earlyWarningId: row.earlyWarningId,
        earlyWarningSubjectCode:
          row.earlyWarning?.enrollment.subject.subjectCode ?? null,
        scheduledAt: row.scheduledAt.toISOString(),
        purpose: row.purpose,
        notes: row.notes,
        status: row.status.statusName,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      }),
    );

    const eligibleAttendanceRecords = attendanceRows.map((rec) => ({
      attendanceRecordId: rec.id,
      subjectId: rec.session.subject.id,
      subjectCode: rec.session.subject.subjectCode,
      subjectName: rec.session.subject.subjectName,
      facultyName: rec.session.subject.faculty.fullName,
      sessionDate: formatDateOnly(rec.session.sessionDate),
      status: (rec.status === AttendanceStatus.late ? 'Late' : 'Absent') as
        | 'Absent'
        | 'Late',
      hasPendingExcuse: pendingRecordIds.has(rec.id),
    }));

    const facultyMap = new Map<number, StudentActionFacultyOption>();
    for (const enrollment of enrollments) {
      const fac = enrollment.subject.faculty;
      const existing = facultyMap.get(fac.id);
      const label = `${enrollment.subject.subjectCode} - ${enrollment.subject.subjectName}`;
      if (existing) {
        if (!existing.subjects.includes(label)) {
          existing.subjects.push(label);
        }
      } else {
        facultyMap.set(fac.id, {
          facultyId: fac.id,
          fullName: fac.fullName,
          role: fac.role,
          subjects: [label],
        });
      }
    }

    const openWarnings = openWarningRows.map((w) => ({
      warningId: w.id,
      subjectId: w.enrollment.subject.id,
      subjectCode: w.enrollment.subject.subjectCode,
      subjectName: w.enrollment.subject.subjectName,
      facultyId: w.enrollment.subject.faculty.id,
      facultyName: w.enrollment.subject.faculty.fullName,
      rangeLabel: w.rangeLabel,
      warningStatus: w.warningStatus,
    }));

    const pendingCount =
      excuseRequests.filter((e) => e.status === 'pending').length +
      appointments.filter((a) => a.status === 'Pending').length;

    const approvedOrConfirmedCount =
      excuseRequests.filter((e) => e.status === 'approved').length +
      appointments.filter(
        (a) => a.status === 'Confirmed' || a.status === 'Completed',
      ).length;

    const closedCount =
      excuseRequests.filter(
        (e) => e.status === 'approved' || e.status === 'rejected',
      ).length +
      appointments.filter(
        (a) => a.status === 'Completed' || a.status === 'Cancelled',
      ).length;

    return {
      summary: {
        totalSubmissions: excuseRequests.length + appointments.length,
        pendingCount,
        approvedOrConfirmedCount,
        closedCount,
      },
      excuseRequests,
      appointments,
      eligibleAttendanceRecords,
      facultyContacts: [...facultyMap.values()],
      openWarnings,
    };
  }

  async createExcuseRequest(studentId: number, dto: CreateExcuseRequestDto) {
    const record = await this.prisma.attendanceRecord.findUnique({
      where: { id: dto.attendanceRecordId },
      include: {
        enrollment: {
          include: {
            student: { select: { id: true, fullName: true } },
          },
        },
        session: {
          include: {
            subject: {
              select: {
                id: true,
                facultyId: true,
                subjectCode: true,
                subjectName: true,
              },
            },
          },
        },
      },
    });

    if (!record) {
      throw new NotFoundException('Selected attendance record was not found.');
    }

    if (record.enrollment.studentId !== studentId) {
      throw new ForbiddenException(
        'You can only submit excuse requests for your own attendance records.',
      );
    }

    if (record.session.status === SessionStatus.no_class) {
      throw new BadRequestException(
        'Excuse requests cannot be submitted for No Class sessions.',
      );
    }

    if (
      record.status !== AttendanceStatus.absent &&
      record.status !== AttendanceStatus.late
    ) {
      throw new BadRequestException(
        'Excuse requests can only be submitted for Absent or Late records.',
      );
    }

    const existingPending = await this.prisma.excuseRequest.findFirst({
      where: {
        attendanceRecordId: record.id,
        studentId,
        status: ExcuseStatus.pending,
      },
    });

    if (existingPending) {
      throw new ConflictException(
        'A pending excuse request already exists for this class session.',
      );
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const excuse = await tx.excuseRequest.create({
        data: {
          attendanceRecordId: record.id,
          studentId,
          reason: dto.reason,
          attachmentUrl: dto.attachmentUrl ?? null,
          status: ExcuseStatus.pending,
        },
      });

      const sessionDate = formatDateOnly(record.session.sessionDate);
      const message =
        `[Excuse #${excuse.id}] ${record.enrollment.student.fullName} submitted an excuse for ${record.session.subject.subjectCode} (${sessionDate}).`.slice(
          0,
          255,
        );

      await tx.notification.create({
        data: {
          userId: record.session.subject.facultyId,
          type: 'EXCUSE_SUBMITTED',
          message,
        },
      });

      return excuse;
    });

    return {
      success: true as const,
      message: 'Excuse request submitted successfully.',
      data: {
        id: created.id,
        attendanceRecordId: created.attendanceRecordId,
        status: created.status,
      },
    };
  }

  async cancelExcuseRequest(studentId: number, excuseId: number) {
    const excuse = await this.prisma.excuseRequest.findUnique({
      where: { id: excuseId },
    });

    if (!excuse) {
      throw new NotFoundException('Excuse request was not found.');
    }

    if (excuse.studentId !== studentId) {
      throw new ForbiddenException(
        'You are not authorized to cancel this excuse request.',
      );
    }

    if (excuse.status !== ExcuseStatus.pending) {
      throw new BadRequestException(
        'Only pending excuse requests can be cancelled.',
      );
    }

    await this.prisma.excuseRequest.delete({
      where: { id: excuseId },
    });

    return {
      success: true as const,
      message: 'Pending excuse request cancelled.',
    };
  }

  async createAppointment(studentId: number, dto: CreateAppointmentDto) {
    const scheduledDate = new Date(dto.scheduledAt);
    if (Number.isNaN(scheduledDate.getTime())) {
      throw new BadRequestException(
        'scheduledAt must be a valid date and time.',
      );
    }

    const enrollmentWithFaculty = await this.prisma.enrollment.findFirst({
      where: {
        studentId,
        subject: { facultyId: dto.adviserId },
      },
      include: {
        student: { select: { fullName: true } },
        subject: {
          select: {
            facultyId: true,
            subjectCode: true,
          },
        },
      },
    });

    if (!enrollmentWithFaculty) {
      throw new ForbiddenException(
        'You can only request consultations with instructors of your enrolled subjects.',
      );
    }

    if (dto.earlyWarningId !== undefined) {
      const warning = await this.prisma.earlyWarning.findUnique({
        where: { id: dto.earlyWarningId },
        include: { enrollment: { select: { studentId: true } } },
      });

      if (!warning || warning.enrollment.studentId !== studentId) {
        throw new BadRequestException(
          'Selected early warning does not belong to your account.',
        );
      }
    }

    const pendingStatus = await this.ensureAppointmentStatus('Pending');

    const created = await this.prisma.$transaction(async (tx) => {
      const appointment = await tx.appointment.create({
        data: {
          studentId,
          adviserId: dto.adviserId,
          earlyWarningId: dto.earlyWarningId ?? null,
          statusId: pendingStatus.id,
          scheduledAt: scheduledDate,
          purpose: dto.purpose,
        },
      });

      const dateLabel = formatDateOnly(scheduledDate);
      const message =
        `[Appointment #${appointment.id}] ${enrollmentWithFaculty.student.fullName} requested a consultation on ${dateLabel}.`.slice(
          0,
          255,
        );

      await tx.notification.create({
        data: {
          userId: dto.adviserId,
          type: 'APPOINTMENT_REQUEST',
          message,
        },
      });

      return appointment;
    });

    return {
      success: true as const,
      message: 'Consultation request submitted successfully.',
      data: {
        id: created.id,
        status: pendingStatus.statusName,
        scheduledAt: created.scheduledAt.toISOString(),
      },
    };
  }

  async cancelAppointment(studentId: number, appointmentId: number) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: { status: true },
    });

    if (!appointment) {
      throw new NotFoundException('Consultation request was not found.');
    }

    if (appointment.studentId !== studentId) {
      throw new ForbiddenException(
        'You are not authorized to cancel this consultation request.',
      );
    }

    if (appointment.status.statusName !== 'Pending') {
      throw new BadRequestException(
        'Only pending consultation requests can be cancelled.',
      );
    }

    const cancelledStatus = await this.ensureAppointmentStatus('Cancelled');

    await this.prisma.appointment.update({
      where: { id: appointmentId },
      data: { statusId: cancelledStatus.id },
    });

    return {
      success: true as const,
      message: 'Consultation request cancelled.',
    };
  }
}
