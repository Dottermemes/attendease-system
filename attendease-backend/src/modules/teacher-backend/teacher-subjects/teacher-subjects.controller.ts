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
import { SubjectDetailsQueryDto } from './dto/subject-query.dto.js';
import { UpdateSubjectDto } from './dto/update-subject.dto.js';
import { TeacherSubjectsService } from './teacher-subjects.service.js';

@Controller('teacher/subjects')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.faculty, UserRole.adviser)
export class TeacherSubjectsController {
  constructor(
    private readonly teacherSubjectsService: TeacherSubjectsService,
  ) {}

  @Get()
  getTeachingLoad(@CurrentUser('userId') facultyId: number) {
    return this.teacherSubjectsService.getTeachingLoad(facultyId);
  }

  @Get(':subjectId')
  getSubjectDetails(
    @CurrentUser('userId') facultyId: number,
    @Param('subjectId', ParseIntPipe) subjectId: number,
    @Query() query: SubjectDetailsQueryDto,
  ) {
    return this.teacherSubjectsService.getSubjectDetails(
      facultyId,
      subjectId,
      query.month,
    );
  }

  @Patch(':subjectId')
  updateSubject(
    @CurrentUser('userId') facultyId: number,
    @Param('subjectId', ParseIntPipe) subjectId: number,
    @Body() dto: UpdateSubjectDto,
  ) {
    return this.teacherSubjectsService.updateSubject(facultyId, subjectId, dto);
  }

  @Get(':subjectId/students')
  getSubjectStudents(
    @CurrentUser('userId') facultyId: number,
    @Param('subjectId', ParseIntPipe) subjectId: number,
  ) {
    return this.teacherSubjectsService.getSubjectStudents(facultyId, subjectId);
  }
}