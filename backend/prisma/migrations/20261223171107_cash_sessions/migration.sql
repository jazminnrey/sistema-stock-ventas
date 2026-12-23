-- CreateTable
CREATE TABLE "cash_sessions" (
    "id" SERIAL NOT NULL,
    "shift" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "opening_count" DECIMAL(12,2) NOT NULL,
    "reason" TEXT,
    "opened_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "opened_by_id" INTEGER NOT NULL,
    "closed_at" TIMESTAMP(3),
    "closed_by_id" INTEGER,

    CONSTRAINT "cash_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cash_close_attempts" (
    "id" SERIAL NOT NULL,
    "session_id" INTEGER NOT NULL,
    "counted" DECIMAL(12,2) NOT NULL,
    "expected" DECIMAL(12,2) NOT NULL,
    "difference" DECIMAL(12,2) NOT NULL,
    "reason" TEXT,
    "counted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "counted_by_id" INTEGER NOT NULL,
    "approved_at" TIMESTAMP(3),
    "approved_by_id" INTEGER,
    "replaced_at" TIMESTAMP(3),

    CONSTRAINT "cash_close_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cash_movements" (
    "id" SERIAL NOT NULL,
    "session_id" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "source" TEXT,
    "destination" TEXT,
    "amount" DECIMAL(12,2) NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" INTEGER NOT NULL,
    "sale_payment_id" INTEGER,
    "exchange_payment_id" INTEGER,
    "original_id" INTEGER,

    CONSTRAINT "cash_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cash_requests" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "request_id" UUID NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "result" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cash_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cash_alerts" (
    "id" SERIAL NOT NULL,
    "type" TEXT NOT NULL,
    "session_id" INTEGER,
    "reference_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" INTEGER NOT NULL,
    "reason" TEXT,
    "amount" DECIMAL(12,2),
    "acknowledged_at" TIMESTAMP(3),
    "acknowledged_by_id" INTEGER,

    CONSTRAINT "cash_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cash_close_attempts_session_id_idx" ON "cash_close_attempts"("session_id");

-- CreateIndex
CREATE UNIQUE INDEX "cash_movements_sale_payment_id_key" ON "cash_movements"("sale_payment_id");

-- CreateIndex
CREATE UNIQUE INDEX "cash_movements_exchange_payment_id_key" ON "cash_movements"("exchange_payment_id");

-- CreateIndex
CREATE UNIQUE INDEX "cash_movements_original_id_key" ON "cash_movements"("original_id");

-- CreateIndex
CREATE INDEX "cash_movements_session_id_idx" ON "cash_movements"("session_id");

-- CreateIndex
CREATE UNIQUE INDEX "cash_requests_user_id_request_id_key" ON "cash_requests"("user_id", "request_id");

-- AddForeignKey
ALTER TABLE "cash_sessions" ADD CONSTRAINT "cash_sessions_opened_by_id_fkey" FOREIGN KEY ("opened_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_sessions" ADD CONSTRAINT "cash_sessions_closed_by_id_fkey" FOREIGN KEY ("closed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_close_attempts" ADD CONSTRAINT "cash_close_attempts_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "cash_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_close_attempts" ADD CONSTRAINT "cash_close_attempts_counted_by_id_fkey" FOREIGN KEY ("counted_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_close_attempts" ADD CONSTRAINT "cash_close_attempts_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_movements" ADD CONSTRAINT "cash_movements_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "cash_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_movements" ADD CONSTRAINT "cash_movements_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_movements" ADD CONSTRAINT "cash_movements_sale_payment_id_fkey" FOREIGN KEY ("sale_payment_id") REFERENCES "sale_payments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_movements" ADD CONSTRAINT "cash_movements_exchange_payment_id_fkey" FOREIGN KEY ("exchange_payment_id") REFERENCES "exchange_payments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_movements" ADD CONSTRAINT "cash_movements_original_id_fkey" FOREIGN KEY ("original_id") REFERENCES "cash_movements"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_requests" ADD CONSTRAINT "cash_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_alerts" ADD CONSTRAINT "cash_alerts_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "cash_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_alerts" ADD CONSTRAINT "cash_alerts_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX cash_single_shift ON cash_sessions ((true)) WHERE closed_at IS NULL;
ALTER TABLE cash_sessions ADD CHECK (opening_count >= 0 AND shift IN ('MORNING','AFTERNOON') AND status IN ('OPEN','NEEDS_REASON','PENDING_APPROVAL','CLOSED') AND (status='CLOSED')=(closed_at IS NOT NULL));
ALTER TABLE cash_close_attempts ADD CHECK (counted>=0 AND expected>=0 AND difference=counted-expected);
CREATE UNIQUE INDEX cash_current_attempt ON cash_close_attempts(session_id) WHERE replaced_at IS NULL;
ALTER TABLE cash_movements ADD CHECK (amount>0 AND
 (CASE kind
 WHEN 'SALE' THEN sale_payment_id IS NOT NULL AND destination='DRAWER' AND source IS NULL
 WHEN 'EXCHANGE' THEN exchange_payment_id IS NOT NULL AND destination='DRAWER' AND source IS NULL
 WHEN 'VOID' THEN original_id IS NOT NULL AND source='DRAWER' AND destination IS NULL
 WHEN 'TRANSFER' THEN source<>destination AND reason IS NOT NULL
 WHEN 'EXPENSE' THEN source IS NOT NULL AND destination IS NULL AND reason IS NOT NULL
 WHEN 'WITHDRAWAL' THEN source IS NOT NULL AND destination IS NULL AND reason IS NOT NULL
 ELSE false END) IS TRUE
 AND num_nonnulls(sale_payment_id,exchange_payment_id,original_id)=CASE WHEN kind IN ('SALE','EXCHANGE','VOID') THEN 1 ELSE 0 END
 AND source IN ('DRAWER','RESERVE') AND destination IN ('DRAWER','RESERVE'));
CREATE FUNCTION protect_cash_movement() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Los movimientos de efectivo son inmutables'; END $$;
CREATE TRIGGER immutable_cash BEFORE UPDATE OR DELETE ON cash_movements FOR EACH ROW EXECUTE FUNCTION protect_cash_movement();
