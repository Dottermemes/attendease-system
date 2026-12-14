import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../../../auth/decorators/current-user.decorator.js';
import { Roles } from '../../../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../auth/guards/roles.guard.js';
import {
  CreateAppointmentDto,
  CreateExcuseRequestDto,
} from './dto/student-action-center.dto.js';
import { StudentActionCenterService } from './student-action-center.service.js';

@Controller('student/action-center')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.student)
export class StudentActionCenterController {
  constructor(
    private readonly studentActionCenterService: StudentActionCenterService,
  ) {}

  @Get()
  getActionCenter(@CurrentUser('userId') studentId: number) {
    return this.studentActionCenterService.getActionCenter(studentId);
  }

  @Post('excuse-requests')
  @HttpCode(HttpStatus.CREATED)
  createExcuseRequest(
    @CurrentUser('userId') studentId: number,
    @Body() dto: CreateExcuseRequestDto,
  ) {
    return this.studentActionCenterService.createExcuseRequest(studentId, dto);
  }

  @Delete('excuse-requests/:excuseId')
  cancelExcuseRequest(
    @CurrentUser('userId') studentId: number,
    @Param('excuseId', ParseIntPipe) excuseId: number,
  ) {
    return this.studentActionCenterService.cancelExcuseRequest(
      studentId,
      excuseId,
    );
  }

  @Post('appointments')
  @HttpCode(HttpStatus.CREATED)
  createAppointment(
    @CurrentUser('userId') studentId: number,
    @Body() dto: CreateAppointmentDto,
  ) {
    return this.studentActionCenterService.createAppointment(studentId, dto);
  }

  @Patch('appointments/:appointmentId/cancel')
  cancelAppointment(
    @CurrentUser('userId') studentId: number,
    @Param('appointmentId', ParseIntPipe) appointmentId: number,
  ) {
    return this.studentActionCenterService.cancelAppointment(
      studentId,
      appointmentId,
    );
  }
}
