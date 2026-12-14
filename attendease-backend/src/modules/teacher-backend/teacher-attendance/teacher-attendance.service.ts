import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { AttendanceStatus, SessionStatus } from '@prisma/client';
import { getTodayManilaDateString } from '../../../common/utils/date.util.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { TeacherDashboardService } from '../teacher-dashboard/teacher-dashboard.service.js';
import { AttendanceFilterDto } from './dto/attendance-filter.dto.js';
import {
  BulkUpdateAttendanceDto,
  UpdateAttendanceDto,
} from './dto/update-attendance.dto.js';
import {
  AttendanceRegisterResponse,
  AttendanceSummary,
  AttendanceUpdateResponse,
  BulkAttendanceUpdateResponse,
  LockSessionResponse,
  SingleAttendanceRecordResponse,
} from './interfaces/attendance-response.interface.js';

@Injectable()
export class TeacherAttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly teacherDashboardService: TeacherDashboardService,
  ) {}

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
        'You are not authorized to access attendance records for this subject.',
      );
    }

    return subject;
  }

  private emptySummary(): AttendanceSummary {
    return {
      present: 0,
      absent: 0,
      late: 0,
      excused: 0,
      total: 0,
    };
  }

  async getAssignedSubjects(facultyId: number) {
    return this.teacherDashboardService.getAssignedSubjects(facultyId);
  }

  async getAttendanceRecords(
    facultyId: number,
    query: AttendanceFilterDto,
  ): Promise<AttendanceRegisterResponse> {
    const subject = await this.verifySubjectOwnership(
      facultyId,
      query.subjectId,
    );
    const targetDate = this.parseDateOnly(query.classDate);
    const page = query.page ?? 1;
    const limit = query.limit ?? 8;

    const subjectPayload = {
      id: subject.id,
      code: subject.subjectCode,
      name: subject.subjectName,
      section: subject.section,
      schedule: subject.schedule,
      room: subject.room,
    };

    const session = await this.prisma.classSession.findUnique({
      where: {
        subjectId_sessionDate: {
          subjectId: subject.id,
          sessionDate: targetDate,
        },
      },
    });

    // Never fabricate attendance rows for unscheduled or cancelled (No Class) dates
    if (!session || session.status === SessionStatus.no_class) {
      const message = !session
        ? 'No scheduled class session found for this date.'
        : `No Class on this date${session.cancellationReason ? ` (${session.cancellationReason})` : ''}.`;

      return {
        success: true,
        message,
        subject: subjectPayload,
        classDate: query.classDate,
        sessionStatus: session ? 'no_class' : 'unscheduled',
        isLocked: session?.isAttendanceLocked ?? false,
        summary: this.emptySummary(),
        records: [],
        pagination: {
          currentPage: page,
          limit,
          totalRecords: 0,
          totalPages: 0,
          hasNextPage: false,
          hasPreviousPage: false,
        },
      };
    }

    // Build filter for the table (student search applies only to records & pagination, not summary)
    const searchTerm = query.studentId?.trim();
    const recordWhere = {
      sessionId: session.id,
      ...(searchTerm
        ? {
            enrollment: {
              student: {
                OR: [
                  {
                    idNumber: {
                      contains: searchTerm,
                      mode: 'insensitive' as const,
                    },
                  },
                  {
                    fullName: {
                      contains: searchTerm,
                      mode: 'insensitive' as const,
                    },
                  },
                ],
              },
            },
          }
        : {}),
    };

    const [groupedSummary, totalRecords, records] = await Promise.all([
      // Full-session summary (unaffected by pagination or student search)
      this.prisma.attendanceRecord.groupBy({
        by: ['status'],
        where: { sessionId: session.id },
        _count: { _all: true },
      }),
      this.prisma.attendanceRecord.count({ where: recordWhere }),
      this.prisma.attendanceRecord.findMany({
        where: recordWhere,
        include: {
          enrollment: {
            include: {
              student: {
                select: {
                  id: true,
                  idNumber: true,
                  fullName: true,
                },
              },
            },
          },
        },
        orderBy: {
          enrollment: {
            student: { fullName: 'asc' },
          },
        },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    const summary = this.emptySummary();
    for (const row of groupedSummary) {
      summary[row.status] = row._count._all;
      summary.total += row._count._all;
    }

    const totalPages = totalRecords === 0 ? 0 : Math.ceil(totalRecords / limit);

    return {
      success: true,
      message:
        records.length === 0
          ? 'No matching attendance records found.'
          : 'Attendance records retrieved successfully.',
      subject: subjectPayload,
      classDate: query.classDate,
      sessionStatus: session.status,
      isLocked: session.isAttendanceLocked,
      summary,
      records: records.map((record) => ({
        attendanceId: record.id,
        studentId: record.enrollment.student.id,
        studentNumber: record.enrollment.student.idNumber,
        studentName: record.enrollment.student.fullName,
        classDate: this.formatDateOnly(session.sessionDate),
        status: this.formatDisplayStatus(record.status),
        remarks: record.remarks,
      })),
      pagination: {
        currentPage: page,
        limit,
        totalRecords,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1 && totalPages > 0,
      },
    };
  }

  async getAttendanceRecordById(
    facultyId: number,
    attendanceId: number,
  ): Promise<SingleAttendanceRecordResponse> {
    const record = await this.prisma.attendanceRecord.findUnique({
      where: { id: attendanceId },
      include: {
        enrollment: {
          include: {
            student: {
              select: { id: true, idNumber: true, fullName: true },
            },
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
      throw new NotFoundException('Attendance record was not found.');
    }

    if (record.session.subject.facultyId !== facultyId) {
      throw new ForbiddenException(
        'You are not authorized to access this attendance record.',
      );
    }

    return {
      attendanceId: record.id,
      studentId: record.enrollment.student.id,
      studentNumber: record.enrollment.student.idNumber,
      studentName: record.enrollment.student.fullName,
      subject: {
        id: record.session.subject.id,
        code: record.session.subject.subjectCode,
        name: record.session.subject.subjectName,
      },
      classDate: this.formatDateOnly(record.session.sessionDate),
      status: this.formatDisplayStatus(record.status),
      remarks: record.remarks,
      isLocked: record.session.isAttendanceLocked,
    };
  }

  async updateAttendanceRecord(
    facultyId: number,
    attendanceId: number,
    dto: UpdateAttendanceDto,
  ): Promise<AttendanceUpdateResponse> {
    const existing = await this.prisma.attendanceRecord.findUnique({
      where: { id: attendanceId },
      include: {
        enrollment: {
          include: {
            student: {
              select: { id: true, idNumber: true, fullName: true },
            },
          },
        },
        session: {
          include: {
            subject: {
              select: { id: true, facultyId: true },
            },
          },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException('Attendance record was not found.');
    }

    if (existing.session.subject.facultyId !== facultyId) {
      throw new ForbiddenException(
        'You are not authorized to modify this attendance record.',
      );
    }

    if (existing.session.status === SessionStatus.no_class) {
      throw new BadRequestException(
        'Cannot modify attendance for a cancelled (No Class) session.',
      );
    }

    if (existing.session.isAttendanceLocked) {
      throw new ConflictException(
        'Cannot modify attendance: this class session is locked.',
      );
    }

    if (
      this.formatDateOnly(existing.session.sessionDate) >
      getTodayManilaDateString()
    ) {
      throw new BadRequestException(
        'Cannot modify attendance for a future class date. Attendance opens on the scheduled session date.',
      );
    }

    const newStatus = dto.status as AttendanceStatus;

    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.attendanceRecord.update({
          where: { id: attendanceId },
          data: {
            status: newStatus,
            ...(dto.remarks !== undefined ? { remarks: dto.remarks } : {}),
            markedBy: facultyId,
          },
        });

        if (existing.status !== newStatus) {
          await tx.attendanceAuditLog.create({
            data: {
              attendanceRecordId: existing.id,
              oldStatus: existing.status,
              newStatus,
              changedBy: facultyId,
              reason: dto.reason ?? 'Updated via Teacher Attendance Register',
            },
          });
        }

        const earlyWarningTriggered =
          await this.teacherDashboardService.syncEarlyWarningForEnrollment(
            tx,
            existing.enrollmentId,
          );

        return { updated, earlyWarningTriggered };
      });

      return {
        success: true,
        message: 'Attendance record successfully updated.',
        data: {
          attendanceId: result.updated.id,
          studentId: existing.enrollment.student.id,
          studentName: existing.enrollment.student.fullName,
          studentNumber: existing.enrollment.student.idNumber,
          classDate: this.formatDateOnly(existing.session.sessionDate),
          status: this.formatDisplayStatus(result.updated.status),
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

      throw new InternalServerErrorException(
        'Unable to update attendance record at this time. Please try again.',
      );
    }
  }

  async bulkUpdateAttendanceRecords(
    facultyId: number,
    dto: BulkUpdateAttendanceDto,
  ): Promise<BulkAttendanceUpdateResponse> {
    await this.verifySubjectOwnership(facultyId, dto.subjectId);
    const targetDate = this.parseDateOnly(dto.classDate);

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
        'No scheduled class session found for the selected subject and date.',
      );
    }

    if (session.status === SessionStatus.no_class) {
      throw new BadRequestException(
        'Cannot save attendance changes for a cancelled (No Class) session.',
      );
    }

    if (session.isAttendanceLocked) {
      throw new ConflictException(
        'Cannot save attendance changes: this class session is locked.',
      );
    }

    if (dto.classDate > getTodayManilaDateString()) {
      throw new BadRequestException(
        'Cannot save attendance changes for a future class date. Attendance opens on the scheduled session date.',
      );
    }

    // Reject duplicate attendanceIds inside the same payload
    const requestedIds = dto.records.map((item) => item.attendanceId);
    if (new Set(requestedIds).size !== requestedIds.length) {
      throw new BadRequestException(
        'Duplicate attendanceId entries found in the batch request.',
      );
    }

    const existingRecords = await this.prisma.attendanceRecord.findMany({
      where: {
        id: { in: requestedIds },
        sessionId: session.id,
      },
      include: {
        enrollment: {
          include: {
            student: {
              select: { id: true, idNumber: true, fullName: true },
            },
          },
        },
      },
    });

    if (existingRecords.length !== requestedIds.length) {
      throw new BadRequestException(
        'One or more attendance records do not exist or do not belong to the selected class session.',
      );
    }

    const existingMap = new Map(existingRecords.map((rec) => [rec.id, rec]));

    try {
      const updatedItems = await this.prisma.$transaction(async (tx) => {
        const results: BulkAttendanceUpdateResponse['data']['records'] = [];

        for (const item of dto.records) {
          const current = existingMap.get(item.attendanceId)!;
          const newStatus = item.status as AttendanceStatus;

          const updated = await tx.attendanceRecord.update({
            where: { id: current.id },
            data: {
              status: newStatus,
              ...(item.remarks !== undefined ? { remarks: item.remarks } : {}),
              markedBy: facultyId,
            },
          });

          if (current.status !== newStatus) {
            await tx.attendanceAuditLog.create({
              data: {
                attendanceRecordId: current.id,
                oldStatus: current.status,
                newStatus,
                changedBy: facultyId,
                reason:
                  item.reason ?? 'Bulk updated via Teacher Attendance Register',
              },
            });
          }

          const earlyWarningTriggered =
            await this.teacherDashboardService.syncEarlyWarningForEnrollment(
              tx,
              current.enrollmentId,
            );

          results.push({
            attendanceId: updated.id,
            studentId: current.enrollment.student.id,
            studentName: current.enrollment.student.fullName,
            studentNumber: current.enrollment.student.idNumber,
            status: this.formatDisplayStatus(updated.status),
            earlyWarningTriggered,
          });
        }

        return results;
      });

      return {
        success: true,
        message: 'Attendance changes saved successfully.',
        data: {
          subjectId: dto.subjectId,
          classDate: dto.classDate,
          updatedCount: updatedItems.length,
          records: updatedItems,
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

      throw new InternalServerErrorException(
        'Unable to save attendance changes at this time. Please try again.',
      );
    }
  }

  async lockSession(
    facultyId: number,
    sessionId: number,
  ): Promise<LockSessionResponse> {
    const session = await this.prisma.classSession.findUnique({
      where: { id: sessionId },
      include: {
        subject: {
          select: {
            id: true,
            facultyId: true,
            subjectCode: true,
            subjectName: true,
          },
        },
        _count: {
          select: { attendanceRecords: true },
        },
      },
    });

    if (!session) {
      throw new NotFoundException('Class session was not found.');
    }

    if (session.subject.facultyId !== facultyId) {
      throw new ForbiddenException(
        'You are not authorized to finalize or lock this class session.',
      );
    }

    if (session.status === SessionStatus.no_class) {
      throw new BadRequestException(
        'Cannot finalize and lock a cancelled (No Class) session.',
      );
    }

    const sessionDateStr = this.formatDateOnly(session.sessionDate);
    if (sessionDateStr > getTodayManilaDateString()) {
      throw new BadRequestException(
        'Cannot finalize and lock a future class session.',
      );
    }

    if (session.isAttendanceLocked) {
      throw new ConflictException(
        'This class session is already finalized and locked.',
      );
    }

    const updated = await this.prisma.classSession.update({
      where: { id: session.id },
      data: {
        isAttendanceLocked: true,
        ...(session.status === SessionStatus.scheduled &&
        session._count.attendanceRecords > 0
          ? { status: SessionStatus.held }
          : {}),
      },
    });

    return {
      success: true,
      message:
        'Class session finalized and locked. Only approved excuse requests can update attendance afterward.',
      data: {
        sessionId: updated.id,
        subjectId: session.subject.id,
        subjectCode: session.subject.subjectCode,
        subjectName: session.subject.subjectName,
        classDate: this.formatDateOnly(updated.sessionDate),
        sessionStatus: updated.status,
        isLocked: updated.isAttendanceLocked,
        recordedCount: session._count.attendanceRecords,
      },
    };
  }
}