import { Module } from '@nestjs/common';
import { TeacherDashboardModule } from '../teacher-dashboard/teacher-dashboard.module.js';
import { TeacherConcernsController } from './teacher-concerns.controller.js';
import { TeacherConcernsService } from './teacher-concerns.service.js';

@Module({
  imports: [TeacherDashboardModule],
  controllers: [TeacherConcernsController],
  providers: [TeacherConcernsService],
})
export class TeacherConcernsModule {}
