import { BadRequestException } from '@nestjs/common';

export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const YEAR_MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;

export function parseStrictDateOnly(
  dateStr: string,
  fieldName = 'date',
): Date {
  if (!ISO_DATE_REGEX.test(dateStr)) {
    throw new BadRequestException(
      `${fieldName} must be in YYYY-MM-DD format.`,
    );
  }

  const [year, month, day] = dateStr.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));

  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    throw new BadRequestException(
      `Invalid calendar date for ${fieldName}: "${dateStr}" does not exist.`,
    );
  }

  return parsed;
}

export function formatDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function getTodayManilaDateString(): string {
  return new Date(Date.now() + MANILA_OFFSET_MS).toISOString().slice(0, 10);
}

export function getCurrentManilaMonthString(): string {
  return new Date(Date.now() + MANILA_OFFSET_MS).toISOString().slice(0, 7);
}

export function getMonthDateRange(monthStr: string): {
  start: Date;
  end: Date;
} {
  if (!YEAR_MONTH_REGEX.test(monthStr)) {
    throw new BadRequestException('month must be in YYYY-MM format.');
  }
  const [year, month] = monthStr.split('-').map(Number);
  return {
    start: new Date(Date.UTC(year, month - 1, 1)),
    end: new Date(Date.UTC(year, month, 1)),
  };
}