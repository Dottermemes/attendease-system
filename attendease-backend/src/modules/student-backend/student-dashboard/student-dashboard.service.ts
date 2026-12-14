import { Injectable, NotFoundException } from '@nestjs/common';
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
import { StudentDashboardQueryDto } from './dto/student-dashboard-query.dto.js';
import {
  StudentDashboardContact,
  StudentDashboardOverviewResponse,
  StudentDashboardRiskSummary,
  StudentDashboardWarningBanner,
  StudentOpenWarningStatus,
  StudentRiskLevelValue,
  StudentSafeMonitoringSummary,
  StudentStandingLabel,
  StudentSubjectOverviewItem,
} from './interfaces/student-dashboard-response.interface.js';

const OPEN_WARNING_STATUSES: WarningStatus[] = [
  WarningStatus.active,
  WarningStatus.acknowledged,
  WarningStatus.monitoring,
  WarningStatus.escalated,
];

const ATTENDANCE_FORMULA_TEXT =
  'Attendance = (Present + Late) ÷ recorded sessions. No Class and Not Recorded are excluded.';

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

@Injectable()
export class StudentDashboardService {
  constructor(private readonly prisma: PrismaService) {}

  private toOpenWarningStatus(status: WarningStatus): StudentOpenWarningStatus {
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

  private resolveBannerStanding(
    status: StudentOpenWarningStatus,
    riskLevel: StudentRiskLevelValue,
  ): Exclude<StudentStandingLabel, 'Good standing'> {
    if (status === 'escalated' || riskLevel === 'high') {
      return 'Critical';
    }
    if (status === 'monitoring') {
      return 'Under monitoring';
    }
    if (riskLevel === 'low') {
      return 'Early sign';
    }
    return 'At risk';
  }

  private resolveSubjectStanding(
    openWarningStatus: StudentOpenWarningStatus | null,
    riskLevel: StudentRiskLevelValue,
  ): StudentStandingLabel {
    if (openWarningStatus) {
      return this.resolveBannerStanding(openWarningStatus, riskLevel);
    }
    if (riskLevel === 'high') return 'Critical';
    if (riskLevel === 'moderate') return 'At risk';
    if (riskLevel === 'low') return 'Early sign';
    return 'Good standing';
  }

  private formatShortDayMonth(isoDate: string): string {
    const [, monthPart, dayPart] = isoDate.split('-');
    const monthIndex = Number(monthPart) - 1;
    const monthName = SHORT_MONTHS[monthIndex] ?? monthPart;
    return `${dayPart} ${monthName}`;
  }

  private formatList(items: string[]): string {
    if (items.length === 0) return '';
    if (items.length === 1) return items[0];
    if (items.length === 2) return `${items[0]} and ${items[1]}`;
    return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
  }

  private buildBannerHeadline(
    subjectCode: string,
    subjectName: string,
    consecutiveAbsences: number,
    rangeLabel: string,
  ): string {
    if (consecutiveAbsences >= 2) {
      return `${consecutiveAbsences} consecutive absences in ${subjectCode} · ${subjectName}`;
    }
    return `${rangeLabel} in ${subjectCode} · ${subjectName}`;
  }

  private buildBannerMessage(
    absenceDates: string[],
    excludedNoClassDates: string[],
    facultyName: string,
    warningStatus: StudentOpenWarningStatus,
    nextReviewDate: string | null,
  ): string {
    const parts: string[] = [];

    if (absenceDates.length > 0) {
      const formattedAbsences = absenceDates.map((d) =>
        this.formatShortDayMonth(d),
      );
      parts.push(`You were absent on ${this.formatList(formattedAbsences)}.`);
    }

    if (excludedNoClassDates.length === 1) {
      parts.push(
        `The No Class session on ${this.formatShortDayMonth(excludedNoClassDates[0])} is excluded.`,
      );
    } else if (excludedNoClassDates.length > 1) {
      const formattedNoClass = excludedNoClassDates.map((d) =>
        this.formatShortDayMonth(d),
      );
      parts.push(
        `No Class sessions on ${this.formatList(formattedNoClass)} are excluded.`,
      );
    }

    if (warningStatus === 'monitoring' && nextReviewDate) {
      parts.push(
        `Your attendance is under active monitoring (next review: ${this.formatShortDayMonth(nextReviewDate)}).`,
      );
    }

    parts.push(`Please contact ${facultyName}.`);
    return parts.join(' ');
  }

  async getDashboardOverview(
    studentId: number,
    query: StudentDashboardQueryDto,
  ): Promise<StudentDashboardOverviewResponse> {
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
        subject: {
          select: {
            id: true,
            subjectCode: true,
            subjectName: true,
            section: true,
            facultyId: true,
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
      orderBy: {
        subject: { subjectCode: 'asc' },
      },
    });

    const targetMonth = query.month ?? getCurrentManilaMonthString();
    const { start, end } = getMonthDateRange(targetMonth);

    const enrollmentIds = enrollments.map((e) => e.id);
    const subjectIds = enrollments.map((e) => e.subjectId);
    const facultyIds = [...new Set(enrollments.map((e) => e.subject.facultyId))];

    const [facultyUsers, openWarnings, allNoClassSessions] = await Promise.all([
      facultyIds.length > 0
        ? this.prisma.user.findMany({
            where: { id: { in: facultyIds } },
            select: { id: true, fullName: true, email: true, role: true },
          })
        : Promise.resolve([]),
      enrollmentIds.length > 0
        ? this.prisma.earlyWarning.findMany({
            where: {
              enrollmentId: { in: enrollmentIds },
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
          })
        : Promise.resolve([]),
      subjectIds.length > 0
        ? this.prisma.classSession.findMany({
            where: {
              subjectId: { in: subjectIds },
              status: SessionStatus.no_class,
            },
            select: {
              subjectId: true,
              sessionDate: true,
            },
            orderBy: { sessionDate: 'asc' },
          })
        : Promise.resolve([]),
    ]);

    const facultyById = new Map<
      number,
      { fullName: string; email: string; role: string }
    >(
      facultyUsers.map((u) => [
        u.id,
        { fullName: u.fullName, email: u.email, role: u.role },
      ]),
    );

    const openWarningByEnrollmentId = new Map<
      number,
      (typeof openWarnings)[number]
    >();
    for (const warning of openWarnings) {
      if (!openWarningByEnrollmentId.has(warning.enrollmentId)) {
        openWarningByEnrollmentId.set(warning.enrollmentId, warning);
      }
    }

    const noClassDatesBySubjectId = new Map<number, Date[]>();
    for (const session of allNoClassSessions) {
      const list = noClassDatesBySubjectId.get(session.subjectId) ?? [];
      list.push(session.sessionDate);
      noClassDatesBySubjectId.set(session.subjectId, list);
    }

    let totalPresent = 0;
    let totalAbsent = 0;
    let totalLate = 0;
    let totalExcused = 0;
    let totalNoClass = 0;
    let firstRecordedDate: string | null = null;
    let lastRecordedDate: string | null = null;

    const warningBanners: StudentDashboardWarningBanner[] = [];
    const subjects: StudentSubjectOverviewItem[] = [];
    const contactMap = new Map<number, StudentDashboardContact>();

    for (const enrollment of enrollments) {
      const subject = enrollment.subject;
      const facultyInfo = facultyById.get(subject.facultyId);
      const facultyName = facultyInfo?.fullName ?? 'Assigned Faculty';

      const existingContact = contactMap.get(subject.facultyId);
      if (existingContact) {
        existingContact.subjects.push(subject.subjectCode);
      } else {
        contactMap.set(subject.facultyId, {
          facultyId: subject.facultyId,
          fullName: facultyName,
          email: facultyInfo?.email ?? '',
          role: facultyInfo?.role ?? 'faculty',
          subjects: [subject.subjectCode],
        });
      }

      // Monthly attendance metrics (excluding No Class sessions)
      let present = 0;
      let absent = 0;
      let late = 0;
      let excused = 0;

      for (const rec of enrollment.attendanceRecords) {
        if (rec.session.status === SessionStatus.no_class) continue;
        if (rec.session.sessionDate < start || rec.session.sessionDate >= end) {
          continue;
        }

        const isoDate = formatDateOnly(rec.session.sessionDate);
        if (!firstRecordedDate || isoDate < firstRecordedDate) {
          firstRecordedDate = isoDate;
        }
        if (!lastRecordedDate || isoDate > lastRecordedDate) {
          lastRecordedDate = isoDate;
        }

        if (rec.status === AttendanceStatus.present) present++;
        else if (rec.status === AttendanceStatus.absent) absent++;
        else if (rec.status === AttendanceStatus.late) late++;
        else if (rec.status === AttendanceStatus.excused) excused++;
      }

      const subjectNoClassDates = noClassDatesBySubjectId.get(subject.id) ?? [];
      const monthlyNoClassCount = subjectNoClassDates.filter(
        (d) => d >= start && d < end,
      ).length;

      const recordedSessions = present + absent + late + excused;
      const attendanceRatePercent =
        recordedSessions > 0
          ? Number((((present + late) / recordedSessions) * 100).toFixed(1))
          : 0;

      totalPresent += present;
      totalAbsent += absent;
      totalLate += late;
      totalExcused += excused;
      totalNoClass += monthlyNoClassCount;

      // Full-term tiered risk evaluation across all held sessions
      const liveAssessment = evaluateStudentRisk(
        enrollment.attendanceRecords.map((rec) => ({
          status: rec.status,
          sessionDate: rec.session.sessionDate,
          sessionStatus: rec.session.status,
        })),
      );

      const openWarning = openWarningByEnrollmentId.get(enrollment.id) ?? null;
      const openStatus = openWarning
        ? this.toOpenWarningStatus(openWarning.warningStatus)
        : null;

      const preserveStoredTier =
        openWarning !== null &&
        (openStatus === 'escalated' || liveAssessment.level === 'none');

      const effectiveLevel: StudentRiskLevelValue =
        preserveStoredTier && openWarning
          ? openWarning.riskLevel
          : liveAssessment.level;

      const effectiveRangeLabel =
        preserveStoredTier && openWarning
          ? openWarning.rangeLabel
          : liveAssessment.rangeLabel;

      const effectiveBasis =
        openWarning?.triggerBasis ?? liveAssessment.basis;

      const effectiveConsecutiveAbsences =
        liveAssessment.consecutiveAbsences > 0
          ? liveAssessment.consecutiveAbsences
          : (openWarning?.consecutiveAbsences ?? 0);

      const effectiveTotalAbsences =
        liveAssessment.totalAbsences > 0
          ? liveAssessment.totalAbsences
          : (openWarning?.absenceCount ?? 0);

      const riskAssessment: StudentDashboardRiskSummary = {
        level: effectiveLevel,
        rangeLabel: effectiveRangeLabel,
        basis: effectiveBasis,
        consecutiveAbsences: effectiveConsecutiveAbsences,
        totalAbsences: effectiveTotalAbsences,
        lateCount: liveAssessment.lateCount,
        heldSessionsCount: liveAssessment.heldSessionsCount,
        absenceRatePercent: liveAssessment.absenceRatePercent,
        firstAbsenceDate: liveAssessment.firstAbsenceDate,
        latestAbsenceDate: liveAssessment.latestAbsenceDate,
        absenceDates: liveAssessment.absenceDates,
        evaluatedAsOf: liveAssessment.evaluatedAsOf,
      };

      const monitoringSummary: StudentSafeMonitoringSummary | null =
        openWarning && openStatus
          ? {
              warningId: openWarning.id,
              warningStatus: openStatus,
              monitoringStartedAt: openWarning.monitoringStartedAt
                ? openWarning.monitoringStartedAt.toISOString()
                : null,
              nextReviewDate: openWarning.nextReviewDate
                ? formatDateOnly(openWarning.nextReviewDate)
                : null,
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

      if (openWarning && openStatus && monitoringSummary) {
        const firstAbs = liveAssessment.firstAbsenceDate;
        const lastAbs = liveAssessment.latestAbsenceDate;

        const excludedBetweenAbsences =
          firstAbs && lastAbs
            ? subjectNoClassDates
                .map((d) => formatDateOnly(d))
                .filter((d) => d > firstAbs && d < lastAbs)
            : [];

        const excludedNoClassDates =
          excludedBetweenAbsences.length > 0
            ? excludedBetweenAbsences
            : subjectNoClassDates
                .filter((d) => d >= start && d < end)
                .map((d) => formatDateOnly(d));

        const bannerStanding = this.resolveBannerStanding(
          openStatus,
          effectiveLevel,
        );

        warningBanners.push({
          warningId: openWarning.id,
          enrollmentId: enrollment.id,
          subjectId: subject.id,
          subjectCode: subject.subjectCode,
          subjectName: subject.subjectName,
          facultyName,
          headline: this.buildBannerHeadline(
            subject.subjectCode,
            subject.subjectName,
            effectiveConsecutiveAbsences,
            effectiveRangeLabel,
          ),
          message: this.buildBannerMessage(
            liveAssessment.absenceDates,
            excludedNoClassDates,
            facultyName,
            openStatus,
            monitoringSummary.nextReviewDate,
          ),
          standing: bannerStanding,
          warningStatus: openStatus,
          absenceDates: liveAssessment.absenceDates,
          excludedNoClassDates,
          riskAssessment,
          monitoring: monitoringSummary,
          triggeredAt: openWarning.triggeredAt.toISOString(),
        });
      }

      subjects.push({
        subjectId: subject.id,
        code: subject.subjectCode,
        name: subject.subjectName,
        section: subject.section,
        facultyName,
        present,
        absent,
        late,
        excused,
        recordedSessions,
        noClassSessions: monthlyNoClassCount,
        attendanceRatePercent,
        standing: this.resolveSubjectStanding(openStatus, effectiveLevel),
        riskAssessment,
        activeWarning: monitoringSummary,
      });
    }

    const totalRecordedSessions =
      totalPresent + totalAbsent + totalLate + totalExcused;
    const attendedSessions = totalPresent + totalLate;
    const overallAttendancePercent =
      totalRecordedSessions > 0
        ? Number(((attendedSessions / totalRecordedSessions) * 100).toFixed(1))
        : 0;

    const contacts = [...contactMap.values()];
    const contactNames = contacts.map((c) => c.fullName);
    const contactLabel =
      contactNames.length === 0
        ? 'your instructor'
        : this.formatList(contactNames);

    return {
      asOfDate: getTodayManilaDateString(),
      generatedAt: new Date().toISOString(),
      academicTerm: {
        semester: enrollments[0]?.semester ?? null,
        academicYear: enrollments[0]?.academicYear ?? null,
      },
      student: {
        id: student.id,
        fullName: student.fullName,
        idNumber: student.idNumber,
        section: enrollments[0]?.subject.section ?? null,
        activeWarningsCount: openWarnings.length,
        viewOnly: true,
      },
      period: {
        month: targetMonth,
        firstRecordedDate,
        lastRecordedDate,
      },
      warningBanners,
      kpis: {
        overallAttendancePercent,
        attendedSessions,
        recordedSessions: totalRecordedSessions,
        noClassSessions: totalNoClass,
        present: totalPresent,
        absent: totalAbsent,
        late: totalLate,
        excused: totalExcused,
        enrolledSubjectsCount: enrollments.length,
      },
      subjects,
      guidance: {
        formula: ATTENDANCE_FORMULA_TEXT,
        aboutNote: `Good standing means there is no active early warning. Your portal is view only; contact ${contactLabel} with the subject and class date for corrections.`,
        contacts,
      },
    };
  }
}