-- HU-03 (contrato S2 §6 y §8 #7): el costo es opcional. NULL = la prenda no tiene costo.
-- El CHECK "products_prices_non_negative" (cost >= 0) sigue valiendo: NULL lo pasa.

-- AlterTable
ALTER TABLE "product_price_history" ALTER COLUMN "cost" DROP NOT NULL;

-- AlterTable
ALTER TABLE "products" ALTER COLUMN "cost" DROP NOT NULL;
