import { JwtService } from '@nestjs/jwt';
import {
  AttendanceStatus,
  PrismaClient,
  SessionStatus,
  UserRole,
  WarningRiskLevel,
  WarningStatus,
} from '@prisma/client';
import bcrypt from 'bcrypt';
import { evaluateStudentRisk } from '../src/common/utils/early-warning-rules.util.js';

try {
  // Load attendease-backend/.env automatically on Node 20.12+ / 22+ / 24+ when invoked via `npx tsx prisma/seed.ts`
  (process as NodeJS.Process & { loadEnvFile?: () => void }).loadEnvFile?.();
} catch {
  // Ignore if .env is not present or already loaded by the shell
}

const prisma = new PrismaClient();

function utcDate(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00.000Z`);
}

function utcTime(hour: number, minute: number): Date {
  return new Date(Date.UTC(1970, 0, 1, hour, minute, 0));
}

async function main() {
  const passwordHash = await bcrypt.hash('password123', 10);

  // 0. Remove obsolete duplicate subjects (ITE 12 -> IT 104, ITE 15 -> CSC 104)
  //    along with all dependent records in FK-safe order
  const obsoleteSubjects = await prisma.subject.findMany({
    where: { subjectCode: { in: ['ITE 12', 'ITE 15'] } },
    select: { id: true, subjectCode: true },
  });

  if (obsoleteSubjects.length > 0) {
    const obsoleteSubjectIds = obsoleteSubjects.map((s) => s.id);

    const [obsoleteSessions, obsoleteEnrollments] = await Promise.all([
      prisma.classSession.findMany({
        where: { subjectId: { in: obsoleteSubjectIds } },
        select: { id: true },
      }),
      prisma.enrollment.findMany({
        where: { subjectId: { in: obsoleteSubjectIds } },
        select: { id: true },
      }),
    ]);

    const obsoleteSessionIds = obsoleteSessions.map((s) => s.id);
    const obsoleteEnrollmentIds = obsoleteEnrollments.map((e) => e.id);

    const [obsoleteAttendance, obsoleteWarnings] = await Promise.all([
      obsoleteSessionIds.length > 0 || obsoleteEnrollmentIds.length > 0
        ? prisma.attendanceRecord.findMany({
            where: {
              OR: [
                ...(obsoleteSessionIds.length > 0
                  ? [{ sessionId: { in: obsoleteSessionIds } }]
                  : []),
                ...(obsoleteEnrollmentIds.length > 0
                  ? [{ enrollmentId: { in: obsoleteEnrollmentIds } }]
                  : []),
              ],
            },
            select: { id: true },
          })
        : Promise.resolve([]),
      obsoleteEnrollmentIds.length > 0
        ? prisma.earlyWarning.findMany({
            where: { enrollmentId: { in: obsoleteEnrollmentIds } },
            select: { id: true },
          })
        : Promise.resolve([]),
    ]);

    const obsoleteAttendanceIds = obsoleteAttendance.map((a) => a.id);
    const obsoleteWarningIds = obsoleteWarnings.map((w) => w.id);

    await prisma.$transaction(async (tx) => {
      if (obsoleteAttendanceIds.length > 0) {
        await tx.excuseRequest.deleteMany({
          where: { attendanceRecordId: { in: obsoleteAttendanceIds } },
        });
        await tx.attendanceAuditLog.deleteMany({
          where: { attendanceRecordId: { in: obsoleteAttendanceIds } },
        });
        await tx.attendanceRecord.deleteMany({
          where: { id: { in: obsoleteAttendanceIds } },
        });
      }

      if (obsoleteWarningIds.length > 0) {
        await tx.appointment.updateMany({
          where: { earlyWarningId: { in: obsoleteWarningIds } },
          data: { earlyWarningId: null },
        });
        await tx.earlyWarningMonitoringLog.deleteMany({
          where: { warningId: { in: obsoleteWarningIds } },
        });
        await tx.earlyWarning.deleteMany({
          where: { id: { in: obsoleteWarningIds } },
        });
      }

      if (obsoleteSessionIds.length > 0) {
        await tx.classSession.deleteMany({
          where: { id: { in: obsoleteSessionIds } },
        });
      }

      if (obsoleteEnrollmentIds.length > 0) {
        await tx.enrollment.deleteMany({
          where: { id: { in: obsoleteEnrollmentIds } },
        });
      }

      await tx.grade.deleteMany({
        where: { subjectId: { in: obsoleteSubjectIds } },
      });

      await tx.subject.deleteMany({
        where: { id: { in: obsoleteSubjectIds } },
      });
    });

    console.log(
      `Removed obsolete duplicate subjects: ${obsoleteSubjects.map((s) => s.subjectCode).join(', ')}`,
    );
  }

  // 1. Lookup tables (from instructor ERD revisions)
  const consecutiveCategory = await prisma.earlyWarningCategory.upsert({
    where: { name: 'Consecutive Absences' },
    update: {},
    create: {
      name: 'Consecutive Absences',
      description: 'Triggered after 2 consecutive unexcused absences.',
    },
  });

  for (const cat of [
    { name: 'Advised to Shift', description: 'Academic advising recommendation.' },
    { name: 'Lacking Requirements', description: 'Missing major course outputs.' },
  ]) {
    await prisma.earlyWarningCategory.upsert({
      where: { name: cat.name },
      update: {},
      create: cat,
    });
  }

  for (const statusName of ['Pending', 'Confirmed', 'Completed', 'Cancelled']) {
    await prisma.appointmentStatus.upsert({
      where: { statusName },
      update: {},
      create: { statusName },
    });
  }

  // 2. Users (Adviser, another Faculty for 403 testing, and 3 BSIT 2A students)
  const profElena = await prisma.user.upsert({
    where: { email: 'elena.cruz@attendease.edu' },
    update: {},
    create: {
      idNumber: 'FAC-2024-001',
      fullName: 'Prof. Elena Cruz',
      email: 'elena.cruz@attendease.edu',
      passwordHash,
      role: UserRole.adviser,
    },
  });

  const otherFaculty = await prisma.user.upsert({
    where: { email: 'marco.santos@attendease.edu' },
    update: {},
    create: {
      idNumber: 'FAC-2024-002',
      fullName: 'Prof. Marco Santos',
      email: 'marco.santos@attendease.edu',
      passwordHash,
      role: UserRole.faculty,
    },
  });

  const maria = await prisma.user.upsert({
    where: { email: 'maria.santos@attendease.edu' },
    update: {},
    create: {
      idNumber: '2025-0142',
      fullName: 'Maria Santos',
      email: 'maria.santos@attendease.edu',
      passwordHash,
      role: UserRole.student,
    },
  });

  const joshua = await prisma.user.upsert({
    where: { email: 'joshua.reyes@attendease.edu' },
    update: {},
    create: {
      idNumber: '2025-0158',
      fullName: 'Joshua Reyes',
      email: 'joshua.reyes@attendease.edu',
      passwordHash,
      role: UserRole.student,
    },
  });

  const carlo = await prisma.user.upsert({
    where: { email: 'carlo.mendoza@attendease.edu' },
    update: {},
    create: {
      idNumber: '2025-0161',
      fullName: 'Carlo Mendoza',
      email: 'carlo.mendoza@attendease.edu',
      passwordHash,
      role: UserRole.student,
    },
  });

  // 3. Subjects assigned to Prof. Elena Cruz (+1 owned by another faculty)
  const ite14 = await prisma.subject.upsert({
    where: { subjectCode: 'ITE 14' },
    update: {},
    create: {
      facultyId: profElena.id,
      subjectCode: 'ITE 14',
      subjectName: 'Data Structures',
      section: 'BSIT 2A',
      schedule: 'Mon / Wed · 8:00–9:30 AM',
      room: 'CL 201',
    },
  });

  const ite18 = await prisma.subject.upsert({
    where: { subjectCode: 'ITE 18' },
    update: {},
    create: {
      facultyId: profElena.id,
      subjectCode: 'ITE 18',
      subjectName: 'Application Development',
      section: 'BSIT 2A',
      schedule: 'Tue / Thu · 10:00–11:30 AM',
      room: 'CL 202',
    },
  });

  const it104 = await prisma.subject.upsert({
    where: { subjectCode: 'IT 104' },
    update: {},
    create: {
      facultyId: profElena.id,
      subjectCode: 'IT 104',
      subjectName: 'Networking',
      section: 'BSIT 2A',
      schedule: 'Mon / Wed · 1:00–2:30 PM',
      room: 'NL 101',
    },
  });

  const csc104 = await prisma.subject.upsert({
    where: { subjectCode: 'CSC 104' },
    update: {},
    create: {
      facultyId: profElena.id,
      subjectCode: 'CSC 104',
      subjectName: 'OOP',
      section: 'BSIT 2A',
      schedule: 'Tue / Thu · 1:00–2:30 PM',
      room: 'CL 203',
    },
  });

  const otherSubject = await prisma.subject.upsert({
    where: { subjectCode: 'ITE 99' },
    update: {},
    create: {
      facultyId: otherFaculty.id,
      subjectCode: 'ITE 99',
      subjectName: 'Restricted Test Subject',
      section: 'BSIT 3A',
      schedule: 'Fri · 8:00–11:00 AM',
      room: 'CL 305',
    },
  });

  // 4. Enroll all 3 students in Prof. Elena's 4 subjects
  const elenaSubjects = [ite14, ite18, it104, csc104];
  const students = [carlo, joshua, maria];
  const enrollmentMap = new Map<string, number>();

  for (const subj of elenaSubjects) {
    for (const stud of students) {
      const enr = await prisma.enrollment.upsert({
        where: {
          studentId_subjectId_semester_academicYear: {
            studentId: stud.id,
            subjectId: subj.id,
            semester: '1st Semester',
            academicYear: '2026-2027',
          },
        },
        update: {},
        create: {
          studentId: stud.id,
          subjectId: subj.id,
          semester: '1st Semester',
          academicYear: '2026-2027',
        },
      });
      enrollmentMap.set(`${stud.id}-${subj.id}`, enr.id);
    }
  }

  // 5. Idempotently clear old sessions, attendance records, excuse requests, audit logs,
  //    monitoring logs, and early warnings for ITE 14 and ITE 18 before re-seeding
  const targetSubjectIds = [ite14.id, ite18.id];

  const [existingSessions, existingEnrollments] = await Promise.all([
    prisma.classSession.findMany({
      where: { subjectId: { in: targetSubjectIds } },
      select: { id: true },
    }),
    prisma.enrollment.findMany({
      where: { subjectId: { in: targetSubjectIds } },
      select: { id: true },
    }),
  ]);

  const existingSessionIds = existingSessions.map((s) => s.id);
  const existingEnrollmentIds = existingEnrollments.map((e) => e.id);

  const [existingAttendance, existingWarnings] = await Promise.all([
    existingSessionIds.length > 0
      ? prisma.attendanceRecord.findMany({
          where: { sessionId: { in: existingSessionIds } },
          select: { id: true },
        })
      : Promise.resolve([]),
    existingEnrollmentIds.length > 0
      ? prisma.earlyWarning.findMany({
          where: { enrollmentId: { in: existingEnrollmentIds } },
          select: { id: true },
        })
      : Promise.resolve([]),
  ]);

  const existingAttendanceIds = existingAttendance.map((a) => a.id);
  const existingWarningIds = existingWarnings.map((w) => w.id);

  await prisma.$transaction(async (tx) => {
    if (existingAttendanceIds.length > 0) {
      await tx.excuseRequest.deleteMany({
        where: { attendanceRecordId: { in: existingAttendanceIds } },
      });
      await tx.attendanceAuditLog.deleteMany({
        where: { attendanceRecordId: { in: existingAttendanceIds } },
      });
      await tx.attendanceRecord.deleteMany({
        where: { id: { in: existingAttendanceIds } },
      });
    }

    if (existingSessionIds.length > 0) {
      await tx.classSession.deleteMany({
        where: { id: { in: existingSessionIds } },
      });
    }

    if (existingWarningIds.length > 0) {
      await tx.appointment.updateMany({
        where: { earlyWarningId: { in: existingWarningIds } },
        data: { earlyWarningId: null },
      });
      await tx.earlyWarningMonitoringLog.deleteMany({
        where: { warningId: { in: existingWarningIds } },
      });
      await tx.earlyWarning.deleteMany({
        where: { id: { in: existingWarningIds } },
      });
    }
  });

  // 6. Seed 12 held sessions for ITE 14 (Mon/Wed) and 12 held sessions for ITE 18 (Tue/Thu)
  const ite14Dates = [
    '2026-09-07',
    '2026-09-16',
    '2026-09-28',
    '2026-10-07',
    '2026-10-19',
    '2026-10-28',
    '2026-11-09',
    '2026-11-18',
    '2026-11-30',
    '2026-12-07',
    '2026-12-09',
    '2026-12-14',
  ];

  const ite18Dates = [
    '2026-09-08',
    '2026-09-17',
    '2026-09-29',
    '2026-10-08',
    '2026-10-20',
    '2026-10-29',
    '2026-11-10',
    '2026-11-12',
    '2026-11-24',
    '2026-12-08',
    '2026-12-10',
    '2026-12-15',
  ];

  const ite14AbsencesByStudent = new Map<number, Set<string>>([
    [carlo.id, new Set()],
    [joshua.id, new Set(['2026-10-07', '2026-11-18'])],
    [maria.id, new Set()],
  ]);

  const ite18AbsencesByStudent = new Map<number, Set<string>>([
    [carlo.id, new Set(['2026-10-08'])],
    [joshua.id, new Set(['2026-11-10', '2026-11-12'])],
    [maria.id, new Set(['2026-12-08', '2026-12-10', '2026-12-15'])],
  ]);

  type SeededRecordEval = {
    status: AttendanceStatus;
    sessionDate: Date;
    sessionStatus: SessionStatus;
  };
  const ite18EvalInputsByStudent = new Map<number, SeededRecordEval[]>([
    [carlo.id, []],
    [joshua.id, []],
    [maria.id, []],
  ]);

  // Seed ITE 14 sessions & attendance
  for (const dateStr of ite14Dates) {
    const sessionDate = utcDate(dateStr);
    const session = await prisma.classSession.create({
      data: {
        subjectId: ite14.id,
        sessionDate,
        startTime: utcTime(8, 0),
        endTime: utcTime(9, 30),
        status: SessionStatus.held,
      },
    });

    await prisma.attendanceRecord.createMany({
      data: students.map((stud) => {
        const isAbsent = ite14AbsencesByStudent.get(stud.id)!.has(dateStr);
        return {
          enrollmentId: enrollmentMap.get(`${stud.id}-${ite14.id}`)!,
          sessionId: session.id,
          status: isAbsent ? AttendanceStatus.absent : AttendanceStatus.present,
          markedBy: profElena.id,
        };
      }),
    });
  }

  // Seed ITE 18 sessions & attendance
  for (const dateStr of ite18Dates) {
    const sessionDate = utcDate(dateStr);
    const session = await prisma.classSession.create({
      data: {
        subjectId: ite18.id,
        sessionDate,
        startTime: utcTime(10, 0),
        endTime: utcTime(11, 30),
        status: SessionStatus.held,
      },
    });

    await prisma.attendanceRecord.createMany({
      data: students.map((stud) => {
        const isAbsent = ite18AbsencesByStudent.get(stud.id)!.has(dateStr);
        const status = isAbsent
          ? AttendanceStatus.absent
          : AttendanceStatus.present;

        ite18EvalInputsByStudent.get(stud.id)!.push({
          status,
          sessionDate,
          sessionStatus: SessionStatus.held,
        });

        return {
          enrollmentId: enrollmentMap.get(`${stud.id}-${ite18.id}`)!,
          sessionId: session.id,
          status,
          markedBy: profElena.id,
        };
      }),
    });
  }

  // 7. Seed Early Warnings for ITE 18 matching the backend's tiered risk rules
  //    - Maria Santos (ITE 18): 3 consecutive absences (Dec 8, Dec 10, Dec 15) -> High Risk (Critical)
  //    - Joshua Reyes (ITE 18): 2 consecutive absences (Nov 10, Nov 12; 16.7% rate) -> Moderate Risk (At Risk)
  //    - Carlo Mendoza & ITE 14: no active early warnings seeded
  const ite18WarningTargets = [
    { student: joshua, label: 'Joshua Reyes (ITE 18)' },
    { student: maria, label: 'Maria Santos (ITE 18)' },
  ];

  const seededWarningsSummary: Array<{
    student: string;
    riskLevel: WarningRiskLevel;
    rangeLabel: string;
    consecutiveAbsences: number;
    absenceCount: number;
  }> = [];

  for (const target of ite18WarningTargets) {
    const enrollmentId = enrollmentMap.get(`${target.student.id}-${ite18.id}`)!;
    const assessment = evaluateStudentRisk(
      ite18EvalInputsByStudent.get(target.student.id)!,
    );

    const riskLevel: WarningRiskLevel =
      assessment.level === 'none'
        ? WarningRiskLevel.moderate
        : assessment.level;

    await prisma.earlyWarning.create({
      data: {
        enrollmentId,
        categoryId: consecutiveCategory.id,
        consecutiveAbsences: assessment.consecutiveAbsences,
        absenceCount: assessment.totalAbsences,
        warningStatus: WarningStatus.active,
        riskLevel,
        rangeLabel: assessment.rangeLabel,
        triggerBasis: assessment.basis,
        recoveryStreak: assessment.recoveryStreak,
      },
    });

    seededWarningsSummary.push({
      student: target.label,
      riskLevel,
      rangeLabel: assessment.rangeLabel,
      consecutiveAbsences: assessment.consecutiveAbsences,
      absenceCount: assessment.totalAbsences,
    });
  }

  // 8. Print ready-to-use JWTs for local/Postman testing
  const jwtSecret = process.env.JWT_SECRET ?? 'attendease-dev-secret-key';
  const jwtService = new JwtService({ secret: jwtSecret });
  const teacherToken = jwtService.sign(
    { sub: profElena.id, email: profElena.email, role: profElena.role },
    { expiresIn: '8h' },
  );
  const studentToken = jwtService.sign(
    { sub: maria.id, email: maria.email, role: maria.role },
    { expiresIn: '8h' },
  );

  console.log('\nSeed complete!');
  console.log({
    profElenaId: profElena.id,
    ite14Id: ite14.id,
    ite14Sessions: ite14Dates.length,
    ite18Id: ite18.id,
    ite18Sessions: ite18Dates.length,
    restrictedSubjectId: otherSubject.id,
    studentIds: {
      carlo: carlo.id,
      joshua: joshua.id,
      maria: maria.id,
    },
    seededActiveWarnings: seededWarningsSummary,
  });
  console.log('\nBearer Token for Prof. Elena Cruz (Teacher):\n' + teacherToken);
  console.log('\nBearer Token for Maria Santos (Student):\n' + studentToken + '\n');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
