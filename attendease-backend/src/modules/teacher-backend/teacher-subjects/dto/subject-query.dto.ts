import { IsOptional, Matches } from 'class-validator';

const YEAR_MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

export class SubjectDetailsQueryDto {
  @IsOptional()
  @Matches(YEAR_MONTH_REGEX, {
    message: 'month must be in YYYY-MM format (for example, 2026-09).',
  })
  month?: string;
}