-- HU-25: importación de la planilla del local.
-- La planilla no tiene talle: el stock importado queda en el talle "Sin asignar".
-- Algunas prendas no tienen costo ni precios cargados: quedan vacíos hasta que la jefa los complete.

-- AlterEnum
ALTER TYPE "SizeKind" ADD VALUE 'UNASSIGNED';

-- AlterTable
ALTER TABLE "product_price_history" ALTER COLUMN "cost" DROP NOT NULL,
ALTER COLUMN "cash_price" DROP NOT NULL,
ALTER COLUMN "card_price" DROP NOT NULL;

-- AlterTable
ALTER TABLE "products" ALTER COLUMN "cost" DROP NOT NULL,
ALTER COLUMN "cash_price" DROP NOT NULL,
ALTER COLUMN "card_price" DROP NOT NULL;

-- =====================================================================
-- Reglas agregadas a mano
-- =====================================================================

-- Precio efectivo y tarjeta van juntos: o están los dos o falta los dos ("sin precio").
ALTER TABLE "products" ADD CONSTRAINT "products_cash_card_together"
  CHECK (("cash_price" IS NULL) = ("card_price" IS NULL));
