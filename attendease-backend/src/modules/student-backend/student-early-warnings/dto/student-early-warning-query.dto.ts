import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Min } from 'class-validator';

export const STUDENT_WARNING_FILTER_STATUSES = [
  'active',
  'acknowledged',
  'monitoring',
  'escalated',
  'resolved',
  'all',
] as const;
export type StudentWarningFilterStatus =
  (typeof STUDENT_WARNING_FILTER_STATUSES)[number];

export const STUDENT_WARNING_RISK_LEVELS = ['low', 'moderate', 'high'] as const;
export type StudentWarningRiskLevelFilter =
  (typeof STUDENT_WARNING_RISK_LEVELS)[number];

export class StudentEarlyWarningQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'subjectId must be an integer.' })
  @Min(1, { message: 'subjectId must be greater than 0.' })
  subjectId?: number;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsIn(STUDENT_WARNING_FILTER_STATUSES, {
    message:
      'status must be one of: active, acknowledged, monitoring, escalated, resolved, all.',
  })
  status?: StudentWarningFilterStatus;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsIn(STUDENT_WARNING_RISK_LEVELS, {
    message: 'riskLevel must be one of: low, moderate, high.',
  })
  riskLevel?: StudentWarningRiskLevelFilter;
}