import { Module } from '@nestjs/common';
import { StudentCalendarController } from './student-calendar.controller.js';
import { StudentCalendarService } from './student-calendar.service.js';

@Module({
  controllers: [StudentCalendarController],
  providers: [StudentCalendarService]
})
export class StudentCalendarModule {}
