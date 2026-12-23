-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "StockMovementType" ADD VALUE 'RESERVATION';
ALTER TYPE "StockMovementType" ADD VALUE 'RESERVATION_RELEASE';

-- DropForeignKey
ALTER TABLE "store_credits" DROP CONSTRAINT "store_credits_exchange_id_fkey";

-- AlterTable
ALTER TABLE "cash_movements" ADD COLUMN     "reservation_payment_id" INTEGER;

-- AlterTable
ALTER TABLE "stock_movements" ADD COLUMN     "reservation_id" INTEGER;

-- AlterTable
ALTER TABLE "store_credits" ADD COLUMN     "reservation_id" INTEGER,
ALTER COLUMN "exchange_id" DROP NOT NULL;

-- CreateTable
CREATE TABLE "customers" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reservations" (
    "id" SERIAL NOT NULL,
    "customer_id" INTEGER NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'RESERVATION',
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "total" DECIMAL(12,2) NOT NULL,
    "paid" DECIMAL(12,2) NOT NULL,
    "description" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" INTEGER,
    "legacy_key" TEXT,
    "legacy_data" JSONB,
    "sale_id" INTEGER,
    "cancel_reason" TEXT,

    CONSTRAINT "reservations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reservation_items" (
    "id" SERIAL NOT NULL,
    "reservation_id" INTEGER NOT NULL,
    "variant_id" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "reservation_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reservation_payments" (
    "id" SERIAL NOT NULL,
    "reservation_id" INTEGER NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "installments" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "user_id" INTEGER NOT NULL,

    CONSTRAINT "reservation_payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "reservations_legacy_key_key" ON "reservations"("legacy_key");

-- CreateIndex
CREATE UNIQUE INDEX "reservations_sale_id_key" ON "reservations"("sale_id");

-- CreateIndex
CREATE UNIQUE INDEX "reservation_items_reservation_id_variant_id_key" ON "reservation_items"("reservation_id", "variant_id");

-- CreateIndex
CREATE INDEX "reservation_payments_reservation_id_idx" ON "reservation_payments"("reservation_id");

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_credits" ADD CONSTRAINT "store_credits_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_credits" ADD CONSTRAINT "store_credits_exchange_id_fkey" FOREIGN KEY ("exchange_id") REFERENCES "exchanges"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_movements" ADD CONSTRAINT "cash_movements_reservation_payment_id_fkey" FOREIGN KEY ("reservation_payment_id") REFERENCES "reservation_payments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_sale_id_fkey" FOREIGN KEY ("sale_id") REFERENCES "sales"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservation_items" ADD CONSTRAINT "reservation_items_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservation_items" ADD CONSTRAINT "reservation_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservation_payments" ADD CONSTRAINT "reservation_payments_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservation_payments" ADD CONSTRAINT "reservation_payments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "cash_movements_reservation_payment_id_key" ON "cash_movements"("reservation_payment_id");
CREATE UNIQUE INDEX "store_credits_reservation_id_key" ON "store_credits"("reservation_id");
ALTER TABLE store_credits ADD CHECK (num_nonnulls(exchange_id,reservation_id)=1);
ALTER TABLE reservation_items ADD CHECK(quantity>0 AND unit_price>0);
ALTER TABLE reservation_payments ADD CHECK(amount>0 AND method<>'VOUCHER' AND ((method='CREDIT' AND installments IS NOT NULL AND installments IN (1,3,6)) OR (method<>'CREDIT' AND installments IS NULL)));
ALTER TABLE reservations ADD CHECK (kind IN ('RESERVATION','ACCOUNT','UNKNOWN') AND status IN ('PENDING','PAID','CANCELLED') AND (legacy_key IS NOT NULL OR (total>0 AND paid>=0 AND paid<=total)));
ALTER TABLE cash_movements DROP CONSTRAINT cash_movements_check;
ALTER TABLE cash_movements ADD CONSTRAINT cash_movements_check CHECK (amount>0 AND
 (CASE kind
 WHEN 'RESERVATION' THEN reservation_payment_id IS NOT NULL AND destination='DRAWER' AND source IS NULL
 WHEN 'SALE' THEN sale_payment_id IS NOT NULL AND destination='DRAWER' AND source IS NULL
 WHEN 'EXCHANGE' THEN exchange_payment_id IS NOT NULL AND destination='DRAWER' AND source IS NULL
 WHEN 'VOID' THEN original_id IS NOT NULL AND source='DRAWER' AND destination IS NULL
 WHEN 'TRANSFER' THEN source<>destination AND reason IS NOT NULL
 WHEN 'EXPENSE' THEN source IS NOT NULL AND destination IS NULL AND reason IS NOT NULL
 WHEN 'WITHDRAWAL' THEN source IS NOT NULL AND destination IS NULL AND reason IS NOT NULL
 ELSE false END) IS TRUE
 AND num_nonnulls(reservation_payment_id,sale_payment_id,exchange_payment_id,original_id)=CASE WHEN kind IN ('SALE','EXCHANGE','VOID','RESERVATION') THEN 1 ELSE 0 END
 AND source IN ('DRAWER','RESERVE') AND destination IN ('DRAWER','RESERVE'));
