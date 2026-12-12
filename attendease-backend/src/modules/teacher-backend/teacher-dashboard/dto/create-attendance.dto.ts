import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const RECORDABLE_STATUSES = [
  'present',
  'absent',
  'late',
  'excused',
] as const;
export type RecordableAttendanceStatus =
  (typeof RECORDABLE_STATUSES)[number];

export class CreateAttendanceDto {
  @Type(() => Number)
  @IsInt({ message: 'subjectId must be an integer.' })
  @Min(1)
  subjectId!: number;

  @Type(() => Number)
  @IsInt({ message: 'studentId must be an integer.' })
  @Min(1)
  studentId!: number;

  @Matches(ISO_DATE_REGEX, {
    message: 'date must be in YYYY-MM-DD format.',
  })
  date!: string;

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
}