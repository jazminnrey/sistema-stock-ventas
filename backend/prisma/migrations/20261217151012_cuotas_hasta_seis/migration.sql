-- HU-08 (contrato S3 §6, §9 P1): el crédito se cobra en 1, 3 o 6 cuotas, todas al precio tarjeta.
-- Los demás medios siguen sin cuotas.
ALTER TABLE "sale_payments" DROP CONSTRAINT "sale_payments_installments";
ALTER TABLE "sale_payments" ADD CONSTRAINT "sale_payments_installments"
  CHECK (("method" = 'CREDIT' AND "installments" IN (1, 3, 6)) OR ("method" <> 'CREDIT' AND "installments" IS NULL));
