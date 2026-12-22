-- HU-16 (contrato S4 §3.7, §6): kind del talle "Sin talle". El INSERT va en la migración siguiente.
-- AlterEnum
ALTER TYPE "SizeKind" ADD VALUE 'UNASSIGNED';
