-- HU-26, parte 2 (contrato S5 §7): en qué venta se usó cada saldo a favor. Solo agrega una tabla.

-- CreateTable
CREATE TABLE "store_credit_uses" (
    "id" SERIAL NOT NULL,
    "store_credit_id" INTEGER NOT NULL,
    "sale_id" INTEGER NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "store_credit_uses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "store_credit_uses_sale_id_key" ON "store_credit_uses"("sale_id");

-- CreateIndex
CREATE INDEX "store_credit_uses_store_credit_id_idx" ON "store_credit_uses"("store_credit_id");

-- AddForeignKey
ALTER TABLE "store_credit_uses" ADD CONSTRAINT "store_credit_uses_store_credit_id_fkey" FOREIGN KEY ("store_credit_id") REFERENCES "store_credits"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_credit_uses" ADD CONSTRAINT "store_credit_uses_sale_id_fkey" FOREIGN KEY ("sale_id") REFERENCES "sales"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A mano (Prisma no los sabe hacer):
ALTER TABLE "store_credit_uses" ADD CONSTRAINT "store_credit_uses_amount_positive" CHECK ("amount" > 0);

-- Historial inalterable (RNF-09), como los saldos.
CREATE TRIGGER "store_credit_uses_append_only" BEFORE UPDATE OR DELETE ON "store_credit_uses"
  FOR EACH ROW EXECUTE FUNCTION "forbid_history_change"();
