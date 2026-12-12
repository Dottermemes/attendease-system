import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { SessionStatus } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { TeacherDashboardService } from '../teacher-dashboard/teacher-dashboard.service.js';
import { UpdateSubjectDto } from './dto/update-subject.dto.js';
import {
  SubjectDetailsResponse,
  SubjectUpdateResponse,
  TeachingLoadResponse,
} from './interfaces/subject-response.interface.js';

@Injectable()
export class TeacherSubjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly teacherDashboardService: TeacherDashboardService,
  ) {}

  private formatDateOnly(date: Date): string {
    return date.toISOString().slice(0, 10);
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

    if (!subject) {
      throw new NotFoundException('Selected subject was not found.');
    }

    if (subject.facultyId !== facultyId) {
      throw new ForbiddenException(
        'You are not authorized to access or manage this subject.',
      );
    }

    return subject;
  }

  async getTeachingLoad(facultyId: number): Promise<TeachingLoadResponse> {
    const [teacher, subjects, distinctStudents] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: facultyId },
        select: { id: true, fullName: true, role: true },
      }),
      this.prisma.subject.findMany({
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
      }),
      this.prisma.enrollment.findMany({
        where: { subject: { facultyId } },
        distinct: ['studentId'],
        select: { studentId: true },
      }),
    ]);

    if (!teacher) {
      throw new NotFoundException('Authenticated teacher account was not found.');
    }

    const firstTerm = subjects.find((s) => s.enrollments.length > 0)?.enrollments[0];
    const sections = Array.from(new Set(subjects.map((s) => s.section))).sort();

    return {
      teacher: {
        id: teacher.id,
        fullName: teacher.fullName,
        role: teacher.role,
      },
      academicTerm: {
        semester: firstTerm?.semester ?? null,
        academicYear: firstTerm?.academicYear ?? null,
      },
      summary: {
        totalSubjects: subjects.length,
        totalStudents: distinctStudents.length,
        sections,
      },
      subjects: subjects.map((subject) => ({
        id: subject.id,
        code: subject.subjectCode,
        name: subject.subjectName,
        section: subject.section,
        schedule: subject.schedule,
        room: subject.room,
        enrolledCount: subject._count.enrollments,
      })),
    };
  }

  async getSubjectDetails(
    facultyId: number,
    subjectId: number,
    month?: string,
  ): Promise<SubjectDetailsResponse> {
    const subject = await this.verifySubjectOwnership(facultyId, subjectId);
    const targetMonth = month ?? this.getCurrentMonthString();
    const { start, end } = this.getMonthDateRange(targetMonth);

    const [cancelledSessions, latestSession] = await Promise.all([
      this.prisma.classSession.findMany({
        where: {
          subjectId,
          status: SessionStatus.no_class,
          sessionDate: {
            gte: start,
            lt: end,
          },
        },
        orderBy: { sessionDate: 'asc' },
        select: {
          id: true,
          sessionDate: true,
          cancellationReason: true,
        },
      }),
      this.prisma.classSession.findFirst({
        where: {
          subjectId,
          status: { not: SessionStatus.no_class },
        },
        orderBy: { sessionDate: 'desc' },
        select: { sessionDate: true },
      }),
    ]);

    const count = cancelledSessions.length;
    let message = 'No class cancellations this month.';
    if (count === 1) {
      message =
        'One class cancellation this month. This session is excluded from attendance totals.';
    } else if (count > 1) {
      message = `${count} class cancellations this month. These sessions are excluded from attendance totals.`;
    }

    return {
      subject: {
        id: subject.id,
        code: subject.subjectCode,
        name: subject.subjectName,
        section: subject.section,
        schedule: subject.schedule,
        room: subject.room,
        semester: subject.enrollments[0]?.semester ?? null,
        academicYear: subject.enrollments[0]?.academicYear ?? null,
        enrolledCount: subject._count.enrollments,
      },
      latestSessionDate: latestSession
        ? this.formatDateOnly(latestSession.sessionDate)
        : null,
      cancellations: {
        month: targetMonth,
        count,
        message,
        sessions: cancelledSessions.map((session) => ({
          sessionId: session.id,
          date: this.formatDateOnly(session.sessionDate),
          reason: session.cancellationReason,
        })),
      },
    };
  }

  async updateSubject(
    facultyId: number,
    subjectId: number,
    dto: UpdateSubjectDto,
  ): Promise<SubjectUpdateResponse> {
    await this.verifySubjectOwnership(facultyId, subjectId);

    if (
      dto.section === undefined &&
      dto.schedule === undefined &&
      dto.room === undefined
    ) {
      throw new BadRequestException(
        'Provide at least one field to update: section, schedule, or room.',
      );
    }

    const updated = await this.prisma.subject.update({
      where: { id: subjectId },
      data: {
        ...(dto.section !== undefined ? { section: dto.section } : {}),
        ...(dto.schedule !== undefined ? { schedule: dto.schedule } : {}),
        ...(dto.room !== undefined ? { room: dto.room } : {}),
      },
    });

    return {
      success: true,
      message: 'Subject details updated successfully.',
      data: {
        id: updated.id,
        code: updated.subjectCode,
        name: updated.subjectName,
        section: updated.section,
        schedule: updated.schedule,
        room: updated.room,
      },
    };
  }

  async getSubjectStudents(facultyId: number, subjectId: number) {
    return this.teacherDashboardService.getSubjectStudents(facultyId, subjectId);
  }
}