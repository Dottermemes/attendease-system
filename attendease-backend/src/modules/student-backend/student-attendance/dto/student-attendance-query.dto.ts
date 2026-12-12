import { Type } from 'class-transformer';
import { IsInt, IsOptional, Matches, Max, Min } from 'class-validator';
import { YEAR_MONTH_REGEX } from '../../../../common/utils/date.util.js';

export class StudentAttendanceQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'subjectId must be an integer.' })
  @Min(1, { message: 'subjectId must be greater than 0.' })
  subjectId?: number;

  @IsOptional()
  @Matches(YEAR_MONTH_REGEX, {
    message: 'month must be in YYYY-MM format (for example, 2026-09).',
  })
  month?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'page must be an integer.' })
  @Min(1, { message: 'page must be at least 1.' })
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit must be an integer.' })
  @Min(1, { message: 'limit must be at least 1.' })
  @Max(50, { message: 'limit must not exceed 50.' })
  limit?: number;
}