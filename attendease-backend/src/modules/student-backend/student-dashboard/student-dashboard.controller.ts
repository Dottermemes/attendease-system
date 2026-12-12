import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../../../auth/decorators/current-user.decorator.js';
import { Roles } from '../../../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../auth/guards/roles.guard.js';
import { StudentDashboardQueryDto } from './dto/student-dashboard-query.dto.js';
import { StudentDashboardService } from './student-dashboard.service.js';

@Controller('student/dashboard')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.student)
export class StudentDashboardController {
  constructor(
    private readonly studentDashboardService: StudentDashboardService,
  ) {}

  @Get('overview')
  getDashboardOverview(
    @CurrentUser('userId') studentId: number,
    @Query() query: StudentDashboardQueryDto,
  ) {
    return this.studentDashboardService.getDashboardOverview(studentId, query);
  }
}