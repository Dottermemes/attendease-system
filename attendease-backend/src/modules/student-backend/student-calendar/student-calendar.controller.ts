import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../../../auth/decorators/current-user.decorator.js';
import { Roles } from '../../../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../auth/guards/roles.guard.js';
import { StudentCalendarQueryDto } from './dto/student-calendar-query.dto.js';
import { StudentCalendarService } from './student-calendar.service.js';

@Controller('student/calendar')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.student)
export class StudentCalendarController {
  constructor(
    private readonly studentCalendarService: StudentCalendarService,
  ) {}

  @Get('subjects')
  getEnrolledSubjects(@CurrentUser('userId') studentId: number) {
    return this.studentCalendarService.getEnrolledSubjects(studentId);
  }

  @Get('sessions')
  getCalendarSessions(
    @CurrentUser('userId') studentId: number,
    @Query() query: StudentCalendarQueryDto,
  ) {
    return this.studentCalendarService.getCalendarSessions(studentId, query);
  }
}