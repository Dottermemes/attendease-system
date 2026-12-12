import { Module } from '@nestjs/common';
import { TeacherDashboardController } from './teacher-dashboard.controller.js';
import { TeacherDashboardService } from './teacher-dashboard.service.js';


@Module({
  controllers: [TeacherDashboardController],
  providers: [TeacherDashboardService],
  exports: [TeacherDashboardService]
})
export class TeacherDashboardModule {}