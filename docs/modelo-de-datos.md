# Modelo de datos (etapa 1)

Fuente de verdad: `backend/prisma/schema.prisma`. Esta página explica el porqué.

## Tablas

| Tabla | Qué guarda | Requerimientos |
|---|---|---|
| `users` | Usuarias con rol `OWNER` (jefa) o `EMPLOYEE` (empleada). Baja lógica con `active`. | RF-01 a RF-06 |
| `sessions` | Tokens de renovación (hasheados) de cada sesión abierta. Se revocan al cambiar la contraseña o dar de baja. | RF-02, RF-05 |
| `store_settings` | Una sola fila: recargo de tarjeta por defecto (35%) y mínimo para avisar poco stock. | RF-12, RF-17 |
| `categories` | Categorías de prendas. | RF-07, RF-11 |
| `sizes` | Catálogo de talles con su orden: letras, números 34 a 60, talle único y "Sin talle" (solo para la importación de la planilla, HU-16). | RF-10, RF-15 |
| `suppliers` | Proveedores de las prendas: solo el nombre (único sin importar mayúsculas). | RF-07, RF-11 |
| `products` | Prenda: código (puede ser el de barras), nombre, categoría, proveedor (opcional), costo, precio efectivo, tarjeta, promo, el % de recargo de su carga y si es "solo contado". | RF-07 a RF-09, RF-17 a RF-19 |
| `product_variants` | Prenda + talle + color, con su stock. Clave única (prenda, talle, color). | RF-10, RF-11 |
| `product_price_history` | Cada cambio de precios, con quién y cuándo. | RNF-09 |
| `stock_movements` | Cada cambio de stock con tipo, cantidad (+/-), stock resultante, motivo y usuaria. | RF-13, RF-14 |
| `sales` | Venta: canal (local o Córdoba), lista de precios usada, total, vendedora, anulación. | RF-21, RF-25 a RF-27 |
| `sale_items` | Línea: variante, cantidad, precio cobrado en ese momento y cómo se cobró (`price_kind`). | RF-20, RF-21 |
| `sale_payments` | Pagos de la venta; varios = pago mixto. Crédito en 1, 3 o 6 cuotas. | RF-23, RF-24 |
| `legacy_stock` | Archivo de la planilla vieja "ROPA STOCK", solo para consultar. No se relaciona con ninguna otra. | RF-16 |

## Reglas que cuida la base (no solo el código)

- El stock de una variante nunca queda negativo (`CHECK stock >= 0`), RNF-08.
- Una venta anulada siempre tiene fecha, quién la anuló y motivo.
- Cantidades y montos positivos; crédito solo con 1, 3 o 6 cuotas (migración `cuotas_hasta_seis`, HU-08), el resto sin cuotas.
- `stock_movements` y `product_price_history` no se pueden editar ni borrar (trigger), RNF-09.
- El stock de una variante solo se cambia en la misma transacción que registra su movimiento.
- La plata es `Decimal(12,2)`, nunca `Float`.
- Una prenda "solo contado" no tiene precio tarjeta y una común siempre lo tiene
  (`CHECK cash_only = (card_price IS NULL)`); el precio tarjeta y su % van juntos, también en el historial.
- El nombre del proveedor no se repite sin importar mayúsculas (índice único en `lower(name)`).

## Decisiones

- **Color vacío en vez de NULL**: las prendas sin color usan `""`, porque en PostgreSQL dos NULL
  no chocan en una clave única y se podrían duplicar variantes.
- **El precio se guarda en la venta**: si la jefa cambia un precio, las ventas viejas no cambian (RF-20).
- **Recargo por prenda**: `card_surcharge_pct` queda en cada prenda porque la jefa cambia el % según
  la carga (35% por defecto, 28% la última). El precio tarjeta se calcula al cargar y ella lo puede
  ajustar.
- **Sin borrar**: prendas, variantes y usuarias se dan de baja con `active = false`.
- **Costo opcional** (HU-03, migración `cost_opcional`, contrato S2 §8 #7): `products.cost` y
  `product_price_history.cost` aceptan `NULL`, que significa que la prenda no tiene costo. El CHECK de
  montos no negativos sigue valiendo para los que sí tienen.
- **Mayúsculas**: el código de la prenda se guarda en mayúsculas, así que su índice único ya no distingue
  mayúsculas. El nombre de categoría y el color de la variante se guardan como los escribió la jefa y
  se comparan sin mayúsculas en el código (con un lock, para que dos altas simultáneas no se dupliquen),
  porque sus índices únicos sí las distinguen.

## Definido con la clienta (Sprint 3)

- **Pago mixto con crédito**: si uno de los pagos es con crédito, toda la venta va a precio tarjeta
  (`price_list = CARD`); el precio de cada línea queda en `sale_items.unit_price` (contrato S3 §8 #7).
- **Cuotas**: crédito en 1, 3 o 6 cuotas, todas al precio tarjeta, sin recargo extra. Las 6 cuotas
  llegaron con la migración `cuotas_hasta_seis` (HU-08), que reemplaza el CHECK de `sale_payments`.
- **Vales y gift cards**: no se usan. El valor `VOUCHER` de `payment_method` queda en la base sin usar.

## Proveedor y "solo contado" (HU-29, migración `proveedor_y_solo_contado`)

Sale de las respuestas de la clienta del 21/12 (Plan v0.6). Aprobado por jazmin el 21/12; API en el contrato
S4 §3.10.

- **Proveedor:** tabla `suppliers` (`id`, `name`, `active`, `created_at`) y `products.supplier_id`
  opcional con índice (FK `RESTRICT`: nada se borra). `NULL` = la prenda no tiene proveedor (las de antes
  de la app). Tabla aparte, y no un texto en la prenda, para que el filtro no se parta por cómo se escribió
  el nombre ("Mayorista X" y "mayorista x "): el nombre se guarda sin espacios de más y su índice único es
  sobre `lower(name)`. Del proveedor solo se guarda el nombre (pedidos, pagos y cuentas están fuera de
  alcance). `active` queda siempre en `true`: editar y dar de baja no están en HU-29 (S4 §8 #26).
- **Solo contado:** `products.cash_only boolean default false`. Con `true`, `card_price` y
  `card_surcharge_pct` quedan en `NULL` (las dos columnas pasaron a opcionales, también en
  `product_price_history`). CHECK: `cash_only = (card_price IS NULL)`, así una prenda común nunca queda
  sin precio tarjeta por error, y `(card_price IS NULL) = (card_surcharge_pct IS NULL)` en las dos tablas.
- **Venta:** si alguna línea es `cash_only`, la venta no acepta `CREDIT` (400 `CASH_ONLY_ITEM`;
  S4 §3.11.1). Es una regla del servicio, no de la base.
- **Precios por cantidad (migración `precios_por_cantidad`; S4 §3.11.2):** tabla `product_quantity_prices`
  (`product_id`, `quantity`, `total_price`), única por prenda y cantidad, con CHECK `quantity >= 2` y
  `total_price > 0`. Se guarda el total y no el precio por unidad para que cierre exacto. `product_price_history`
  suma `quantity_prices jsonb not null default '[]'`, con la forma de la API
  (`[{ "quantity": 2, "totalPrice": 7000 }]`). El total de la venta es la suma de `line_total`:
  `unit_price` puede estar redondeado a 2 decimales.
- **Costo:** sigue siendo uno por prenda; cuando cambia en otra carga, la jefa lo edita y el cambio queda en
  `product_price_history`.

## Talle "Sin talle" (HU-16, migraciones `size_kind_unassigned` y `talle_sin_talle`)

API en el contrato S4 §3.7. El stock de la planilla no tiene talle: cada prenda importada queda con una
variante "Sin talle", sin color.

- **Enum:** `SizeKind` suma `UNASSIGNED`. El talle "Sin talle" (`sort_order` 1000, al final) lo crea la
  segunda migración y también el seed. Son dos migraciones porque PostgreSQL no deja usar un valor nuevo de
  un enum en la misma transacción que lo agrega.
- **Regla del servicio, no de la base:** el alta de prendas y la de talles no lo aceptan
  (400 `UNASSIGNED_SIZE_NOT_ALLOWED`). La importación (`prisma/import-planilla.ts`) escribe directo en la
  base. Una variante "Sin talle" se vende, se ajusta, se anula y se da de baja como cualquier otra.

## Planilla vieja (HU-17, migración `planilla_vieja`)

API y carga en el contrato S4 §3.9.

- **Tabla suelta:** `legacy_stock` no tiene FK a prendas ni variantes, así lo viejo no se mezcla con el stock nuevo.
- **Datos como están:** `received`, `sold`, `price` y `remaining` son opcionales (celda vacía = `NULL`) y no
  tienen CHECK, porque la planilla tiene cantidades que no cierran y algunas negativas.
- **`season` + `sheet_row` únicos:** la fila de la planilla da el orden y evita cargar dos veces lo mismo. El
  artículo no es único: hay códigos repetidos.
- **Sin datos de clientas** (RNF-13): la planilla los tiene, pero la carga no los lee.

## Cambios, devoluciones y saldos (HU-26, migraciones `tipos_de_cambio` y `cambios_y_saldos`)

API en el [contrato S5](sprint-5/API_CONTRACT_SPRINT_5.md). Son dos migraciones porque PostgreSQL no deja usar un
valor nuevo de un enum en la misma transacción que lo agrega.

- **Cómo se cobró cada línea:** `sale_items.price_kind` (`REGULAR`, `PROMO`, `QUANTITY`, `CASH_ONLY`). Solo `REGULAR` tiene
  cambio. En las ventas anteriores es `NULL`: no se sabe y no se completa.
- **`exchanges`:** un cambio o una devolución, con su `exchange_returns` (lo que vuelve, a lo que se pagó),
  `exchange_deliveries` (lo que se lleva) y `exchange_payments` (la diferencia). `sale_id` es `NULL` si no se identificó la
  venta. La venta original no se modifica.
- **Reintentos:** `request_id` es único y `request_hash` distingue un reintento de otro pedido con el mismo id.
- **`store_credits`:** el saldo a favor, uno por cambio como mucho. Su `id` es el número del papel y `expires_on` queda
  fijo al emitirlo. El teléfono de la clienta lo ve solo la jefa.
- **`store_credit_uses`** (migración `usos_del_saldo`)**:** en qué venta se usó un saldo y cuánto se gastó, uno por venta como mucho. Lo
  disponible es el importe original menos los usos de ventas sin anular: al anular la venta, el saldo vuelve solo.
- **`closed_days`:** feriados con el local cerrado, para contar los 10 días hábiles. Se pueden borrar: no son historial.
- **Movimientos:** `EXCHANGE_RETURN` (+) y `EXCHANGE_DELIVERY` (−), siempre con `exchange_id`; los demás tipos nunca lo llevan
  (CHECK `stock_movements_exchange`).
- **Inalterables (RNF-09):** los cambios, sus líneas, sus pagos y los saldos no se editan ni se borran (trigger).
- **Regla del servicio, no de la base:** no cambiar más unidades de las vendidas. Se controla con la venta bloqueada.

## Anterior a la app (HU-31, migraciones `planilla_anterior` y `a_prueba_de_la_planilla`)

API y carga en el [contrato S7](sprint-7/API_CONTRACT_SPRINT_7.md).

- **Tablas sueltas:** `legacy_sales` con sus `legacy_sale_payments`, `legacy_trials` (hoja CORDOBA) y
  `legacy_cash_movements`. No tienen FK a prendas, ventas ni turnos.
- **`sheet` + `sheet_row` únicos:** la fila de la planilla evita cargar dos veces lo mismo.
- **`legacy_trials.reservation_id`:** la prenda que seguía a prueba quedó apartada con ese registro, que es el que se ve y se
  marca. `sheet_status`, `changed_at` y `changed_by_id` guardan una corrección hecha desde la app.
- **Medio de pago `NULL`:** la planilla no lo dice. No se completa.
- **Las cuentas y señas** entran en `reservations`, con `legacy_key` y `legacy_data`, para poder seguir cobrándolas.

## Etapa 2 (sprints 7 a 10)

Clientas, ventas a cuenta, pagos de deuda, señas y caja se agregan con su propia migración:
`customers`, `customer_payments`, `reservations` y `cash_sessions`. Para eso `sales` va a sumar
`customer_id` y `stock_movements` los tipos `RESERVATION` y `RESERVATION_RELEASE`.
