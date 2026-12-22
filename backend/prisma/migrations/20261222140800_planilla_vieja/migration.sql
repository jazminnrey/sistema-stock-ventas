-- HU-17 (contrato S4 §3.9 y §6): archivo de la planilla vieja "ROPA STOCK". Tabla suelta, sin datos de
-- clientas (RNF-13). La carga se hace aparte, con npm run db:import-legacy.

-- CreateEnum
CREATE TYPE "LegacySeason" AS ENUM ('SHEET_2023_2026', 'SUMMER_2022_2023');

-- CreateTable
CREATE TABLE "legacy_stock" (
    "id" SERIAL NOT NULL,
    "season" "LegacySeason" NOT NULL,
    "sheet_row" INTEGER NOT NULL,
    "article" TEXT NOT NULL,
    "received" INTEGER,
    "sold" INTEGER,
    "price" DECIMAL(12,2),
    "remaining" INTEGER,

    CONSTRAINT "legacy_stock_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "legacy_stock_season_sheet_row_key" ON "legacy_stock"("season", "sheet_row");

