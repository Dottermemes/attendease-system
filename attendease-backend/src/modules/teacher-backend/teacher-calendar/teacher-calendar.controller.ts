import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../../../auth/decorators/current-user.decorator.js';
import { Roles } from '../../../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../auth/guards/roles.guard.js';
import {
  CalendarSessionsQueryDto,
  CancelledClassesQueryDto,
} from './dto/calendar-query.dto.js';
import {
  AllSessionsQueryDto,
  CreateSessionDto,
  UpdateSessionDto,
} from './dto/manage-session.dto.js';
import { MarkNoClassDto } from './dto/mark-no-class.dto.js';
import { TeacherCalendarService } from './teacher-calendar.service.js';

@Controller('teacher/calendar')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.faculty, UserRole.adviser)
export class TeacherCalendarController {
  constructor(
    private readonly teacherCalendarService: TeacherCalendarService,
  ) {}

  @Get('subjects')
  getAssignedSubjects(@CurrentUser('userId') facultyId: number) {
    return this.teacherCalendarService.getAssignedSubjects(facultyId);
  }

  @Get('sessions')
  getCalendarSessions(
    @CurrentUser('userId') facultyId: number,
    @Query() query: CalendarSessionsQueryDto,
  ) {
    return this.teacherCalendarService.getCalendarSessions(facultyId, query);
  }

  @Get('all-sessions')
  getAllSessions(
    @CurrentUser('userId') facultyId: number,
    @Query() query: AllSessionsQueryDto,
  ) {
    return this.teacherCalendarService.getAllSessions(facultyId, query);
  }

  @Post('sessions')
  @HttpCode(HttpStatus.CREATED)
  createSession(
    @CurrentUser('userId') facultyId: number,
    @Body() dto: CreateSessionDto,
  ) {
    return this.teacherCalendarService.createSession(facultyId, dto);
  }

  @Patch('sessions/:sessionId')
  updateSession(
    @CurrentUser('userId') facultyId: number,
    @Param('sessionId', ParseIntPipe) sessionId: number,
    @Body() dto: UpdateSessionDto,
  ) {
    return this.teacherCalendarService.updateSession(facultyId, sessionId, dto);
  }

  @Get('cancelled')
  getCancelledClasses(
    @CurrentUser('userId') facultyId: number,
    @Query() query: CancelledClassesQueryDto,
  ) {
    return this.teacherCalendarService.getCancelledClasses(facultyId, query);
  }

  @Post('no-class')
  @HttpCode(HttpStatus.OK)
  markNoClass(
    @CurrentUser('userId') facultyId: number,
    @Body() dto: MarkNoClassDto,
  ) {
    return this.teacherCalendarService.markNoClass(facultyId, dto);
  }

  @Patch('sessions/:sessionId/restore')
  restoreSession(
    @CurrentUser('userId') facultyId: number,
    @Param('sessionId', ParseIntPipe) sessionId: number,
  ) {
    return this.teacherCalendarService.restoreSession(facultyId, sessionId);
  }
}