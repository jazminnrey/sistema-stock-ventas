-- HU-26, parte 1 (contrato S5 §6): feriados, cambios, devoluciones y saldos a favor.
-- Las ventas que ya existen quedan con price_kind en NULL: no se sabe si fueron promoción.

-- CreateEnum
CREATE TYPE "PriceKind" AS ENUM ('REGULAR', 'PROMO', 'QUANTITY', 'CASH_ONLY');

-- AlterTable
ALTER TABLE "sale_items" ADD COLUMN     "price_kind" "PriceKind";

-- AlterTable
ALTER TABLE "stock_movements" ADD COLUMN     "exchange_id" INTEGER;

-- CreateTable
CREATE TABLE "closed_days" (
    "date" DATE NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "closed_days_pkey" PRIMARY KEY ("date")
);

-- CreateTable
CREATE TABLE "exchanges" (
    "id" SERIAL NOT NULL,
    "sale_id" INTEGER,
    "user_id" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "price_list" "PriceList",
    "returned_total" DECIMAL(12,2) NOT NULL,
    "delivered_total" DECIMAL(12,2) NOT NULL,
    "request_id" UUID NOT NULL,
    "request_hash" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exchanges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exchange_returns" (
    "id" SERIAL NOT NULL,
    "exchange_id" INTEGER NOT NULL,
    "sale_item_id" INTEGER,
    "variant_id" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price" DECIMAL(12,2) NOT NULL,
    "line_total" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "exchange_returns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exchange_deliveries" (
    "id" SERIAL NOT NULL,
    "exchange_id" INTEGER NOT NULL,
    "variant_id" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price" DECIMAL(12,2) NOT NULL,
    "line_total" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "exchange_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exchange_payments" (
    "id" SERIAL NOT NULL,
    "exchange_id" INTEGER NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "installments" INTEGER,
    "reference" TEXT,

    CONSTRAINT "exchange_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "store_credits" (
    "id" SERIAL NOT NULL,
    "exchange_id" INTEGER NOT NULL,
    "holder_name" TEXT NOT NULL,
    "holder_phone" TEXT NOT NULL,
    "original_amount" DECIMAL(12,2) NOT NULL,
    "expires_on" DATE NOT NULL,
    "issued_by_id" INTEGER NOT NULL,
    "issued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "store_credits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "exchanges_request_id_key" ON "exchanges"("request_id");

-- CreateIndex
CREATE INDEX "exchanges_sale_id_idx" ON "exchanges"("sale_id");

-- CreateIndex
CREATE INDEX "exchanges_created_at_idx" ON "exchanges"("created_at");

-- CreateIndex
CREATE INDEX "exchange_returns_exchange_id_idx" ON "exchange_returns"("exchange_id");

-- CreateIndex
CREATE INDEX "exchange_returns_sale_item_id_idx" ON "exchange_returns"("sale_item_id");

-- CreateIndex
CREATE INDEX "exchange_returns_variant_id_idx" ON "exchange_returns"("variant_id");

-- CreateIndex
CREATE INDEX "exchange_deliveries_exchange_id_idx" ON "exchange_deliveries"("exchange_id");

-- CreateIndex
CREATE INDEX "exchange_deliveries_variant_id_idx" ON "exchange_deliveries"("variant_id");

-- CreateIndex
CREATE INDEX "exchange_payments_exchange_id_idx" ON "exchange_payments"("exchange_id");

-- CreateIndex
CREATE UNIQUE INDEX "store_credits_exchange_id_key" ON "store_credits"("exchange_id");

-- CreateIndex
CREATE INDEX "stock_movements_exchange_id_idx" ON "stock_movements"("exchange_id");

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_exchange_id_fkey" FOREIGN KEY ("exchange_id") REFERENCES "exchanges"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exchanges" ADD CONSTRAINT "exchanges_sale_id_fkey" FOREIGN KEY ("sale_id") REFERENCES "sales"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exchanges" ADD CONSTRAINT "exchanges_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exchange_returns" ADD CONSTRAINT "exchange_returns_exchange_id_fkey" FOREIGN KEY ("exchange_id") REFERENCES "exchanges"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exchange_returns" ADD CONSTRAINT "exchange_returns_sale_item_id_fkey" FOREIGN KEY ("sale_item_id") REFERENCES "sale_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exchange_returns" ADD CONSTRAINT "exchange_returns_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exchange_deliveries" ADD CONSTRAINT "exchange_deliveries_exchange_id_fkey" FOREIGN KEY ("exchange_id") REFERENCES "exchanges"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exchange_deliveries" ADD CONSTRAINT "exchange_deliveries_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exchange_payments" ADD CONSTRAINT "exchange_payments_exchange_id_fkey" FOREIGN KEY ("exchange_id") REFERENCES "exchanges"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_credits" ADD CONSTRAINT "store_credits_exchange_id_fkey" FOREIGN KEY ("exchange_id") REFERENCES "exchanges"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_credits" ADD CONSTRAINT "store_credits_issued_by_id_fkey" FOREIGN KEY ("issued_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A mano (Prisma no los sabe hacer):

ALTER TABLE "exchanges" ADD CONSTRAINT "exchanges_totals"
  CHECK ("returned_total" > 0 AND "delivered_total" >= 0);
ALTER TABLE "exchange_returns" ADD CONSTRAINT "exchange_returns_positive"
  CHECK ("quantity" > 0 AND "unit_price" >= 0 AND "line_total" >= 0);
ALTER TABLE "exchange_deliveries" ADD CONSTRAINT "exchange_deliveries_positive"
  CHECK ("quantity" > 0 AND "unit_price" >= 0 AND "line_total" >= 0);
ALTER TABLE "exchange_payments" ADD CONSTRAINT "exchange_payments_amount_positive" CHECK ("amount" > 0);
ALTER TABLE "exchange_payments" ADD CONSTRAINT "exchange_payments_installments_credit_only"
  CHECK (("method" = 'CREDIT' AND "installments" IS NOT NULL AND "installments" IN (1, 3, 6))
    OR ("method" <> 'CREDIT' AND "installments" IS NULL));
ALTER TABLE "store_credits" ADD CONSTRAINT "store_credits_amount_positive" CHECK ("original_amount" > 0);

-- Lo devuelto entra y lo entregado sale, siempre con su cambio; los demás movimientos no llevan cambio.
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_exchange"
  CHECK (("type" IN ('EXCHANGE_RETURN', 'EXCHANGE_DELIVERY')) = ("exchange_id" IS NOT NULL)
    AND ("type" <> 'EXCHANGE_RETURN' OR "quantity" > 0)
    AND ("type" <> 'EXCHANGE_DELIVERY' OR "quantity" < 0));

-- Historiales inalterables (RNF-09), como los movimientos de stock.
CREATE TRIGGER "exchanges_append_only" BEFORE UPDATE OR DELETE ON "exchanges"
  FOR EACH ROW EXECUTE FUNCTION "forbid_history_change"();
CREATE TRIGGER "exchange_returns_append_only" BEFORE UPDATE OR DELETE ON "exchange_returns"
  FOR EACH ROW EXECUTE FUNCTION "forbid_history_change"();
CREATE TRIGGER "exchange_deliveries_append_only" BEFORE UPDATE OR DELETE ON "exchange_deliveries"
  FOR EACH ROW EXECUTE FUNCTION "forbid_history_change"();
CREATE TRIGGER "exchange_payments_append_only" BEFORE UPDATE OR DELETE ON "exchange_payments"
  FOR EACH ROW EXECUTE FUNCTION "forbid_history_change"();
CREATE TRIGGER "store_credits_append_only" BEFORE UPDATE OR DELETE ON "store_credits"
  FOR EACH ROW EXECUTE FUNCTION "forbid_history_change"();
