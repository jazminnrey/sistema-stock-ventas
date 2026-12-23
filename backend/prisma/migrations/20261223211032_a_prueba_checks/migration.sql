-- A prueba (contrato S7): nuevo tipo TRIAL y estado RETURNED ("la devolvió").
ALTER TABLE reservations DROP CONSTRAINT reservations_check;
ALTER TABLE reservations ADD CONSTRAINT reservations_check CHECK (
  kind IN ('RESERVATION','ACCOUNT','UNKNOWN','TRIAL')
  AND status IN ('PENDING','PAID','CANCELLED','RETURNED')
  AND (legacy_key IS NOT NULL OR (total>0 AND paid>=0 AND paid<=total))
);
-- Solo una prenda a prueba se devuelve.
ALTER TABLE reservations ADD CONSTRAINT reservations_returned_only_trial CHECK (status <> 'RETURNED' OR kind = 'TRIAL');
-- Córdoba sale a prueba; puede terminar en cuenta si se la queda.
ALTER TABLE reservations ADD CONSTRAINT reservations_cordoba_trial_or_account CHECK (channel = 'STORE' OR kind IN ('TRIAL','ACCOUNT'));
ALTER TABLE reservation_items ADD CONSTRAINT reservation_items_card_unit_price CHECK (card_unit_price IS NULL OR card_unit_price > 0);
-- Descontado del sueldo no pasa por la caja: nunca tiene movimiento de efectivo (se valida en el servicio)
-- y no va en las ventas comunes (el DTO de venta no lo acepta).
