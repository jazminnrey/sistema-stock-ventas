# Modelo de datos (etapa 1)

Fuente de verdad: `backend/prisma/schema.prisma`. Esta página explica el porqué.

## Tablas

| Tabla | Qué guarda | Requerimientos |
|---|---|---|
| `users` | Usuarias con rol `OWNER` (jefa) o `EMPLOYEE` (empleada). Baja lógica con `active`. | RF-01 a RF-06 |
| `sessions` | Tokens de renovación (hasheados) de cada sesión abierta. Se revocan al cambiar la contraseña o dar de baja. | RF-02, RF-05 |
| `store_settings` | Una sola fila: recargo de tarjeta por defecto (35%) y mínimo para avisar poco stock. | RF-12, RF-17 |
| `categories` | Categorías de prendas. | RF-07, RF-11 |
| `sizes` | Catálogo de talles con su orden: letras, números 34 a 60, talle único. | RF-10 |
| `products` | Prenda: código (puede ser el de barras), nombre, categoría, costo, precio efectivo, tarjeta, promo y el % de recargo de su carga. | RF-07 a RF-09, RF-17, RF-19 |
| `product_variants` | Prenda + talle + color, con su stock. Clave única (prenda, talle, color). | RF-10, RF-11 |
| `product_price_history` | Cada cambio de precios, con quién y cuándo. | RNF-09 |
| `stock_movements` | Cada cambio de stock con tipo, cantidad (+/-), stock resultante, motivo y usuaria. | RF-13, RF-14 |
| `sales` | Venta: canal (local o Córdoba), lista de precios usada, total, vendedora, anulación. | RF-21, RF-25 a RF-27 |
| `sale_items` | Línea: variante, cantidad y precio cobrado en ese momento. | RF-20, RF-21 |
| `sale_payments` | Pagos de la venta; varios = pago mixto. Crédito en 1, 3 o 6 cuotas. | RF-23, RF-24 |

## Reglas que cuida la base (no solo el código)

- El stock de una variante nunca queda negativo (`CHECK stock >= 0`), RNF-08.
- Una venta anulada siempre tiene fecha, quién la anuló y motivo.
- Cantidades y montos positivos; crédito solo con 1, 3 o 6 cuotas (migración `cuotas_hasta_seis`, HU-08), el resto sin cuotas.
- `stock_movements` y `product_price_history` no se pueden editar ni borrar (trigger), RNF-09.
- El stock de una variante solo se cambia en la misma transacción que registra su movimiento.
- La plata es `Decimal(12,2)`, nunca `Float`.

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

## Aprobado el 21/12 (HU-29)

Sale de las respuestas de la clienta del 21/12 (Plan v0.6). Aprobado por jazmin el 21/12/2026.
Todavía no está en `schema.prisma`: entra con la migración de HU-29.

- **Proveedor:** tabla nueva `suppliers` (`id`, `name` único sin distinguir mayúsculas, `active`) y
  `products.supplier_id` opcional con índice. `NULL` = la prenda no tiene proveedor (las de antes de la app).
  Tabla aparte, y no un texto en la prenda, para que el filtro no se parta por cómo se escribió el nombre
  ("Mayorista X" y "mayorista x "). La pantalla ofrece los que ya existen y deja crear uno nuevo.
- **Solo contado:** `products.cash_only boolean default false`. Con `true`, `card_price` y
  `card_surcharge_pct` quedan en `NULL` (las dos columnas pasan a opcionales) y un CHECK lo asegura:
  `cash_only = (card_price IS NULL) AND cash_only = (card_surcharge_pct IS NULL)`. Así una prenda común nunca
  queda sin precio tarjeta por error.
- **Historial de precios:** en `product_price_history`, `card_price` y `card_surcharge_pct` también pasan a
  opcionales (`NULL` = la prenda era solo contado) y se suma `quantity_prices jsonb not null default '[]'`, con
  los precios por cantidad que quedaron vigentes. No hace falta una columna `cash_only`: se deduce del `NULL`.
- **Venta:** si alguna línea es `cash_only`, todos los pagos de la venta tienen que ser `CASH` o `QR`, solos o
  combinados (si no, 400 `CASH_ONLY_ITEM`). Lo confirmó la clienta el 21/12: quedan afuera débito, crédito y
  transferencia. Es una regla del servicio, no de
  la base. Si la clienta lleva además otras prendas y las paga con otro medio, se cargan dos ventas.
- **Precios por cantidad:** tabla nueva `product_quantity_prices` (`product_id`, `quantity`, `total_price`),
  única por prenda y cantidad, con CHECK `quantity >= 2` y `total_price > 0`. La jefa carga las que quiera
  ("llevando 2, $7.000 en total"; "llevando 3, $…"). Se guarda el total y no el precio por unidad para que
  cierre siempre exacto. El precio promo sigue igual y vale desde una unidad.
- **Cobro por cantidad:** solo con lista `CASH`. Se suman los talles y colores de la misma prenda. Si la
  cantidad vendida está cargada, se cobra ese total; si no, la combinación más barata de las cargadas más
  unidades sueltas a precio promo o efectivo. El total se reparte entre las líneas en `line_total`, y la
  última absorbe el redondeo; `unit_price` queda como `line_total` ÷ cantidad, con 2 decimales. Por eso el total
  de la venta se calcula sumando `line_total`.
- **API:** endpoints, campos y errores en el contrato del Sprint 4, §3.10.
- **Costo:** sigue siendo uno por prenda; cuando cambia en otra carga, la jefa lo edita y el cambio queda en
  `product_price_history`.

## Sprint 5 · Ampliación propuesta de la etapa 1

Ver [modelo de anulaciones, cambios y saldos a favor](sprint-5/MODELO_DE_DATOS_SPRINT_5.md) y [contrato v0.1](sprint-5/API_CONTRACT_SPRINT_5.md). Distinguen el modelo vigente del diseño pendiente de aprobación. No hay migración aplicada.

## Etapa 2 (sprints 7 a 10)

Clientas, ventas a cuenta, pagos de deuda, señas y caja se agregan con su propia migración:
`customers`, `customer_payments`, `reservations` y `cash_sessions`. Para eso `sales` va a sumar
`customer_id` y `stock_movements` los tipos `RESERVATION` y `RESERVATION_RELEASE`.
