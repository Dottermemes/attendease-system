import { Module } from '@nestjs/common';
import { TeacherDashboardModule } from '../teacher-dashboard/teacher-dashboard.module.js';
import { TeacherCalendarController } from './teacher-calendar.controller.js';
import { TeacherCalendarService } from './teacher-calendar.service.js';

@Module({
  imports: [TeacherDashboardModule],
  controllers: [TeacherCalendarController],
  providers: [TeacherCalendarService],
})
export class TeacherCalendarModule {}