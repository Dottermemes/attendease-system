import { Type } from 'class-transformer';
import { IsInt, IsOptional, Matches, Min } from 'class-validator';

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export class DateQueryDto {
  @IsOptional()
  @Matches(ISO_DATE_REGEX, {
    message: 'date must be in YYYY-MM-DD format.',
  })
  date?: string;
}

export class StudentsQueryDto {
  @Type(() => Number)
  @IsInt({ message: 'subjectId must be an integer.' })
  @Min(1, { message: 'subjectId must be greater than 0.' })
  subjectId!: number;
}

export class ClassStatusQueryDto {
  @Type(() => Number)
  @IsInt({ message: 'subjectId must be an integer.' })
  @Min(1, { message: 'subjectId must be greater than 0.' })
  subjectId!: number;

  @Matches(ISO_DATE_REGEX, {
    message: 'date must be in YYYY-MM-DD format.',
  })
  date!: string;
}