import { Module } from '@nestjs/common';
import { TeacherDashboardModule } from '../teacher-dashboard/teacher-dashboard.module.js';
import { TeacherAttendanceController } from './teacher-attendance.controller.js';
import { TeacherAttendanceService } from './teacher-attendance.service.js';

@Module({
  imports: [TeacherDashboardModule],
  controllers: [TeacherAttendanceController],
  providers: [TeacherAttendanceService],
})
export class TeacherAttendanceModule {}