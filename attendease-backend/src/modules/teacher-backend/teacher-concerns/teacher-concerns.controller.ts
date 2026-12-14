import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../../../auth/decorators/current-user.decorator.js';
import { Roles } from '../../../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../auth/guards/roles.guard.js';
import {
  ReviewExcuseRequestDto,
  UpdateAppointmentDto,
} from './dto/teacher-concerns.dto.js';
import { TeacherConcernsService } from './teacher-concerns.service.js';

@Controller('teacher/concerns')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.faculty, UserRole.adviser)
export class TeacherConcernsController {
  constructor(
    private readonly teacherConcernsService: TeacherConcernsService,
  ) {}

  @Get()
  getConcerns(@CurrentUser('userId') facultyId: number) {
    return this.teacherConcernsService.getConcerns(facultyId);
  }

  @Patch('excuse-requests/:excuseId')
  reviewExcuseRequest(
    @CurrentUser('userId') facultyId: number,
    @Param('excuseId', ParseIntPipe) excuseId: number,
    @Body() dto: ReviewExcuseRequestDto,
  ) {
    return this.teacherConcernsService.reviewExcuseRequest(
      facultyId,
      excuseId,
      dto,
    );
  }

  @Patch('appointments/:appointmentId')
  updateAppointment(
    @CurrentUser('userId') facultyId: number,
    @Param('appointmentId', ParseIntPipe) appointmentId: number,
    @Body() dto: UpdateAppointmentDto,
  ) {
    return this.teacherConcernsService.updateAppointment(
      facultyId,
      appointmentId,
      dto,
    );
  }
}
