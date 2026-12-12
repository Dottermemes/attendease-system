import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export const WARNING_FILTER_STATUSES = [
  'active',
  'acknowledged',
  'monitoring',
  'escalated',
  'resolved',
  'all',
] as const;
export type WarningFilterStatus = (typeof WARNING_FILTER_STATUSES)[number];

export const WARNING_RISK_LEVELS = ['low', 'moderate', 'high'] as const;
export type WarningRiskLevelFilter = (typeof WARNING_RISK_LEVELS)[number];

export class EarlyWarningQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'subjectId must be an integer.' })
  @Min(1, { message: 'subjectId must be greater than 0.' })
  subjectId?: number;

  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MaxLength(100, { message: 'search must not exceed 100 characters.' })
  search?: string;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsIn(WARNING_FILTER_STATUSES, {
    message:
      'status must be one of: active, acknowledged, monitoring, escalated, resolved, all.',
  })
  status?: WarningFilterStatus;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsIn(WARNING_RISK_LEVELS, {
    message: 'riskLevel must be one of: low, moderate, high.',
  })
  riskLevel?: WarningRiskLevelFilter;
}