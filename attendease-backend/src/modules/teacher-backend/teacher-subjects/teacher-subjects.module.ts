import { Module } from '@nestjs/common';
import { TeacherDashboardModule } from '../teacher-dashboard/teacher-dashboard.module.js';
import { TeacherSubjectsController } from './teacher-subjects.controller.js';
import { TeacherSubjectsService } from './teacher-subjects.service.js';

@Module({
  imports: [TeacherDashboardModule],
  controllers: [TeacherSubjectsController],
  providers: [TeacherSubjectsService],
})
export class TeacherSubjectsModule {}