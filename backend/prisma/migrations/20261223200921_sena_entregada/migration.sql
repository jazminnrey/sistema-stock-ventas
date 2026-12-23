-- AlterTable
ALTER TABLE "reservations" ADD COLUMN     "delivered_at" TIMESTAMP(3),
ADD COLUMN     "delivered_by_id" INTEGER;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_delivered_by_id_fkey" FOREIGN KEY ("delivered_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Solo una seña se marca como entregada (una cuenta se lleva la prenda al anotarse).
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_delivered_only_reservation" CHECK ("delivered_at" IS NULL OR "kind" = 'RESERVATION');
