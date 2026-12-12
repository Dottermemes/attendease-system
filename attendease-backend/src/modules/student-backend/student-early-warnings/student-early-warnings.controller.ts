import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../../../auth/decorators/current-user.decorator.js';
import { Roles } from '../../../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../auth/guards/roles.guard.js';
import { StudentEarlyWarningQueryDto } from './dto/student-early-warning-query.dto.js';
import { StudentEarlyWarningsService } from './student-early-warnings.service.js';

@Controller('student/early-warnings')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.student)
export class StudentEarlyWarningsController {
  constructor(
    private readonly studentEarlyWarningsService: StudentEarlyWarningsService,
  ) {}

  @Get()
  getMyEarlyWarnings(
    @CurrentUser('userId') studentId: number,
    @Query() query: StudentEarlyWarningQueryDto,
  ) {
    return this.studentEarlyWarningsService.getMyEarlyWarnings(
      studentId,
      query,
    );
  }

  @Get(':warningId')
  getMyEarlyWarningDetail(
    @CurrentUser('userId') studentId: number,
    @Param('warningId', ParseIntPipe) warningId: number,
  ) {
    return this.studentEarlyWarningsService.getMyEarlyWarningDetail(
      studentId,
      warningId,
    );
  }
}