import { JwtService } from '@nestjs/jwt';
import {
  AttendanceStatus,
  PrismaClient,
  SessionStatus,
  UserRole,
  WarningStatus,
} from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('password123', 10);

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

  const ite12 = await prisma.subject.upsert({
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

  const ite15 = await prisma.subject.upsert({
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
  const elenaSubjects = [ite14, ite18, ite12, ite15];
  const students = [maria, joshua, carlo];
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

  // 5. Class sessions (includes Sep 14 "No Class" seminar for ITE 14)
  const ite14Sep09 = await prisma.classSession.upsert({
    where: {
      subjectId_sessionDate: {
        subjectId: ite14.id,
        sessionDate: new Date('2026-09-09T00:00:00.000Z'),
      },
    },
    update: {},
    create: {
      subjectId: ite14.id,
      sessionDate: new Date('2026-09-09T00:00:00.000Z'),
      status: SessionStatus.held,
    },
  });

  await prisma.classSession.upsert({
    where: {
      subjectId_sessionDate: {
        subjectId: ite14.id,
        sessionDate: new Date('2026-09-14T00:00:00.000Z'),
      },
    },
    update: {},
    create: {
      subjectId: ite14.id,
      sessionDate: new Date('2026-09-14T00:00:00.000Z'),
      status: SessionStatus.no_class,
      cancellationReason: 'Department seminar',
    },
  });

  const ite14Sep16 = await prisma.classSession.upsert({
    where: {
      subjectId_sessionDate: {
        subjectId: ite14.id,
        sessionDate: new Date('2026-09-16T00:00:00.000Z'),
      },
    },
    update: {},
    create: {
      subjectId: ite14.id,
      sessionDate: new Date('2026-09-16T00:00:00.000Z'),
      status: SessionStatus.held,
    },
  });

  const ite18Sep15 = await prisma.classSession.upsert({
    where: {
      subjectId_sessionDate: {
        subjectId: ite18.id,
        sessionDate: new Date('2026-09-15T00:00:00.000Z'),
      },
    },
    update: {},
    create: {
      subjectId: ite18.id,
      sessionDate: new Date('2026-09-15T00:00:00.000Z'),
      status: SessionStatus.held,
    },
  });

  const ite18Sep17 = await prisma.classSession.upsert({
    where: {
      subjectId_sessionDate: {
        subjectId: ite18.id,
        sessionDate: new Date('2026-09-17T00:00:00.000Z'),
      },
    },
    update: {},
    create: {
      subjectId: ite18.id,
      sessionDate: new Date('2026-09-17T00:00:00.000Z'),
      status: SessionStatus.scheduled,
    },
  });

  // 6. Attendance records (Maria left unrecorded on ITE 18 Sep 17 so you can POST it live)
  const records = [
    { enr: enrollmentMap.get(`${maria.id}-${ite14.id}`)!, session: ite14Sep09.id, status: AttendanceStatus.absent },
    { enr: enrollmentMap.get(`${maria.id}-${ite14.id}`)!, session: ite14Sep16.id, status: AttendanceStatus.absent },
    { enr: enrollmentMap.get(`${joshua.id}-${ite18.id}`)!, session: ite18Sep15.id, status: AttendanceStatus.absent },
    { enr: enrollmentMap.get(`${joshua.id}-${ite18.id}`)!, session: ite18Sep17.id, status: AttendanceStatus.absent },
    { enr: enrollmentMap.get(`${carlo.id}-${ite18.id}`)!, session: ite18Sep17.id, status: AttendanceStatus.present },
  ];

  for (const r of records) {
    await prisma.attendanceRecord.upsert({
      where: { enrollmentId_sessionId: { enrollmentId: r.enr, sessionId: r.session } },
      update: {status: r.status},
      create: {
        enrollmentId: r.enr,
        sessionId: r.session,
        status: r.status,
        markedBy: profElena.id,
      },
    });
  }

  // 7. Active early warnings for Maria (ITE 14) and Joshua (ITE 18)
  for (const enrId of [
    enrollmentMap.get(`${maria.id}-${ite14.id}`)!,
    enrollmentMap.get(`${joshua.id}-${ite18.id}`)!,
  ]) {
    const exists = await prisma.earlyWarning.findFirst({
      where: { enrollmentId: enrId, categoryId: consecutiveCategory.id, warningStatus: WarningStatus.active },
    });
    if (!exists) {
      await prisma.earlyWarning.create({
        data: {
          enrollmentId: enrId,
          categoryId: consecutiveCategory.id,
          consecutiveAbsences: 2,
          absenceCount: 2,
          warningStatus: WarningStatus.active,
        },
      });
    }
  }

  // 8. Print ready-to-use JWTs for Postman testing
  const jwtService = new JwtService({ secret: process.env.JWT_SECRET });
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
    ite18Id: ite18.id,
    restrictedSubjectId: otherSubject.id,
    mariaStudentId: maria.id,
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