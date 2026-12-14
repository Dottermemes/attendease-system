import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class ReviewExcuseRequestDto {
  @IsIn(['approved', 'rejected'], {
    message: 'status must be either approved or rejected.',
  })
  status!: 'approved' | 'rejected';

  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed.length === 0 ? undefined : trimmed;
  })
  @IsString({ message: 'responseNote must be a string.' })
  @MaxLength(220, { message: 'responseNote must not exceed 220 characters.' })
  responseNote?: string;
}

export class UpdateAppointmentDto {
  @IsIn(['Pending', 'Confirmed', 'Completed', 'Cancelled'], {
    message: 'status must be one of: Pending, Confirmed, Completed, Cancelled.',
  })
  status!: 'Pending' | 'Confirmed' | 'Completed' | 'Cancelled';

  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
  })
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString({ message: 'notes must be a string.' })
  @MaxLength(255, { message: 'notes must not exceed 255 characters.' })
  notes?: string | null;

  @IsOptional()
  @IsDateString(
    {},
    { message: 'scheduledAt must be a valid ISO-8601 date and time.' },
  )
  scheduledAt?: string;
}
