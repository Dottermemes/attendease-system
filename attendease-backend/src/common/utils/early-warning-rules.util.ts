import { AttendanceStatus, SessionStatus, WarningRiskLevel } from '@prisma/client';
import { formatDateOnly, getTodayManilaDateString } from './date.util.js';

export type EvaluatedRiskLevel = 'none' | WarningRiskLevel;

export interface AttendanceEvaluationInput {
  status: AttendanceStatus;
  sessionDate: Date;
  sessionStatus: SessionStatus;
}

export interface RiskAssessmentResult {
  shouldTriggerWarning: boolean;
  level: EvaluatedRiskLevel;
  rangeLabel: string;
  basis: string;
  consecutiveAbsences: number;
  totalAbsences: number;
  lateCount: number;
  heldSessionsCount: number;
  absenceRatePercent: number;
  recoveryStreak: number;
  firstAbsenceDate: string | null;
  latestAbsenceDate: string | null;
  absenceDates: string[];
  evaluatedAsOf: string;
}

const MIN_SESSIONS_FOR_RATE_RULE = 5;

export function evaluateStudentRisk(
  records: AttendanceEvaluationInput[],
  options?: {
    hasFailingGrade?: boolean;
    monitoringStartedAt?: Date | null;
  },
): RiskAssessmentResult {
  // Strictly exclude cancelled (No Class) sessions and sort chronologically (oldest -> newest)
  const validAsc = records
    .filter((r) => r.sessionStatus !== SessionStatus.no_class)
    .sort((a, b) => a.sessionDate.getTime() - b.sessionDate.getTime());

  const heldSessionsCount = validAsc.length;
  let totalAbsences = 0;
  let lateCount = 0;
  const allAbsentDatesAsc: string[] = [];

  for (const rec of validAsc) {
    if (rec.status === AttendanceStatus.absent) {
      totalAbsences++;
      allAbsentDatesAsc.push(formatDateOnly(rec.sessionDate));
    } else if (rec.status === AttendanceStatus.late) {
      lateCount++;
    }
  }

  // Count trailing consecutive unexcused absences (Present, Late, or Excused resets the streak)
  let consecutiveAbsences = 0;
  const consecutiveDatesDesc: string[] = [];
  for (let i = validAsc.length - 1; i >= 0; i--) {
    if (validAsc[i].status === AttendanceStatus.absent) {
      consecutiveAbsences++;
      consecutiveDatesDesc.push(formatDateOnly(validAsc[i].sessionDate));
    } else {
      break;
    }
  }

  // Count trailing present/late sessions since monitoring began (or overall trailing attendance)
  const monitoringCutoff = options?.monitoringStartedAt
    ? new Date(
        Date.UTC(
          options.monitoringStartedAt.getUTCFullYear(),
          options.monitoringStartedAt.getUTCMonth(),
          options.monitoringStartedAt.getUTCDate(),
        ),
      )
    : null;

  let recoveryStreak = 0;
  for (let i = validAsc.length - 1; i >= 0; i--) {
    const rec = validAsc[i];
    if (monitoringCutoff && rec.sessionDate.getTime() < monitoringCutoff.getTime()) {
      break;
    }
    if (
      rec.status === AttendanceStatus.present ||
      rec.status === AttendanceStatus.late
    ) {
      recoveryStreak++;
    } else {
      break;
    }
  }

  const absenceRatePercent =
    heldSessionsCount > 0
      ? Number(((totalAbsences / heldSessionsCount) * 100).toFixed(1))
      : 0;

  const hasFailingGrade = options?.hasFailingGrade ?? false;
  const rateEligible = heldSessionsCount >= MIN_SESSIONS_FOR_RATE_RULE;

  let level: EvaluatedRiskLevel = 'none';
  let rangeLabel = 'Normal / Good Standing';
  let basis =
    'Attendance is within acceptable limits across recorded held sessions (excluding No Class dates).';

  // Tier 3: Critical (High Risk)
  if (
    consecutiveAbsences >= 3 ||
    (rateEligible && absenceRatePercent >= 20) ||
    (hasFailingGrade && totalAbsences >= 2)
  ) {
    level = WarningRiskLevel.high;
    const reasons: string[] = [];
    if (consecutiveAbsences >= 3) {
      reasons.push(`${consecutiveAbsences} consecutive unexcused absences`);
    }
    if (rateEligible && absenceRatePercent >= 20) {
      reasons.push(
        `${absenceRatePercent}% absence rate (${totalAbsences}/${heldSessionsCount} held sessions, >= 20% FDA threshold)`,
      );
    }
    if (hasFailingGrade && totalAbsences >= 2) {
      reasons.push(
        `failing academic grade combined with ${totalAbsences} recorded absences`,
      );
    }
    rangeLabel =
      consecutiveAbsences >= 3
        ? `Critical (${consecutiveAbsences} Consecutive Absences)`
        : 'Critical (Intervention Required)';
    basis = `Triggered by ${reasons.join(' and ')} across held sessions (excluding No Class dates).`;
  }
  // Tier 2: At Risk (Moderate Risk)
  else if (
    consecutiveAbsences >= 2 ||
    (rateEligible && absenceRatePercent >= 10)
  ) {
    level = WarningRiskLevel.moderate;
    const reasons: string[] = [];
    if (consecutiveAbsences >= 2) {
      reasons.push(`${consecutiveAbsences} consecutive unexcused absences`);
    }
    if (rateEligible && absenceRatePercent >= 10) {
      reasons.push(
        `${absenceRatePercent}% absence rate (${totalAbsences}/${heldSessionsCount} held sessions, 10%–19% warning range)`,
      );
    }
    rangeLabel =
      consecutiveAbsences >= 2
        ? 'At Risk (2 Consecutive Absences)'
        : 'At Risk (10%–19% Absence Rate)';
    basis = `Triggered by ${reasons.join(' and ')} across held sessions (excluding No Class dates).`;
  }
  // Tier 1: Early Sign / Watchlist (Low Risk)
  else if (totalAbsences >= 2 || lateCount >= 3) {
    level = WarningRiskLevel.low;
    const reasons: string[] = [];
    if (totalAbsences >= 2) {
      reasons.push(`${totalAbsences} total non-consecutive absences`);
    }
    if (lateCount >= 3) {
      reasons.push(`${lateCount} late marks in this subject`);
    }
    rangeLabel =
      lateCount >= 3 && totalAbsences < 2
        ? `Early Sign (${lateCount} Late Marks)`
        : `Early Sign (${totalAbsences} Non-Consecutive Absences)`;
    basis = `Watchlist indicator based on ${reasons.join(' and ')} across held sessions (excluding No Class dates).`;
  }

  const consecutiveDatesAsc = consecutiveDatesDesc.reverse();
  const evidenceDates =
    consecutiveDatesAsc.length > 0 ? consecutiveDatesAsc : allAbsentDatesAsc;

  return {
    shouldTriggerWarning: level !== 'none',
    level,
    rangeLabel,
    basis,
    consecutiveAbsences,
    totalAbsences,
    lateCount,
    heldSessionsCount,
    absenceRatePercent,
    recoveryStreak,
    firstAbsenceDate: allAbsentDatesAsc[0] ?? null,
    latestAbsenceDate:
      allAbsentDatesAsc.length > 0
        ? allAbsentDatesAsc[allAbsentDatesAsc.length - 1]
        : null,
    absenceDates: evidenceDates,
    evaluatedAsOf: getTodayManilaDateString(),
  };
}