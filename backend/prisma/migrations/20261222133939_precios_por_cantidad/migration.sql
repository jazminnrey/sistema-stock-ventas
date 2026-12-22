-- HU-29, segunda parte (contrato S4 §3.11.2 y §6): precios por cantidad de cada prenda.
-- Las prendas que ya existen quedan sin precios por cantidad y el historial viejo, con la lista vacía.

-- AlterTable
ALTER TABLE "product_price_history" ADD COLUMN     "quantity_prices" JSONB NOT NULL DEFAULT '[]';

-- CreateTable
CREATE TABLE "product_quantity_prices" (
    "product_id" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "total_price" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "product_quantity_prices_pkey" PRIMARY KEY ("product_id","quantity")
);

-- AddForeignKey
ALTER TABLE "product_quantity_prices" ADD CONSTRAINT "product_quantity_prices_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A mano (Prisma no los sabe hacer):

-- Un precio por cantidad es por llevar 2 o más, y nunca es gratis.
ALTER TABLE "product_quantity_prices" ADD CONSTRAINT "product_quantity_prices_quantity_min"
  CHECK ("quantity" >= 2);
ALTER TABLE "product_quantity_prices" ADD CONSTRAINT "product_quantity_prices_total_positive"
  CHECK ("total_price" > 0);
