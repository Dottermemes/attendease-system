import { IsOptional, Matches } from 'class-validator';
import { YEAR_MONTH_REGEX } from '../../../../common/utils/date.util.js';

export class StudentDashboardQueryDto {
  @IsOptional()
  @Matches(YEAR_MONTH_REGEX, {
    message: 'month must be in YYYY-MM format (for example, 2026-09).',
  })
  month?: string;
}