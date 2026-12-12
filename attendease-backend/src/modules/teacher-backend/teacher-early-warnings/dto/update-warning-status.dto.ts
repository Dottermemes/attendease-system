import { Transform } from 'class-transformer';
import { IsIn } from 'class-validator';

export const UPDATABLE_WARNING_STATUSES = [
  'acknowledged',
  'resolved',
] as const;
export type UpdatableWarningStatus =
  (typeof UPDATABLE_WARNING_STATUSES)[number];

export class UpdateWarningStatusDto {
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsIn(UPDATABLE_WARNING_STATUSES, {
    message:
      'status must be one of the following values: acknowledged, resolved.',
  })
  status!: UpdatableWarningStatus;
}