import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

export class CreateExcuseRequestDto {
  @Type(() => Number)
  @IsInt({ message: 'attendanceRecordId must be an integer.' })
  @Min(1, { message: 'attendanceRecordId must be greater than 0.' })
  attendanceRecordId!: number;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'reason must be a string.' })
  @IsNotEmpty({ message: 'Explanation / reason is required.' })
  @MaxLength(255, { message: 'reason must not exceed 255 characters.' })
  reason!: string;

  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
  })
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString({ message: 'attachmentUrl must be a string.' })
  @MaxLength(255, { message: 'attachmentUrl must not exceed 255 characters.' })
  attachmentUrl?: string | null;
}

export class CreateAppointmentDto {
  @Type(() => Number)
  @IsInt({ message: 'adviserId must be an integer.' })
  @Min(1, { message: 'adviserId must be greater than 0.' })
  adviserId!: number;

  @IsDateString(
    {},
    { message: 'scheduledAt must be a valid ISO-8601 date and time.' },
  )
  scheduledAt!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'purpose must be a string.' })
  @IsNotEmpty({ message: 'Consultation purpose is required.' })
  @MaxLength(255, { message: 'purpose must not exceed 255 characters.' })
  purpose!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'earlyWarningId must be an integer.' })
  @Min(1, { message: 'earlyWarningId must be greater than 0.' })
  earlyWarningId?: number;
}
