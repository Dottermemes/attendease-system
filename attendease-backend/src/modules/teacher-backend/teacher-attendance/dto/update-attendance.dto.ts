import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  RECORDABLE_STATUSES,
  type RecordableAttendanceStatus,
} from '../../teacher-dashboard/dto/create-attendance.dto.js';

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export class UpdateAttendanceDto {
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsIn(RECORDABLE_STATUSES, {
    message:
      'status must be one of the following values: Present, Absent, Late, Excused.',
  })
  status!: RecordableAttendanceStatus;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  remarks?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string;
}

export class BulkAttendanceRecordItemDto {
  @Type(() => Number)
  @IsInt({ message: 'attendanceId must be an integer.' })
  @Min(1)
  attendanceId!: number;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsIn(RECORDABLE_STATUSES, {
    message:
      'status must be one of the following values: Present, Absent, Late, Excused.',
  })
  status!: RecordableAttendanceStatus;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  remarks?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string;
}

export class BulkUpdateAttendanceDto {
  @Type(() => Number)
  @IsInt({ message: 'subjectId must be an integer.' })
  @Min(1)
  subjectId!: number;

  @Matches(ISO_DATE_REGEX, {
    message: 'classDate must be in YYYY-MM-DD format.',
  })
  classDate!: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'records must contain at least one item.' })
  @ValidateNested({ each: true })
  @Type(() => BulkAttendanceRecordItemDto)
  records!: BulkAttendanceRecordItemDto[];
}