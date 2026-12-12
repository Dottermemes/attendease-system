-- CreateEnum
CREATE TYPE "WarningRiskLevel" AS ENUM ('low', 'moderate', 'high');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "WarningStatus" ADD VALUE 'monitoring';
ALTER TYPE "WarningStatus" ADD VALUE 'escalated';

-- AlterTable
ALTER TABLE "early_warnings" ADD COLUMN     "monitoring_started_at" TIMESTAMP(3),
ADD COLUMN     "next_review_date" DATE,
ADD COLUMN     "range_label" VARCHAR(120) NOT NULL DEFAULT 'At Risk (2 Consecutive Absences)',
ADD COLUMN     "recovery_streak" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "resolution_notes" TEXT,
ADD COLUMN     "risk_level" "WarningRiskLevel" NOT NULL DEFAULT 'moderate',
ADD COLUMN     "trigger_basis" TEXT,
ADD COLUMN     "verification_notes" TEXT;

-- CreateTable
CREATE TABLE "early_warning_monitoring_logs" (
    "id" SERIAL NOT NULL,
    "warning_id" INTEGER NOT NULL,
    "monitored_by" INTEGER NOT NULL,
    "action_taken" VARCHAR(100) NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "early_warning_monitoring_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "early_warning_monitoring_logs_warning_id_idx" ON "early_warning_monitoring_logs"("warning_id");

-- AddForeignKey
ALTER TABLE "early_warning_monitoring_logs" ADD CONSTRAINT "early_warning_monitoring_logs_warning_id_fkey" FOREIGN KEY ("warning_id") REFERENCES "early_warnings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "early_warning_monitoring_logs" ADD CONSTRAINT "early_warning_monitoring_logs_monitored_by_fkey" FOREIGN KEY ("monitored_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
