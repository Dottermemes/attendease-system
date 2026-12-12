import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../../../auth/decorators/current-user.decorator.js';
import { Roles } from '../../../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../auth/guards/roles.guard.js';
import { StudentAttendanceQueryDto } from './dto/student-attendance-query.dto.js';
import { StudentAttendanceService } from './student-attendance.service.js';

@Controller('student/attendance')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.student)
export class StudentAttendanceController {
  constructor(
    private readonly studentAttendanceService: StudentAttendanceService,
  ) {}

  @Get('subjects')
  getEnrolledSubjects(@CurrentUser('userId') studentId: number) {
    return this.studentAttendanceService.getEnrolledSubjects(studentId);
  }

  @Get('records')
  getAttendanceRecords(
    @CurrentUser('userId') studentId: number,
    @Query() query: StudentAttendanceQueryDto,
  ) {
    return this.studentAttendanceService.getAttendanceRecords(studentId, query);
  }
}