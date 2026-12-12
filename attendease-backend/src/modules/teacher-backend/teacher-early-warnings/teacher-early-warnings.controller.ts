import {
  Body,
  Controller,
  Get,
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
import { EarlyWarningQueryDto } from './dto/early-warning-query.dto.js';
import {
  CreateMonitoringLogDto,
  ResolveWarningDto,
  StartMonitoringDto,
  VerifyWarningDto,
} from './dto/monitoring-workflow.dto.js';
import { UpdateWarningStatusDto } from './dto/update-warning-status.dto.js';
import { TeacherEarlyWarningsService } from './teacher-early-warnings.service.js';

@Controller('teacher/early-warnings')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.faculty, UserRole.adviser)
export class TeacherEarlyWarningsController {
  constructor(
    private readonly teacherEarlyWarningsService: TeacherEarlyWarningsService,
  ) {}

  @Get('subjects')
  getAssignedSubjects(@CurrentUser('userId') facultyId: number) {
    return this.teacherEarlyWarningsService.getAssignedSubjects(facultyId);
  }

  @Get()
  getEarlyWarnings(
    @CurrentUser('userId') facultyId: number,
    @Query() query: EarlyWarningQueryDto,
  ) {
    return this.teacherEarlyWarningsService.getEarlyWarnings(facultyId, query);
  }

  @Get(':warningId')
  getEarlyWarningDetails(
    @CurrentUser('userId') facultyId: number,
    @Param('warningId', ParseIntPipe) warningId: number,
  ) {
    return this.teacherEarlyWarningsService.getEarlyWarningDetails(
      facultyId,
      warningId,
    );
  }

  @Patch(':warningId/verify')
  verifyWarning(
    @CurrentUser('userId') facultyId: number,
    @Param('warningId', ParseIntPipe) warningId: number,
    @Body() dto: VerifyWarningDto,
  ) {
    return this.teacherEarlyWarningsService.verifyWarning(
      facultyId,
      warningId,
      dto,
    );
  }

  @Patch(':warningId/monitor')
  startMonitoring(
    @CurrentUser('userId') facultyId: number,
    @Param('warningId', ParseIntPipe) warningId: number,
    @Body() dto: StartMonitoringDto,
  ) {
    return this.teacherEarlyWarningsService.startMonitoring(
      facultyId,
      warningId,
      dto,
    );
  }

  @Post(':warningId/monitoring-logs')
  addMonitoringLog(
    @CurrentUser('userId') facultyId: number,
    @Param('warningId', ParseIntPipe) warningId: number,
    @Body() dto: CreateMonitoringLogDto,
  ) {
    return this.teacherEarlyWarningsService.addMonitoringLog(
      facultyId,
      warningId,
      dto,
    );
  }

  @Patch(':warningId/resolve')
  resolveWarning(
    @CurrentUser('userId') facultyId: number,
    @Param('warningId', ParseIntPipe) warningId: number,
    @Body() dto: ResolveWarningDto,
  ) {
    return this.teacherEarlyWarningsService.resolveWarning(
      facultyId,
      warningId,
      dto,
    );
  }

  @Patch(':warningId/status')
  updateWarningStatus(
    @CurrentUser('userId') facultyId: number,
    @Param('warningId', ParseIntPipe) warningId: number,
    @Body() dto: UpdateWarningStatusDto,
  ) {
    return this.teacherEarlyWarningsService.updateWarningStatus(
      facultyId,
      warningId,
      dto,
    );
  }
}