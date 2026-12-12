import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../../../auth/decorators/current-user.decorator.js';
import { Roles } from '../../../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../auth/guards/roles.guard.js';
import { CreateAttendanceDto } from './dto/create-attendance.dto.js';
import {
  ClassStatusQueryDto,
  DateQueryDto,
  StudentsQueryDto,
} from './dto/dashboard-query.dto.js';
import { TeacherDashboardService } from './teacher-dashboard.service.js';

@Controller('teacher/dashboard')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.faculty, UserRole.adviser)
export class TeacherDashboardController {
  constructor(
    private readonly teacherDashboardService: TeacherDashboardService,
  ) {}

  @Get('overview')
  getOverview(
    @CurrentUser('userId') facultyId: number,
    @Query() query: DateQueryDto,
  ) {
    return this.teacherDashboardService.getOverview(facultyId, query.date);
  }

  @Get('attendance-summary')
  getAttendanceSummary(
    @CurrentUser('userId') facultyId: number,
    @Query() query: DateQueryDto,
  ) {
    return this.teacherDashboardService.getAttendanceSummary(
      facultyId,
      query.date,
    );
  }

  @Get('subjects')
  getAssignedSubjects(@CurrentUser('userId') facultyId: number) {
    return this.teacherDashboardService.getAssignedSubjects(facultyId);
  }

  @Get('students')
  getStudents(
    @CurrentUser('userId') facultyId: number,
    @Query() query: StudentsQueryDto,
  ) {
    return this.teacherDashboardService.getSubjectStudents(
      facultyId,
      query.subjectId,
    );
  }

  @Get('class-status')
  getClassStatus(
    @CurrentUser('userId') facultyId: number,
    @Query() query: ClassStatusQueryDto,
  ) {
    return this.teacherDashboardService.getClassStatus(
      facultyId,
      query.subjectId,
      query.date,
    );
  }

  @Post('attendance')
  @HttpCode(HttpStatus.CREATED)
  recordAttendance(
    @CurrentUser('userId') facultyId: number,
    @Body() dto: CreateAttendanceDto,
  ) {
    return this.teacherDashboardService.recordAttendance(facultyId, dto);
  }

  @Get('early-warnings')
  getEarlyWarnings(@CurrentUser('userId') facultyId: number) {
    return this.teacherDashboardService.getEarlyWarnings(facultyId);
  }
}