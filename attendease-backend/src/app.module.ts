import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { TeacherDashboardModule } from './modules/teacher-backend/teacher-dashboard/teacher-dashboard.module.js';
import { TeacherAttendanceModule } from './modules/teacher-backend/teacher-attendance/teacher-attendance.module.js';
import { TeacherSubjectsModule } from './modules/teacher-backend/teacher-subjects/teacher-subjects.module.js';
import { TeacherCalendarModule } from './modules/teacher-backend/teacher-calendar/teacher-calendar.module.js';
import { TeacherEarlyWarningsModule } from './modules/teacher-backend/teacher-early-warnings/teacher-early-warnings.module.js';
import { TeacherConcernsModule } from './modules/teacher-backend/teacher-concerns/teacher-concerns.module.js';
import { StudentAttendanceModule } from './modules/student-backend/student-attendance/student-attendance.module.js';
import { StudentDashboardModule } from './modules/student-backend/student-dashboard/student-dashboard.module.js';
import { StudentCalendarModule } from './modules/student-backend/student-calendar/student-calendar.module.js';
import { StudentEarlyWarningsModule } from './modules/student-backend/student-early-warnings/student-early-warnings.module.js';
import { StudentActionCenterModule } from './modules/student-backend/student-action-center/student-action-center.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuthModule,
    TeacherDashboardModule,
    TeacherAttendanceModule,
    TeacherSubjectsModule,
    TeacherCalendarModule,
    TeacherEarlyWarningsModule,
    TeacherConcernsModule,
    StudentAttendanceModule,
    StudentDashboardModule,
    StudentCalendarModule,
    StudentEarlyWarningsModule,
    StudentActionCenterModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
