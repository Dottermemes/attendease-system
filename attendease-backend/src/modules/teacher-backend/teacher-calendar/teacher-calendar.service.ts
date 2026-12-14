import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, SessionStatus } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { TeacherDashboardService } from '../teacher-dashboard/teacher-dashboard.service.js';
import {
  CalendarSessionsQueryDto,
  CancelledClassesQueryDto,
} from './dto/calendar-query.dto.js';
import {
  AllSessionsQueryDto,
  CreateSessionDto,
  UpdateSessionDto,
} from './dto/manage-session.dto.js';
import { MarkNoClassDto } from './dto/mark-no-class.dto.js';
import {
  AllClassSessionsResponse,
  CalendarDisplayStatus,
  CalendarSessionItem,
  CalendarSessionsResponse,
  CancelledClassesResponse,
  CancelledClassItem,
  CreateSessionResponse,
  ManagedClassSessionItem,
  ManagedSessionDisplayStatus,
  MarkNoClassResponse,
  RestoreSessionResponse,
  UpdateSessionResponse,
} from './interfaces/calendar-response.interface.js';

@Injectable()
export class TeacherCalendarService {
  private readonly logger = new Logger(TeacherCalendarService.name);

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

  private formatTimeOnly(date: Date | null): string | null {
    if (!date) return null;
    return date.toISOString().slice(11, 16);
  }

  private parseTimeOnly(timeStr: string): Date {
    const [hours, minutes] = timeStr.split(':').map(Number);
    return new Date(Date.UTC(1970, 0, 1, hours, minutes, 0));
  }

  private toManagedDisplayStatus(
    status: SessionStatus,
  ): ManagedSessionDisplayStatus {
    if (status === SessionStatus.held) return 'Held';
    if (status === SessionStatus.no_class) return 'No Class';
    return 'Scheduled';
  }

  private getCurrentMonthString(): string {
    const now = new Date();
    const manilaOffsetMs = 8 * 60 * 60 * 1000;
    return new Date(now.getTime() + manilaOffsetMs).toISOString().slice(0, 7);
  }

  private getMonthDateRange(monthStr: string): { start: Date; end: Date } {
    const [year, month] = monthStr.split('-').map(Number);
    const start = new Date(Date.UTC(year, month - 1, 1));
    const end = new Date(Date.UTC(year, month, 1));
    return { start, end };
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
        'You are not authorized to access or manage the calendar for this subject.',
      );
    }

    return subject;
  }

  async getAssignedSubjects(facultyId: number) {
    return this.teacherDashboardService.getAssignedSubjects(facultyId);
  }

  async getCalendarSessions(
    facultyId: number,
    query: CalendarSessionsQueryDto,
  ): Promise<CalendarSessionsResponse> {
    const subject = await this.verifySubjectOwnership(
      facultyId,
      query.subjectId,
    );
    const targetMonth = query.month ?? this.getCurrentMonthString();
    const { start, end } = this.getMonthDateRange(targetMonth);

    const sessions = await this.prisma.classSession.findMany({
      where: {
        subjectId: subject.id,
        sessionDate: {
          gte: start,
          lt: end,
        },
      },
      orderBy: { sessionDate: 'asc' },
    });

    const sessionIds = sessions.map((s) => s.id);
    const groupedCounts =
      sessionIds.length > 0
        ? await this.prisma.attendanceRecord.groupBy({
            by: ['sessionId'],
            where: { sessionId: { in: sessionIds } },
            _count: { _all: true },
          })
        : [];

    const countBySessionId = new Map<number, number>(
      groupedCounts.map((row) => [row.sessionId, row._count._all]),
    );

    let recordedSessions = 0;
    let notRecordedSessions = 0;
    let cancelledSessions = 0;

    const mappedSessions: CalendarSessionItem[] = [];
    const cancelledClasses: CancelledClassItem[] = [];

    for (const session of sessions) {
      const recordedCount = countBySessionId.get(session.id) ?? 0;
      const dateStr = this.formatDateOnly(session.sessionDate);

      let displayStatus: CalendarDisplayStatus;
      if (session.status === SessionStatus.no_class) {
        displayStatus = 'no_class';
        cancelledSessions++;
        cancelledClasses.push({
          sessionId: session.id,
          date: dateStr,
          subjectId: subject.id,
          subjectCode: subject.subjectCode,
          subjectName: subject.subjectName,
          reason: session.cancellationReason,
          status: 'No Class',
          isLocked: session.isAttendanceLocked,
        });
      } else if (recordedCount > 0) {
        displayStatus = 'recorded';
        recordedSessions++;
      } else {
        displayStatus = 'not_recorded';
        notRecordedSessions++;
      }

      mappedSessions.push({
        sessionId: session.id,
        date: dateStr,
        startTime: this.formatTimeOnly(session.startTime),
        endTime: this.formatTimeOnly(session.endTime),
        sessionStatus: session.status,
        displayStatus,
        recordedCount,
        cancellationReason: session.cancellationReason,
        isLocked: session.isAttendanceLocked,
      });
    }

    return {
      subject: {
        id: subject.id,
        code: subject.subjectCode,
        name: subject.subjectName,
        section: subject.section,
        schedule: subject.schedule,
        room: subject.room,
      },
      month: targetMonth,
      summary: {
        totalSessions: sessions.length,
        recordedSessions,
        notRecordedSessions,
        cancelledSessions,
      },
      sessions: mappedSessions,
      cancelledClasses,
    };
  }

  async getCancelledClasses(
    facultyId: number,
    query: CancelledClassesQueryDto,
  ): Promise<CancelledClassesResponse> {
    if (query.subjectId !== undefined) {
      await this.verifySubjectOwnership(facultyId, query.subjectId);
    }

    const targetMonth = query.month ?? this.getCurrentMonthString();
    const { start, end } = this.getMonthDateRange(targetMonth);

    const cancelledSessions = await this.prisma.classSession.findMany({
      where: {
        status: SessionStatus.no_class,
        sessionDate: {
          gte: start,
          lt: end,
        },
        ...(query.subjectId !== undefined
          ? { subjectId: query.subjectId }
          : { subject: { facultyId } }),
      },
      include: {
        subject: {
          select: {
            id: true,
            subjectCode: true,
            subjectName: true,
          },
        },
      },
      orderBy: [{ sessionDate: 'asc' }, { subject: { subjectCode: 'asc' } }],
    });

    const cancelledClasses: CancelledClassItem[] = cancelledSessions.map(
      (session) => ({
        sessionId: session.id,
        date: this.formatDateOnly(session.sessionDate),
        subjectId: session.subject.id,
        subjectCode: session.subject.subjectCode,
        subjectName: session.subject.subjectName,
        reason: session.cancellationReason,
        status: 'No Class',
        isLocked: session.isAttendanceLocked,
      }),
    );

    return {
      month: targetMonth,
      subjectId: query.subjectId ?? null,
      totalCancelled: cancelledClasses.length,
      cancelledClasses,
    };
  }

  async markNoClass(
    facultyId: number,
    dto: MarkNoClassDto,
  ): Promise<MarkNoClassResponse> {
    const subject = await this.verifySubjectOwnership(facultyId, dto.subjectId);
    const targetDate = this.parseDateOnly(dto.classDate);

    const session = await this.prisma.classSession.findUnique({
      where: {
        subjectId_sessionDate: {
          subjectId: subject.id,
          sessionDate: targetDate,
        },
      },
    });

    if (!session) {
      throw new BadRequestException(
        'Only scheduled class dates can be cancelled. No class session exists on this date.',
      );
    }

    if (session.status === SessionStatus.no_class) {
      throw new ConflictException(
        'This class session is already marked as No Class.',
      );
    }

    if (session.isAttendanceLocked) {
      throw new ConflictException(
        'Cannot cancel this session because attendance is already locked.',
      );
    }

    const existingRecordsCount = await this.prisma.attendanceRecord.count({
      where: { sessionId: session.id },
    });

    if (existingRecordsCount > 0 && !dto.confirmExistingRecords) {
      throw new ConflictException(
        `This session already has ${existingRecordsCount} recorded attendance entry(s). Review existing records and pass confirmExistingRecords: true to mark it as No Class.`,
      );
    }

    try {
      const earlyWarningsSynced = await this.prisma.$transaction(async (tx) => {
        await tx.classSession.update({
          where: { id: session.id },
          data: {
            status: SessionStatus.no_class,
            cancellationReason: dto.reason,
          },
        });

        const enrollments = await tx.enrollment.findMany({
          where: { subjectId: subject.id },
          select: { id: true },
        });

        for (const enrollment of enrollments) {
          await this.teacherDashboardService.syncEarlyWarningForEnrollment(
            tx,
            enrollment.id,
          );
        }

        return enrollments.length > 0;
      });

      return {
        success: true,
        message: 'Class session marked as No Class.',
        data: {
          sessionId: session.id,
          subjectId: subject.id,
          subjectCode: subject.subjectCode,
          subjectName: subject.subjectName,
          date: dto.classDate,
          status: 'No Class',
          reason: dto.reason,
          existingRecordsCount,
          earlyWarningsSynced,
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
        'Unable to mark class session as No Class at this time. Please try again.',
      );
    }
  }

  async restoreSession(
    facultyId: number,
    sessionId: number,
  ): Promise<RestoreSessionResponse> {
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
      },
    });

    if (!session) {
      throw new NotFoundException('Class session was not found.');
    }

    if (session.subject.facultyId !== facultyId) {
      throw new ForbiddenException(
        'You are not authorized to restore this class session.',
      );
    }

    if (session.status !== SessionStatus.no_class) {
      throw new BadRequestException(
        'Only cancelled (No Class) sessions can be restored.',
      );
    }

    if (session.isAttendanceLocked) {
      throw new ConflictException(
        'Cannot restore this class session because it is locked.',
      );
    }

    const recordedCount = await this.prisma.attendanceRecord.count({
      where: { sessionId: session.id },
    });

    const restoredStatus: 'scheduled' | 'held' =
      recordedCount > 0 ? SessionStatus.held : SessionStatus.scheduled;
    const displayStatus: 'recorded' | 'not_recorded' =
      recordedCount > 0 ? 'recorded' : 'not_recorded';

    try {
      const earlyWarningsSynced = await this.prisma.$transaction(async (tx) => {
        await tx.classSession.update({
          where: { id: session.id },
          data: {
            status: restoredStatus,
            cancellationReason: null,
          },
        });

        if (recordedCount === 0) {
          return false;
        }

        const enrollments = await tx.enrollment.findMany({
          where: { subjectId: session.subject.id },
          select: { id: true },
        });

        for (const enrollment of enrollments) {
          await this.teacherDashboardService.syncEarlyWarningForEnrollment(
            tx,
            enrollment.id,
          );
        }

        return enrollments.length > 0;
      });

      return {
        success: true,
        message:
          recordedCount === 0
            ? 'Session restored to Not Recorded. Student attendance must be entered separately.'
            : 'Session restored with existing attendance records.',
        data: {
          sessionId: session.id,
          subjectId: session.subject.id,
          subjectCode: session.subject.subjectCode,
          subjectName: session.subject.subjectName,
          date: this.formatDateOnly(session.sessionDate),
          sessionStatus: restoredStatus,
          displayStatus,
          recordedCount,
          earlyWarningsSynced,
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
        'Unable to restore class session at this time. Please try again.',
      );
    }
  }

  async getAllSessions(
    facultyId: number,
    query: AllSessionsQueryDto,
  ): Promise<AllClassSessionsResponse> {
    if (query.subjectId !== undefined) {
      await this.verifySubjectOwnership(facultyId, query.subjectId);
    }

    const dateRange = query.month
      ? this.getMonthDateRange(query.month)
      : undefined;

    const sessions = await this.prisma.classSession.findMany({
      where: {
        ...(query.subjectId !== undefined
          ? { subjectId: query.subjectId }
          : { subject: { facultyId } }),
        ...(dateRange
          ? {
              sessionDate: {
                gte: dateRange.start,
                lt: dateRange.end,
              },
            }
          : {}),
        ...(query.status ? { status: query.status as SessionStatus } : {}),
      },
      include: {
        subject: {
          select: {
            id: true,
            subjectCode: true,
            subjectName: true,
            section: true,
            schedule: true,
            room: true,
          },
        },
        _count: {
          select: { attendanceRecords: true },
        },
      },
      orderBy: [{ sessionDate: 'asc' }, { subject: { subjectCode: 'asc' } }],
    });

    let scheduledSessions = 0;
    let heldSessions = 0;
    let noClassSessions = 0;

    const mapped: ManagedClassSessionItem[] = sessions.map((session) => {
      if (session.status === SessionStatus.held) heldSessions++;
      else if (session.status === SessionStatus.no_class) noClassSessions++;
      else scheduledSessions++;

      return {
        sessionId: session.id,
        subjectId: session.subject.id,
        subjectCode: session.subject.subjectCode,
        subjectName: session.subject.subjectName,
        section: session.subject.section,
        schedule: session.subject.schedule,
        room: session.subject.room,
        date: this.formatDateOnly(session.sessionDate),
        startTime: this.formatTimeOnly(session.startTime),
        endTime: this.formatTimeOnly(session.endTime),
        sessionStatus: session.status,
        displayStatus: this.toManagedDisplayStatus(session.status),
        cancellationReason: session.cancellationReason,
        isLocked: session.isAttendanceLocked,
        recordedCount: session._count.attendanceRecords,
      };
    });

    return {
      filters: {
        subjectId: query.subjectId ?? null,
        month: query.month ?? null,
        status: query.status ?? null,
      },
      summary: {
        totalSessions: mapped.length,
        scheduledSessions,
        heldSessions,
        noClassSessions,
      },
      sessions: mapped,
    };
  }

  async createSession(
    facultyId: number,
    dto: CreateSessionDto,
  ): Promise<CreateSessionResponse> {
    const subject = await this.verifySubjectOwnership(facultyId, dto.subjectId);
    const targetDate = this.parseDateOnly(dto.sessionDate);

    if (dto.startTime && dto.endTime && dto.startTime >= dto.endTime) {
      throw new BadRequestException('endTime must be later than startTime.');
    }

    const existing = await this.prisma.classSession.findUnique({
      where: {
        subjectId_sessionDate: {
          subjectId: subject.id,
          sessionDate: targetDate,
        },
      },
    });

    if (existing) {
      throw new ConflictException(
        `A class session already exists for ${subject.subjectCode} on ${dto.sessionDate}.`,
      );
    }

    const created = await this.prisma.classSession.create({
      data: {
        subjectId: subject.id,
        sessionDate: targetDate,
        startTime: dto.startTime ? this.parseTimeOnly(dto.startTime) : null,
        endTime: dto.endTime ? this.parseTimeOnly(dto.endTime) : null,
        status: SessionStatus.scheduled,
      },
    });

    return {
      success: true,
      message: 'Class session created successfully.',
      data: {
        sessionId: created.id,
        subjectId: subject.id,
        subjectCode: subject.subjectCode,
        subjectName: subject.subjectName,
        section: subject.section,
        schedule: subject.schedule,
        room: subject.room,
        date: this.formatDateOnly(created.sessionDate),
        startTime: this.formatTimeOnly(created.startTime),
        endTime: this.formatTimeOnly(created.endTime),
        sessionStatus: created.status,
        displayStatus: this.toManagedDisplayStatus(created.status),
        cancellationReason: created.cancellationReason,
        isLocked: created.isAttendanceLocked,
        recordedCount: 0,
      },
    };
  }

  async updateSession(
    facultyId: number,
    sessionId: number,
    dto: UpdateSessionDto,
  ): Promise<UpdateSessionResponse> {
    if (
      dto.sessionDate === undefined &&
      dto.startTime === undefined &&
      dto.endTime === undefined &&
      dto.room === undefined
    ) {
      throw new BadRequestException(
        'Provide at least one field to update: sessionDate, startTime, endTime, or room.',
      );
    }

    const existing = await this.prisma.classSession.findUnique({
      where: { id: sessionId },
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
        _count: {
          select: { attendanceRecords: true },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException('Class session was not found.');
    }

    if (existing.subject.facultyId !== facultyId) {
      throw new ForbiddenException(
        'You are not authorized to reschedule this class session.',
      );
    }

    if (existing.isAttendanceLocked) {
      throw new ConflictException(
        'Cannot reschedule this class session because attendance is locked.',
      );
    }

    if (existing.status === SessionStatus.no_class) {
      throw new BadRequestException(
        'Restore this No Class session before changing its schedule.',
      );
    }

    const nextDate = dto.sessionDate
      ? this.parseDateOnly(dto.sessionDate)
      : existing.sessionDate;
    const currentDateStr = this.formatDateOnly(existing.sessionDate);
    const nextDateStr = this.formatDateOnly(nextDate);
    const dateChanged = nextDateStr !== currentDateStr;

    if (dateChanged) {
      const collision = await this.prisma.classSession.findUnique({
        where: {
          subjectId_sessionDate: {
            subjectId: existing.subjectId,
            sessionDate: nextDate,
          },
        },
      });

      if (collision && collision.id !== existing.id) {
        throw new ConflictException(
          `Another class session already exists for ${existing.subject.subjectCode} on ${nextDateStr}.`,
        );
      }
    }

    const effectiveStart =
      dto.startTime !== undefined
        ? dto.startTime
        : this.formatTimeOnly(existing.startTime);
    const effectiveEnd =
      dto.endTime !== undefined
        ? dto.endTime
        : this.formatTimeOnly(existing.endTime);

    if (effectiveStart && effectiveEnd && effectiveStart >= effectiveEnd) {
      throw new BadRequestException('endTime must be later than startTime.');
    }

    const roomUpdatedOnSubject =
      dto.room !== undefined && dto.room !== existing.subject.room;

    try {
      const result = await this.prisma.$transaction(
        async (tx) => {
          const updatedSession = await tx.classSession.update({
            where: { id: existing.id },
            data: {
              ...(dateChanged ? { sessionDate: nextDate } : {}),
              ...(dto.startTime !== undefined
                ? {
                    startTime: dto.startTime
                      ? this.parseTimeOnly(dto.startTime)
                      : null,
                  }
                : {}),
              ...(dto.endTime !== undefined
                ? {
                    endTime: dto.endTime
                      ? this.parseTimeOnly(dto.endTime)
                      : null,
                  }
                : {}),
            },
          });

          let latestRoom = existing.subject.room;
          if (roomUpdatedOnSubject && dto.room !== undefined) {
            const updatedSubject = await tx.subject.update({
              where: { id: existing.subjectId },
              data: { room: dto.room },
              select: { room: true },
            });
            latestRoom = updatedSubject.room;
          }

          let earlyWarningsSynced = false;
          if (dateChanged && existing._count.attendanceRecords > 0) {
            const enrollments = await tx.enrollment.findMany({
              where: { subjectId: existing.subjectId },
              select: { id: true },
            });

            for (const enrollment of enrollments) {
              await this.teacherDashboardService.syncEarlyWarningForEnrollment(
                tx,
                enrollment.id,
              );
            }

            earlyWarningsSynced = enrollments.length > 0;
          }

          return { updatedSession, latestRoom, earlyWarningsSynced };
        },
        { timeout: 15000 },
      );

      return {
        success: true,
        message: roomUpdatedOnSubject
          ? 'Class session updated. Subject default room was also updated across this subject.'
          : 'Class session schedule updated successfully.',
        roomUpdatedOnSubject,
        earlyWarningsSynced: result.earlyWarningsSynced,
        data: {
          sessionId: result.updatedSession.id,
          subjectId: existing.subject.id,
          subjectCode: existing.subject.subjectCode,
          subjectName: existing.subject.subjectName,
          section: existing.subject.section,
          schedule: existing.subject.schedule,
          room: result.latestRoom,
          date: this.formatDateOnly(result.updatedSession.sessionDate),
          startTime: this.formatTimeOnly(result.updatedSession.startTime),
          endTime: this.formatTimeOnly(result.updatedSession.endTime),
          sessionStatus: result.updatedSession.status,
          displayStatus: this.toManagedDisplayStatus(
            result.updatedSession.status,
          ),
          cancellationReason: result.updatedSession.cancellationReason,
          isLocked: result.updatedSession.isAttendanceLocked,
          recordedCount: existing._count.attendanceRecords,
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
          `Another class session already exists for ${existing.subject.subjectCode} on ${nextDateStr}.`,
        );
      }

      this.logger.error(
        `Failed to update class session #${sessionId}`,
        error instanceof Error ? error.stack : String(error),
      );

      throw new InternalServerErrorException(
        'Unable to update class session at this time. Please try again.',
      );
    }
  }
}