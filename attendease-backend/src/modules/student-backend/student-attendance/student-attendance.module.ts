import { Module } from '@nestjs/common';
import { StudentAttendanceController } from './student-attendance.controller.js';
import { StudentAttendanceService } from './student-attendance.service.js';

@Module({
  controllers: [StudentAttendanceController],
  providers: [StudentAttendanceService]
})
export class StudentAttendanceModule {}
