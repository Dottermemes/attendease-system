import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { ISO_DATE_REGEX } from '../../../../common/utils/date.util.js';

export class VerifyWarningDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(500, {
    message: 'verificationNotes must not exceed 500 characters.',
  })
  verificationNotes?: string;

  @IsOptional()
  @IsBoolean({ message: 'startMonitoring must be a boolean.' })
  startMonitoring?: boolean;

  @IsOptional()
  @Matches(ISO_DATE_REGEX, {
    message: 'nextReviewDate must be in YYYY-MM-DD format.',
  })
  nextReviewDate?: string;
}

export class StartMonitoringDto {
  @Matches(ISO_DATE_REGEX, {
    message: 'nextReviewDate must be in YYYY-MM-DD format.',
  })
  nextReviewDate!: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'actionTaken cannot be empty.' })
  @MaxLength(100, { message: 'actionTaken must not exceed 100 characters.' })
  actionTaken?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(500, { message: 'notes must not exceed 500 characters.' })
  notes?: string;
}

export class CreateMonitoringLogDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'actionTaken is required.' })
  @MaxLength(100, { message: 'actionTaken must not exceed 100 characters.' })
  actionTaken!: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(500, { message: 'notes must not exceed 500 characters.' })
  notes?: string;

  @IsOptional()
  @Matches(ISO_DATE_REGEX, {
    message: 'nextReviewDate must be in YYYY-MM-DD format.',
  })
  nextReviewDate?: string;
}

export class ResolveWarningDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({
    message: 'resolutionNotes is required when resolving a warning.',
  })
  @MaxLength(500, {
    message: 'resolutionNotes must not exceed 500 characters.',
  })
  resolutionNotes!: string;
}