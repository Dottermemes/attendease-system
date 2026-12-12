import { Module } from '@nestjs/common';
import { TeacherDashboardModule } from '../teacher-dashboard/teacher-dashboard.module.js';
import { TeacherEarlyWarningsController } from './teacher-early-warnings.controller.js';
import { TeacherEarlyWarningsService } from './teacher-early-warnings.service.js';

@Module({
  imports: [TeacherDashboardModule],
  controllers: [TeacherEarlyWarningsController],
  providers: [TeacherEarlyWarningsService],
})
export class TeacherEarlyWarningsModule {}