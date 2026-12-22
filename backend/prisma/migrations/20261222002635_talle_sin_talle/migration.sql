-- HU-16 (contrato S4 §3.7, §6): el talle "Sin talle" para el stock que viene de la planilla.
-- Va en una migración aparte de la que suma 'UNASSIGNED' a "SizeKind": PostgreSQL no deja usar
-- un valor nuevo de un enum en la misma transacción que lo agrega.
INSERT INTO "sizes" ("label", "kind", "sort_order")
VALUES ('Sin talle', 'UNASSIGNED', 1000)
ON CONFLICT ("label") DO NOTHING;
