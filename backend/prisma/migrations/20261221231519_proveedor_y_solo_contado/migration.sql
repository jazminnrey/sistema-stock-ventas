-- HU-29 (contrato S4 §3.10 y §6): proveedor de cada prenda y prendas "solo contado".
-- Las prendas que ya existen quedan con cash_only = false, sin proveedor y con sus precios.

-- AlterTable
ALTER TABLE "product_price_history" ALTER COLUMN "card_price" DROP NOT NULL,
ALTER COLUMN "card_surcharge_pct" DROP NOT NULL;

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "cash_only" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "supplier_id" INTEGER,
ALTER COLUMN "card_price" DROP NOT NULL,
ALTER COLUMN "card_surcharge_pct" DROP NOT NULL;

-- CreateTable
CREATE TABLE "suppliers" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "suppliers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "products_supplier_id_idx" ON "products"("supplier_id");

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A mano (Prisma no los sabe hacer):

-- Nombre único sin importar mayúsculas (§8 #25): "Mayorista X" y "mayorista x" son el mismo.
CREATE UNIQUE INDEX "suppliers_name_lower_key" ON "suppliers" (lower("name"));

-- Una prenda "solo contado" no tiene precio tarjeta, y una común siempre lo tiene (§8 #27).
ALTER TABLE "products" ADD CONSTRAINT "products_cash_only_no_card_price"
  CHECK ("cash_only" = ("card_price" IS NULL));

-- El precio tarjeta y su % van juntos: los dos o ninguno.
ALTER TABLE "products" ADD CONSTRAINT "products_card_price_with_pct"
  CHECK (("card_price" IS NULL) = ("card_surcharge_pct" IS NULL));
ALTER TABLE "product_price_history" ADD CONSTRAINT "product_price_history_card_price_with_pct"
  CHECK (("card_price" IS NULL) = ("card_surcharge_pct" IS NULL));
