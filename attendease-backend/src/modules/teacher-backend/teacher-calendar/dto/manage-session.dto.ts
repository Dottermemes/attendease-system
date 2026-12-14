import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const YEAR_MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
const TIME_24H_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export class AllSessionsQueryDto {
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
  @IsIn(['scheduled', 'held', 'no_class'], {
    message: 'status must be one of: scheduled, held, no_class.',
  })
  status?: 'scheduled' | 'held' | 'no_class';
}

export class CreateSessionDto {
  @Type(() => Number)
  @IsInt({ message: 'subjectId must be an integer.' })
  @Min(1, { message: 'subjectId must be greater than 0.' })
  subjectId!: number;

  @Matches(ISO_DATE_REGEX, {
    message: 'sessionDate must be in YYYY-MM-DD format.',
  })
  sessionDate!: string;

  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed.length === 0 ? undefined : trimmed;
  })
  @Matches(TIME_24H_REGEX, {
    message: 'startTime must be in HH:MM (24-hour) format.',
  })
  startTime?: string;

  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed.length === 0 ? undefined : trimmed;
  })
  @Matches(TIME_24H_REGEX, {
    message: 'endTime must be in HH:MM (24-hour) format.',
  })
  endTime?: string;
}

export class UpdateSessionDto {
  @IsOptional()
  @Matches(ISO_DATE_REGEX, {
    message: 'sessionDate must be in YYYY-MM-DD format.',
  })
  sessionDate?: string;

  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
  })
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @Matches(TIME_24H_REGEX, {
    message: 'startTime must be in HH:MM (24-hour) format.',
  })
  startTime?: string | null;

  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
  })
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @Matches(TIME_24H_REGEX, {
    message: 'endTime must be in HH:MM (24-hour) format.',
  })
  endTime?: string | null;

  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
  })
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString({ message: 'room must be a string.' })
  @MaxLength(50, { message: 'room must not exceed 50 characters.' })
  room?: string | null;
}
