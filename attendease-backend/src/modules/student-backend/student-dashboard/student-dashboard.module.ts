import { Module } from '@nestjs/common';
import { StudentDashboardController } from './student-dashboard.controller.js';
import { StudentDashboardService } from './student-dashboard.service.js';

@Module({
  controllers: [StudentDashboardController],
  providers: [StudentDashboardService]
})
export class StudentDashboardModule {}
