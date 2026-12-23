-- CreateEnum
CREATE TYPE "LegacySaleKind" AS ENUM ('SALE', 'ACCOUNT', 'DEPOSIT', 'ACCOUNT_PAYMENT', 'EXCHANGE_DIFFERENCE');

-- CreateEnum
CREATE TYPE "LegacyTrialStatus" AS ENUM ('PAID', 'RETURNED', 'ON_TRIAL', 'ACCOUNT', 'EXCHANGE', 'UNCLEAR');

-- CreateTable
CREATE TABLE "legacy_sales" (
    "id" SERIAL NOT NULL,
    "sheet" TEXT NOT NULL,
    "sheet_row" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "seller" TEXT NOT NULL,
    "kind" "LegacySaleKind" NOT NULL,
    "code" TEXT,
    "description" TEXT NOT NULL,
    "quantity" INTEGER,
    "amount" DECIMAL(12,2) NOT NULL,
    "collected" DECIMAL(12,2) NOT NULL,
    "note" TEXT,

    CONSTRAINT "legacy_sales_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "legacy_sale_payments" (
    "id" SERIAL NOT NULL,
    "legacy_sale_id" INTEGER NOT NULL,
    "method" "PaymentMethod",
    "amount" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "legacy_sale_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "legacy_trials" (
    "id" SERIAL NOT NULL,
    "sheet_row" INTEGER NOT NULL,
    "date" DATE,
    "seller" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" TEXT NOT NULL,
    "price" DECIMAL(12,2),
    "customer" TEXT NOT NULL,
    "observation" TEXT NOT NULL,
    "status" "LegacyTrialStatus" NOT NULL,

    CONSTRAINT "legacy_trials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "legacy_cash_movements" (
    "id" SERIAL NOT NULL,
    "sheet" TEXT NOT NULL,
    "sheet_row" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "seller" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "legacy_cash_movements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "legacy_sales_date_idx" ON "legacy_sales"("date");

-- CreateIndex
CREATE UNIQUE INDEX "legacy_sales_sheet_sheet_row_key" ON "legacy_sales"("sheet", "sheet_row");

-- CreateIndex
CREATE INDEX "legacy_sale_payments_legacy_sale_id_idx" ON "legacy_sale_payments"("legacy_sale_id");

-- CreateIndex
CREATE UNIQUE INDEX "legacy_trials_sheet_row_key" ON "legacy_trials"("sheet_row");

-- CreateIndex
CREATE INDEX "legacy_cash_movements_date_idx" ON "legacy_cash_movements"("date");

-- CreateIndex
CREATE UNIQUE INDEX "legacy_cash_movements_sheet_sheet_row_key" ON "legacy_cash_movements"("sheet", "sheet_row");

-- AddForeignKey
ALTER TABLE "legacy_sale_payments" ADD CONSTRAINT "legacy_sale_payments_legacy_sale_id_fkey" FOREIGN KEY ("legacy_sale_id") REFERENCES "legacy_sales"("id") ON DELETE CASCADE ON UPDATE CASCADE;
