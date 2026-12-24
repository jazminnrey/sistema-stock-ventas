-- HU-12: la jefa se lleva una prenda sin pagarla. Baja el stock y no es una venta ni pasa por la caja.
ALTER TYPE "StockMovementType" ADD VALUE 'OWNER_WITHDRAWAL';
