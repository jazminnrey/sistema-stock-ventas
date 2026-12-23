-- CreateTable
CREATE TABLE "cash_reserve" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "amount" DECIMAL(12,2) NOT NULL,
    "initialized_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "initialized_by_id" INTEGER NOT NULL,

    CONSTRAINT "cash_reserve_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "cash_reserve" ADD CONSTRAINT "cash_reserve_initialized_by_id_fkey" FOREIGN KEY ("initialized_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE cash_reserve ADD CHECK (id=1 AND amount>=0);
