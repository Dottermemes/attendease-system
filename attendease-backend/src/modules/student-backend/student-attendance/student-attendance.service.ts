import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AttendanceStatus,
  SessionStatus,
  WarningRiskLevel,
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
import { StudentAttendanceQueryDto } from './dto/student-attendance-query.dto.js';
import {
  StudentAttendanceDisplayStatus,
  StudentAttendanceEntry,
  StudentAttendanceRecordsResponse,
  StudentEnrolledSubjectItem,
  StudentFacultyContact,
} from './interfaces/student-attendance-response.interface.js';

const OPEN_WARNING_STATUSES: WarningStatus[] = [
  WarningStatus.active,
  WarningStatus.acknowledged,
  WarningStatus.monitoring,
  WarningStatus.escalated,
];

const ATTENDANCE_FORMULA_TEXT =
  'Attendance = (Present + Late) ÷ recorded sessions. No Class and Not Recorded are excluded.';

@Injectable()
export class StudentAttendanceService {
  constructor(private readonly prisma: PrismaService) {}

  private formatDisplayStatus(
    status: AttendanceStatus,
  ): Exclude<StudentAttendanceDisplayStatus, 'No Class'> {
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
  ): Promise<StudentEnrolledSubjectItem[]> {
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

  async getAttendanceRecords(
    studentId: number,
    query: StudentAttendanceQueryDto,
  ): Promise<StudentAttendanceRecordsResponse> {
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
            facultyId: true,
          },
        },
      },
      orderBy: {
        subject: { subjectCode: 'asc' },
      },
    });

    if (query.subjectId !== undefined) {
      const enrolledInSubject = allEnrollments.some(
        (enrollment) => enrollment.subjectId === query.subjectId,
      );

      if (!enrolledInSubject) {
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

    const scopedEnrollments =
      query.subjectId !== undefined
        ? allEnrollments.filter((e) => e.subjectId === query.subjectId)
        : allEnrollments;

    const allEnrollmentIds = allEnrollments.map((e) => e.id);
    const scopedEnrollmentIds = scopedEnrollments.map((e) => e.id);
    const scopedSubjectIds = scopedEnrollments.map((e) => e.subjectId);

    const targetMonth = query.month ?? getCurrentManilaMonthString();
    const { start, end } = getMonthDateRange(targetMonth);

    const [
      facultyNameById,
      allWarnings,
      monthlyAttendanceRecords,
      monthlyNoClassSessions,
    ] = await Promise.all([
      this.getFacultyNameMap(
        scopedEnrollments.map((e) => e.subject.facultyId),
      ),
      allEnrollmentIds.length > 0
        ? this.prisma.earlyWarning.findMany({
            where: { enrollmentId: { in: allEnrollmentIds } },
            select: {
              id: true,
              enrollmentId: true,
              warningStatus: true,
              riskLevel: true,
              rangeLabel: true,
              triggeredAt: true,
            },
            orderBy: { triggeredAt: 'desc' },
          })
        : Promise.resolve([]),
      scopedEnrollmentIds.length > 0
        ? this.prisma.attendanceRecord.findMany({
            where: {
              enrollmentId: { in: scopedEnrollmentIds },
              session: {
                status: { not: SessionStatus.no_class },
                sessionDate: { gte: start, lt: end },
              },
            },
            include: {
              session: {
                select: { id: true, sessionDate: true, status: true },
              },
              enrollment: {
                select: {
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
          })
        : Promise.resolve([]),
      scopedSubjectIds.length > 0
        ? this.prisma.classSession.findMany({
            where: {
              subjectId: { in: scopedSubjectIds },
              status: SessionStatus.no_class,
              sessionDate: { gte: start, lt: end },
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
          })
        : Promise.resolve([]),
    ]);

    const activeWarningsCount = allWarnings.filter((w) =>
      OPEN_WARNING_STATUSES.includes(w.warningStatus),
    ).length;

    // Pick the primary warning per enrollment (prefer open warnings over resolved ones)
    const primaryWarningByEnrollmentId = new Map<
      number,
      (typeof allWarnings)[number]
    >();
    for (const warning of allWarnings) {
      const existing = primaryWarningByEnrollmentId.get(warning.enrollmentId);
      const isCurrentOpen = OPEN_WARNING_STATUSES.includes(
        warning.warningStatus,
      );
      const isExistingOpen = existing
        ? OPEN_WARNING_STATUSES.includes(existing.warningStatus)
        : false;

      if (!existing || (isCurrentOpen && !isExistingOpen)) {
        primaryWarningByEnrollmentId.set(warning.enrollmentId, warning);
      }
    }

    const scopedEnrollmentIdSet = new Set(scopedEnrollmentIds);
    const warningEnrollmentIds = [
      ...primaryWarningByEnrollmentId.keys(),
    ].filter((id) => scopedEnrollmentIdSet.has(id));

    const warningTriggerKeys = new Set<string>();
    const warningRiskMetaByEnrollmentId = new Map<
      number,
      {
        riskLevel: WarningRiskLevel;
        rangeLabel: string;
        warningStatus: WarningStatus;
      }
    >();

    if (warningEnrollmentIds.length > 0) {
      const historyRecords = await this.prisma.attendanceRecord.findMany({
        where: {
          enrollmentId: { in: warningEnrollmentIds },
        },
        include: {
          session: { select: { id: true, sessionDate: true, status: true } },
        },
        orderBy: [
          { enrollmentId: 'asc' },
          { session: { sessionDate: 'asc' } },
        ],
      });

      const recordsByEnrollment = new Map<number, typeof historyRecords>();
      for (const rec of historyRecords) {
        const list = recordsByEnrollment.get(rec.enrollmentId) ?? [];
        list.push(rec);
        recordsByEnrollment.set(rec.enrollmentId, list);
      }

      for (const enrollmentId of warningEnrollmentIds) {
        const warning = primaryWarningByEnrollmentId.get(enrollmentId);
        const enrollmentHistory = recordsByEnrollment.get(enrollmentId) ?? [];
        if (!warning) continue;

        const liveAssessment = evaluateStudentRisk(
          enrollmentHistory.map((rec) => ({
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

        warningRiskMetaByEnrollmentId.set(enrollmentId, {
          riskLevel: effectiveLevel,
          rangeLabel: effectiveRangeLabel,
          warningStatus: warning.warningStatus,
        });

        let consecutiveAbsences = 0;
        let totalAbsences = 0;
        let lateCount = 0;

        for (const rec of enrollmentHistory) {
          if (rec.session.status === SessionStatus.no_class) continue;

          if (rec.status === AttendanceStatus.absent) {
            consecutiveAbsences++;
            totalAbsences++;
            if (
              consecutiveAbsences >= 2 ||
              (effectiveLevel === WarningRiskLevel.low && totalAbsences >= 2)
            ) {
              warningTriggerKeys.add(`${rec.enrollmentId}:${rec.sessionId}`);
            }
          } else {
            consecutiveAbsences = 0;
            if (rec.status === AttendanceStatus.late) {
              lateCount++;
              if (effectiveLevel === WarningRiskLevel.low && lateCount >= 3) {
                warningTriggerKeys.add(`${rec.enrollmentId}:${rec.sessionId}`);
              }
            }
          }
        }
      }
    }

    let present = 0;
    let absent = 0;
    let late = 0;
    let excused = 0;

    const recordedEntries: StudentAttendanceEntry[] =
      monthlyAttendanceRecords.map((record) => {
        if (record.status === AttendanceStatus.present) present++;
        else if (record.status === AttendanceStatus.absent) absent++;
        else if (record.status === AttendanceStatus.late) late++;
        else if (record.status === AttendanceStatus.excused) excused++;

        const warningMeta = warningRiskMetaByEnrollmentId.get(
          record.enrollmentId,
        );
        const isEarlyWarningTrigger =
          warningMeta !== undefined &&
          warningTriggerKeys.has(`${record.enrollmentId}:${record.sessionId}`);

        const trimmedRemarks = record.remarks?.trim() || null;
        const notes =
          trimmedRemarks ??
          (isEarlyWarningTrigger ? 'Early warning issued' : null);

        return {
          sessionId: record.session.id,
          attendanceId: record.id,
          date: formatDateOnly(record.session.sessionDate),
          subjectId: record.enrollment.subject.id,
          subjectCode: record.enrollment.subject.subjectCode,
          subjectName: record.enrollment.subject.subjectName,
          status: this.formatDisplayStatus(record.status),
          eventType: record.status,
          notes,
          isEarlyWarningTrigger,
          riskLevel: isEarlyWarningTrigger ? warningMeta.riskLevel : null,
          rangeLabel: isEarlyWarningTrigger ? warningMeta.rangeLabel : null,
          warningStatus: isEarlyWarningTrigger
            ? warningMeta.warningStatus
            : null,
        };
      });

    const noClassEntries: StudentAttendanceEntry[] = monthlyNoClassSessions.map(
      (session) => ({
        sessionId: session.id,
        attendanceId: null,
        date: formatDateOnly(session.sessionDate),
        subjectId: session.subject.id,
        subjectCode: session.subject.subjectCode,
        subjectName: session.subject.subjectName,
        status: 'No Class',
        eventType: 'no_class',
        notes: session.cancellationReason,
        isEarlyWarningTrigger: false,
        riskLevel: null,
        rangeLabel: null,
        warningStatus: null,
      }),
    );

    const allEntries = [...recordedEntries, ...noClassEntries].sort((a, b) => {
      const dateDiff = b.date.localeCompare(a.date);
      if (dateDiff !== 0) return dateDiff;
      return a.subjectCode.localeCompare(b.subjectCode);
    });

    const recordedSessions = present + absent + late + excused;
    const noClassSessions = noClassEntries.length;
    const totalEntries = allEntries.length;
    const attendanceRatePercent =
      recordedSessions > 0
        ? Number((((present + late) / recordedSessions) * 100).toFixed(1))
        : 0;

    const page = query.page ?? 1;
    const limit = query.limit ?? 8;
    const totalPages =
      totalEntries === 0 ? 1 : Math.ceil(totalEntries / limit);
    const startIndex = (page - 1) * limit;
    const pagedEntries = allEntries.slice(startIndex, startIndex + limit);

    const showingFrom = pagedEntries.length === 0 ? 0 : startIndex + 1;
    const showingTo =
      pagedEntries.length === 0 ? 0 : startIndex + pagedEntries.length;

    const contactMap = new Map<number, StudentFacultyContact>();
    for (const enrollment of scopedEnrollments) {
      const facultyId = enrollment.subject.facultyId;
      const existingContact = contactMap.get(facultyId);
      if (existingContact) {
        existingContact.subjects.push(enrollment.subject.subjectCode);
      } else {
        contactMap.set(facultyId, {
          facultyId,
          fullName: facultyNameById.get(facultyId) ?? 'Assigned Faculty',
          subjects: [enrollment.subject.subjectCode],
        });
      }
    }

    const contacts = [...contactMap.values()];
    const contactNames = contacts.map((c) => c.fullName);
    const contactLabel =
      contactNames.length === 0
        ? 'your instructor'
        : contactNames.length === 1
          ? contactNames[0]
          : `${contactNames.slice(0, -1).join(', ')} or ${contactNames[contactNames.length - 1]}`;

    return {
      asOfDate: getTodayManilaDateString(),
      student: {
        id: student.id,
        fullName: student.fullName,
        idNumber: student.idNumber,
        section: allEnrollments[0]?.subject.section ?? null,
        activeWarningsCount,
        viewOnly: true,
      },
      filters: {
        subjectId: query.subjectId ?? null,
        month: targetMonth,
      },
      summary: {
        recordedSessions,
        noClassSessions,
        totalEntries,
        present,
        absent,
        late,
        excused,
        attendanceRatePercent,
      },
      dateRange: {
        firstEntryDate:
          allEntries.length > 0
            ? allEntries[allEntries.length - 1].date
            : null,
        lastEntryDate: allEntries.length > 0 ? allEntries[0].date : null,
      },
      pagination: {
        page,
        limit,
        totalItems: totalEntries,
        totalPages,
        showingFrom,
        showingTo,
        hasPrevious: page > 1,
        hasNext: page < totalPages,
      },
      entries: pagedEntries,
      guidance: {
        formula: ATTENDANCE_FORMULA_TEXT,
        note: `Your records are view only. Contact ${contactLabel} if a subject, class date or attendance status needs correction.`,
        contacts,
      },
    };
  }
}