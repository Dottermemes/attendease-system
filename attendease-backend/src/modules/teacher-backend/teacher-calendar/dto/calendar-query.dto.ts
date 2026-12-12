import { Type } from 'class-transformer';
import { IsInt, IsOptional, Matches, Min } from 'class-validator';

const YEAR_MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

export class CalendarSessionsQueryDto {
  @Type(() => Number)
  @IsInt({ message: 'subjectId must be an integer.' })
  @Min(1, { message: 'subjectId must be greater than 0.' })
  subjectId!: number;

  @IsOptional()
  @Matches(YEAR_MONTH_REGEX, {
    message: 'month must be in YYYY-MM format (for example, 2026-09).',
  })
  month?: string;
}

export class CancelledClassesQueryDto {
  @IsOptional()
  @Matches(YEAR_MONTH_REGEX, {
    message: 'month must be in YYYY-MM format (for example, 2026-09).',
  })
  month?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'subjectId must be an integer.' })
  @Min(1, { message: 'subjectId must be greater than 0.' })
  subjectId?: number;
}