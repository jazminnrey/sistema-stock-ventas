-- AlterEnum
ALTER TYPE "PaymentMethod" ADD VALUE 'PAYROLL';

-- AlterTable
ALTER TABLE "customers" ADD COLUMN     "cash_price" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "reservation_items" ADD COLUMN     "card_unit_price" DECIMAL(12,2);

-- AlterTable
ALTER TABLE "reservations" ADD COLUMN     "channel" "SaleChannel" NOT NULL DEFAULT 'STORE';
