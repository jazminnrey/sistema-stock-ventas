-- HU-26 (contrato S5 §6): tipos de movimiento de un cambio. Van solos porque PostgreSQL no deja usar un
-- valor nuevo de un enum en la misma transacción que lo agrega (la migración siguiente los usa en un CHECK).
ALTER TYPE "StockMovementType" ADD VALUE 'EXCHANGE_RETURN';
ALTER TYPE "StockMovementType" ADD VALUE 'EXCHANGE_DELIVERY';
