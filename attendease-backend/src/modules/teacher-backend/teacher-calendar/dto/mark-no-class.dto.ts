import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export class MarkNoClassDto {
  @Type(() => Number)
  @IsInt({ message: 'subjectId must be an integer.' })
  @Min(1, { message: 'subjectId must be greater than 0.' })
  subjectId!: number;

  @Matches(ISO_DATE_REGEX, {
    message: 'classDate must be in YYYY-MM-DD format.',
  })
  classDate!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'reason is required when marking a No Class date.' })
  @MaxLength(255, { message: 'reason must not exceed 255 characters.' })
  reason!: string;

  @IsOptional()
  @IsBoolean({ message: 'confirmExistingRecords must be a boolean.' })
  confirmExistingRecords?: boolean;
}