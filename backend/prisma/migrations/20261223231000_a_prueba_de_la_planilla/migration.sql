-- AlterTable
ALTER TABLE "legacy_trials" ADD COLUMN     "changed_at" TIMESTAMP(3),
ADD COLUMN     "changed_by_id" INTEGER,
ADD COLUMN     "reservation_id" INTEGER,
ADD COLUMN     "sheet_status" "LegacyTrialStatus";

-- CreateIndex
CREATE UNIQUE INDEX "legacy_trials_reservation_id_key" ON "legacy_trials"("reservation_id");

-- AddForeignKey
ALTER TABLE "legacy_trials" ADD CONSTRAINT "legacy_trials_changed_by_id_fkey" FOREIGN KEY ("changed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "legacy_trials" ADD CONSTRAINT "legacy_trials_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

