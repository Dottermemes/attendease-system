import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../../../auth/decorators/current-user.decorator.js';
import { Roles } from '../../../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../auth/guards/roles.guard.js';
import { AttendanceFilterDto } from './dto/attendance-filter.dto.js';
import {
  BulkUpdateAttendanceDto,
  UpdateAttendanceDto,
} from './dto/update-attendance.dto.js';
import { TeacherAttendanceService } from './teacher-attendance.service.js';

@Controller('teacher/attendance')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.faculty, UserRole.adviser)
export class TeacherAttendanceController {
  constructor(
    private readonly teacherAttendanceService: TeacherAttendanceService,
  ) {}

  @Get('subjects')
  getAssignedSubjects(@CurrentUser('userId') facultyId: number) {
    return this.teacherAttendanceService.getAssignedSubjects(facultyId);
  }

  @Get('records')
  getAttendanceRecords(
    @CurrentUser('userId') facultyId: number,
    @Query() query: AttendanceFilterDto,
  ) {
    return this.teacherAttendanceService.getAttendanceRecords(facultyId, query);
  }

  @Patch('records/bulk-update')
  bulkUpdateAttendanceRecords(
    @CurrentUser('userId') facultyId: number,
    @Body() dto: BulkUpdateAttendanceDto,
  ) {
    return this.teacherAttendanceService.bulkUpdateAttendanceRecords(
      facultyId,
      dto,
    );
  }

  @Get('records/:attendanceId')
  getAttendanceRecordById(
    @CurrentUser('userId') facultyId: number,
    @Param('attendanceId', ParseIntPipe) attendanceId: number,
  ) {
    return this.teacherAttendanceService.getAttendanceRecordById(
      facultyId,
      attendanceId,
    );
  }

  @Patch('records/:attendanceId')
  updateAttendanceRecord(
    @CurrentUser('userId') facultyId: number,
    @Param('attendanceId', ParseIntPipe) attendanceId: number,
    @Body() dto: UpdateAttendanceDto,
  ) {
    return this.teacherAttendanceService.updateAttendanceRecord(
      facultyId,
      attendanceId,
      dto,
    );
  }

  @Patch('sessions/:sessionId/lock')
  lockSession(
    @CurrentUser('userId') facultyId: number,
    @Param('sessionId', ParseIntPipe) sessionId: number,
  ) {
    return this.teacherAttendanceService.lockSession(facultyId, sessionId);
  }
}