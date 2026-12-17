# Historias del Sprint 3

**Objetivo del sprint:** que jefa y empleadas carguen ventas que descuentan el stock solas, con todos los medios
de pago, pago mixto y ventas de Córdoba, y que la jefa pueda anular una venta.

**Fuentes:** Seguimiento de proyecto (Sprint 3) y Plan v0.5 (RF-18, RF-20 a RF-26, tabla 4.9, RNF-01, RNF-02,
RNF-03, RNF-07 a RNF-09). Copias en [`../backlog.md`](../backlog.md) y [`../requerimientos.md`](../requerimientos.md).
Contrato de API: [`API_CONTRACT_SPRINT_3.md`](API_CONTRACT_SPRINT_3.md). Prototipo de la pantalla:
[`../prototipo/demo.html`](../prototipo/demo.html) (pestaña "Nueva venta", `id="v-venta"`).

> Los criterios de aceptación (CA) salen del texto de los RF. Lo que el plan no define está decidido en la
> sección 2 (y en el contrato, §8), **aprobado por jazmin** el 16/12/2026. Las respuestas de la clienta están en
> la sección 3.

**Jira:** CB Sprint 3 (18/12 al 25/12/2026). HU-07 = CB-9, HU-08 = CB-10, HU-09 = CB-11,
HU-10 = CB-12, HU-11 = CB-13.

---

## 0. Asignaciones

| Historia | Capa | Responsable | Rama | Carpeta | Estado |
|---|---|---|---|---|---|
| HU-07 | backend | jazmin | `feature/HU-07-registrar-venta` | `backend/src/sales/` | Hecho |
| HU-07 | frontend | jazmin | `feature/HU-07-registrar-venta` | `frontend/src/features/sales/` | Hecho |
| HU-08 | backend | jazmin | `feature/HU-08-medios-de-pago` | `backend/src/sales/` | Hecho |
| HU-08 | frontend | jazmin | `feature/HU-08-medios-de-pago` | `frontend/src/features/sales/` | Hecho |
| HU-09 | backend y frontend | jazmin | `feature/HU-09-pago-mixto` | `backend/src/sales/`, `frontend/src/features/sales/` | Por hacer |
| HU-10 | backend | jazmin | `feature/HU-10-anular-venta` | `backend/src/sales/` | Por hacer |
| HU-10 | frontend | jazmin | `feature/HU-10-anular-venta` | `frontend/src/features/sales/` | Por hacer |
| HU-11 | backend y frontend | jazmin | `feature/HU-11-ventas-cordoba` | `backend/src/sales/`, `frontend/src/features/sales/` | Por hacer |

Orden sugerido: HU-07 → HU-08 → HU-09 → HU-11 → HU-10 (cada una usa lo de la anterior; HU-10 necesita
ventas cargadas para anular).

**Cómo se reparte `POST /sales` entre historias.** Es un solo endpoint, que se arma de a partes:

- HU-07: carrito, control de stock, transacción con movimientos `SALE`, y **un solo pago** a precio efectivo.
- HU-08: lista de precios según el medio (efectivo o tarjeta, promo), cuotas y `POST /sales/preview`.
- HU-09: varios pagos que suman el total, también crédito con otro medio (toda la venta a precio tarjeta).
- HU-11: `channel = CORDOBA` y `notes`.

---

## HU-07 · Registrar una venta que descuenta el stock

> Como empleada, quiero cargar una venta eligiendo prendas y talles, y que el stock se descuente solo, sin poder
> vender lo que no hay.

**RF:** RF-20, RF-21, RF-22. **RNF:** RNF-01, RNF-02, RNF-08, RNF-09. **Estimación:** 10 h.
**Depende de:** HU-02 (sesión y roles), HU-03 (prendas y variantes), HU-05 (búsqueda de prendas).

### Tareas

| Tarea | Estimación | Estado |
|---|---|---|
| Backend: módulo `sales` y `POST /sales` con líneas, bloqueo de variantes y control de stock | 3 h | Hecho |
| Backend: transacción con venta, líneas, pago y movimientos `SALE` | 1,5 h | Hecho |
| Backend: `GET /sales` del día y `GET /sales/:id` | 1 h | Hecho |
| Frontend: pantalla "Nueva venta": buscar prenda, elegir talle y cantidad, carrito y confirmar | 3 h | Hecho |
| Pruebas e2e: stock que no alcanza, venta que no se guarda a medias, dos ventas a la vez | 1,5 h | Hecho |

### Criterios de aceptación

- **CA-07.1** (RF-21) Cualquier usuaria (jefa o empleada) carga una venta eligiendo prendas, talles (y color) y
  cantidades. La fecha, la hora y la usuaria las pone el sistema.
- **CA-07.2** (RF-21) Al guardar la venta, el stock de cada variante baja en la cantidad vendida.
- **CA-07.3** (RF-22) No se puede vender más de lo que hay: si una variante no alcanza, el servidor responde
  409 `INSUFFICIENT_STOCK` y no se guarda nada. La pantalla no deja agregar más de lo que queda.
- **CA-07.4** (RNF-08) La venta se guarda entera o no se guarda: líneas, pagos, stock y movimientos en una
  transacción.
- **CA-07.5** (RNF-09, RF-14) Cada línea deja un movimiento `SALE` con cantidad negativa, stock resultante,
  usuaria, fecha y la venta.
- **CA-07.6** (RF-20) La línea guarda el precio cobrado; si después cambia el precio de la prenda, la venta no
  cambia.
- **CA-07.7** (RF-09) No se pueden vender prendas ni talles dados de baja: 400 `VARIANT_NOT_AVAILABLE`.
- **CA-07.8** (RNF-01) Desde la pantalla principal, una venta se carga en 3 pasos como máximo: elegir prendas,
  elegir el pago, confirmar.
- **CA-07.9** (RNF-02, RNF-03) Guardar la venta responde en 3 segundos o menos y la pantalla se usa bien en el
  celular.
- **CA-07.10** (RF-19) Ninguna respuesta de ventas lleva costo ni % de recargo.

---

## HU-08 · Medio de pago y precio según el medio

> Como empleada, quiero elegir el medio de pago (efectivo, débito, crédito, transferencia o QR) y que el
> precio se ajuste solo: efectivo, débito, transferencia y QR a precio efectivo; crédito a precio tarjeta.

**RF:** RF-18, RF-23. **Estimación:** 4 h. **Depende de:** HU-07, HU-04 (precios).

### Tareas

| Tarea | Estimación | Estado |
|---|---|---|
| Backend: lista de precios según el medio, promo y cuotas (migración: 6 cuotas) | 1,5 h | Hecho |
| Backend: `POST /sales/preview` | 0,5 h | Hecho |
| Frontend: botones de medio de pago, cuotas en crédito y total que cambia según el medio | 1,5 h | Hecho |
| Pruebas: precio por cada medio, con y sin promo | 0,5 h | Hecho |

### Criterios de aceptación

- **CA-08.1** (RF-23) Se puede cobrar con efectivo, débito, crédito, transferencia o QR. No hay vales ni gift
  cards (decisión #2).
- **CA-08.2** (RF-18) Efectivo, débito, transferencia y QR cobran el precio efectivo de cada prenda.
- **CA-08.3** (RF-18) Crédito cobra el precio tarjeta de cada prenda.
- **CA-08.4** (RF-18) El crédito se carga en 1, 3 o 6 cuotas, todas al mismo precio tarjeta: el efectivo más el
  recargo que cargó la jefa en la prenda. Sin recargo extra por cuotas (P1).
- **CA-08.5** (RF-07) Si la prenda tiene promo, se cobra la promo con los medios a precio efectivo; no hay
  descuentos en el momento. Con crédito se cobra el precio tarjeta normal (P3, decisión #3).
- **CA-08.6** (RF-18) El precio lo calcula el backend; la pantalla lo muestra antes de confirmar con el preview.
  *(Decisiones #1 y #6.)*

---

## HU-09 · Pago mixto

> Como empleada, quiero dividir el pago de una venta en dos o más medios, para cobrar mitad y mitad.

**RF:** RF-24. **Estimación:** 2 h. **Depende de:** HU-08.

### Tareas

| Tarea | Estimación | Estado |
|---|---|---|
| Backend: varios pagos que suman exactamente el total | 0,5 h | Por hacer |
| Frontend: agregar otro medio con su monto y ver lo que falta cobrar | 1 h | Por hacer |
| Pruebas: pagos que no suman, medio repetido, crédito combinado | 0,5 h | Por hacer |

### Criterios de aceptación

- **CA-09.1** (RF-24) Una venta se paga con dos o más medios, cada uno con su monto.
- **CA-09.2** (RF-24) La suma de los pagos tiene que dar exactamente el total; si no, 400
  `PAYMENTS_TOTAL_MISMATCH` y no se guarda.
- **CA-09.3** (RF-24) Se pueden combinar medios a precio efectivo (por ejemplo, efectivo + transferencia).
- **CA-09.4** (RF-18, RF-24) Se puede combinar crédito con otro medio: si hay un pago con crédito, **toda la
  venta va a precio tarjeta** y los pagos suman ese total (P2, decisión #7). Ejemplo: prenda de $ 10.000
  efectivo / $ 13.500 tarjeta, $ 5.000 en efectivo + $ 8.500 con crédito. La demo calcula otro precio para
  "mitad y mitad" con crédito: **no se toma**.

---

## HU-10 · Anular una venta

> Como jefa, quiero anular una venta y que las prendas vuelvan al stock, para corregir errores y hacer cambios.

**RF:** RF-25. **RNF:** RNF-07, RNF-09. **Estimación:** 4 h. **Depende de:** HU-07.

### Tareas

| Tarea | Estimación | Estado |
|---|---|---|
| Backend: `POST /sales/:id/void` con motivo y movimientos `SALE_VOID`, en una transacción | 1,5 h | Por hacer |
| Frontend: ventas del día, detalle de la venta y botón "Anular" con motivo (solo jefa) | 1,5 h | Por hacer |
| Pruebas e2e: anular devuelve stock, no se anula dos veces, la empleada recibe 403 | 1 h | Por hacer |

### Criterios de aceptación

- **CA-10.1** (RF-25) Solo la jefa anula una venta, y tiene que escribir el motivo. Una empleada recibe 403
  (RNF-07) y no ve el botón.
- **CA-10.2** (RF-25) Al anular, cada prenda vuelve al stock con un movimiento `SALE_VOID` (cantidad positiva,
  usuaria, fecha, motivo y la venta).
- **CA-10.3** (RNF-09) La venta anulada no se borra: queda con `VOIDED`, fecha, quién la anuló y el motivo.
- **CA-10.4** Una venta ya anulada no se anula otra vez: 409 `SALE_ALREADY_VOIDED`.
- **CA-10.5** (RF-25) Para un cambio, se anula la venta y se carga otra. *(Decisión #11: no hay anulación
  parcial.)*

---

## HU-11 · Ventas de Córdoba

> Como empleada, quiero cargar las ventas de Córdoba cuando la jefa me avisa que están pagadas, y que descuenten
> del mismo stock.

**RF:** RF-26. **Estimación:** 2 h. **Depende de:** HU-07, HU-08.

### Tareas

| Tarea | Estimación | Estado |
|---|---|---|
| Backend: `channel = CORDOBA` y `notes` en `POST /sales`, motivo "Venta de Córdoba #id" | 0,5 h | Por hacer |
| Frontend: "¿Dónde se vendió? En el local / Córdoba" con nota, como en la demo | 1 h | Por hacer |
| Pruebas: la venta de Córdoba descuenta del mismo stock y queda marcada | 0,5 h | Por hacer |

### Criterios de aceptación

- **CA-11.1** (RF-26) Cualquier usuaria carga una venta de Córdoba.
- **CA-11.2** (RF-26) Descuenta del mismo stock que las ventas del local.
- **CA-11.3** (RF-26) Queda marcada como venta de Córdoba (`channel = CORDOBA`) para verla aparte, con una nota
  opcional (clienta, envío).
- **CA-11.4** (RF-26) Se cobra igual que una venta del local (HU-08 y HU-09).

---

## 1. Fuera del Sprint 3

- **Historial de ventas con filtros, resumen del día y exportar:** HU-13 (Sprint 4). En este sprint solo está el
  listado mínimo del día para encontrar una venta (decisión #9).
- **Ver el historial de movimientos de stock en pantalla, ingresos y ajustes:** HU-12 (Sprint 4).
- **Ventas por mes:** HU-14 (Sprint 4).
- **Venta a cuenta (fiado) y seña:** HU-20 y HU-22 (etapa 2). En la pantalla de venta no van los botones "A
  cuenta" ni "Seña" de la demo.
- **Caja del turno:** HU-23 (etapa 2).
- **Vales y gift cards:** no se tienen en cuenta, ni como medio de pago ni por devoluciones (P4, decisión #2).
- **Tickets, posnet, Mercado Pago, facturación ARCA:** fuera de alcance (plan 4.10).
- **Lector de código de barras:** fuera de alcance; la búsqueda por código ya sirve para sumarlo después.

---

## 2. Decisiones del sprint (aprobadas)

**Ninguna está aprobada.** Las propone este documento porque el plan no las define; jazmin las aprueba o
cambia. El detalle y el porqué están en el contrato, §8.

| # | Tema | Decisión | Historia |
|---|---|---|---|
| 1 | Lista de precios | La decide el backend según los medios de pago; la pantalla no manda precios | HU-08 |
| 2 | Vale / gift card | No hay vales ni gift cards en la app | HU-08 |
| 3 | Promo | Con medios a precio efectivo se cobra la promo; con crédito, el precio tarjeta normal | HU-08 |
| 4 | `priceList` | `CASH` o `CARD` por venta; `PROMO` no se usa | HU-08 |
| 5 | Línea | Guarda precio unitario y total de la línea, sin redondeos | HU-07 |
| 6 | Preview | `POST /sales/preview` calcula el total sin guardar | HU-08 |
| 7 | Crédito con otro medio | Se permite; toda la venta va a precio tarjeta | HU-09 |
| 8 | Pagos | De 1 a 4, sin repetir medio; crédito con 1, 3 o 6 cuotas al mismo precio | HU-08, HU-09 |
| 9 | Listado de ventas | `GET /sales` del día y `GET /sales/:id`, para jefa y empleadas; la empleada ve las ventas de todas | HU-07, HU-10 |
| 10 | Anular con variante dada de baja | El stock vuelve igual | HU-10 |
| 11 | Anulación parcial | No hay: se anula entera; un cambio es anular y cargar otra | HU-10 |
| 12 | Concurrencia | Variantes bloqueadas en orden de `id` dentro de la transacción | HU-07 |
| 13 | Córdoba | Mismo endpoint con `channel = CORDOBA` y nota opcional | HU-11 |
| 14 | Valor de cada cuota | Lo calcula el backend (monto ÷ cuotas, redondeado a pesos), solo para mostrar | HU-08 |

---

## 3. Respuestas

### 3.1 De la clienta (16/12/2026)

| # | Pregunta | Respuesta | Historia |
|---|---|---|---|
| P1 | ¿Las cuotas llevan otro recargo? | Crédito en 1, 3 o 6 cuotas, todas al precio tarjeta (efectivo + el recargo que cargó la jefa en la prenda) | HU-08 |
| P2 | Pago mixto con crédito: ¿qué precio se cobra? | Toda la venta a precio tarjeta | HU-09 |
| P3 | Prenda con promo pagada con crédito: ¿qué precio? | Precio tarjeta normal | HU-08 |
| P4 | Vales y gift cards | No se tienen en cuenta | HU-08, HU-10 |
| P5 | ¿Aviso al vender cuando una prenda queda con poco stock o agotada? | No: alcanza con verlo en Stock | HU-07 |

### 3.2 De jazmin (16/12/2026)

| # | Pregunta | Respuesta |
|---|---|---|
| J1 | ¿Aprobás las decisiones #1 a #13? | Sí, todas, sin vales (#2 cambia) |
| J2 | ¿Se programa con reglas provisorias o se espera a la clienta? | Se esperó: ya contestó (3.1) |
| J3 | ¿La empleada ve las ventas del día de todas o solo las suyas? | De todas |
| J4 | El sprint cae en Navidad, ¿se corre? | No: queda del 18/12 al 25/12 |

---

## 4. Requisitos por operación (para programar de a uno)

Igual que en el Sprint 2: cada historia está partida en operaciones chicas, con el RF del plan y un sufijo
cuando un RF tiene más de una. Se pide de a una:

```text
/historia HU-07 backend RF-21
```

**Orden sugerido:** el de la tabla, de arriba hacia abajo.

### 4.1 Resumen

| ID | Operación | Historia | Endpoint | Quién | Contrato | CA | Decisiones |
|---|---|---|---|---|---|---|---|
| RF-21 | Registrar venta (un pago, precio efectivo) | HU-07 | `POST /sales` | Todas | §3.2 | CA-07.1, 07.2, 07.4 a 07.10 | #5, #12 |
| RF-22 | Impedir venta sin stock | HU-07 | `POST /sales` | Todas | §3.2 regla 3 | CA-07.3 | #12 |
| RF-21.1 | Ventas del día y detalle | HU-07 | `GET /sales`, `GET /sales/:id` | Todas | §3.3, §3.4 | CA-07.10 | #9 |
| RF-18 | Precio según el medio de pago | HU-08 | `POST /sales` | Todas | §3.2 tabla | CA-08.2, 08.3, 08.5 | #1, #3, #4, P1, P3 |
| RF-18.1 | Calcular el total antes de cobrar | HU-07 (lista `CASH`), HU-08 | `POST /sales/preview` | Todas | §3.1 | CA-08.6 | #6 |
| RF-23 | Medios de pago y cuotas | HU-08 | `POST /sales` | Todas | §3.2 | CA-08.1, 08.4 | #2, #8, P1 |
| RF-24 | Pago mixto | HU-09 | `POST /sales` | Todas | §3.2 regla 4 | CA-09.1 a 09.4 | #7, #8, P2 |
| RF-26 | Venta de Córdoba | HU-11 | `POST /sales` con `channel` | Todas | §3.2 | CA-11.1 a 11.4 | #13 |
| RF-25 | Anular venta | HU-10 | `POST /sales/:id/void` | Jefa | §3.5 | CA-10.1 a 10.5 | #10, #11 |

### 4.2 Detalle

Para cada operación: qué hace, reglas que más se olvidan y la pantalla (frontend).

**RF-21 · Registrar venta.** Líneas de 1 a 50, sin repetir variante (400 `DUPLICATE_ITEM`); cada variante activa
de una prenda activa (400 `VARIANT_NOT_AVAILABLE`). Todo en **una transacción**: venta, líneas con
`unitPrice` y `lineTotal`, pago, `stock - cantidad` y un `StockMovement` `SALE` por línea con `saleId`. En
HU-07 alcanza con un pago a precio efectivo; HU-08 suma el resto. *Pantalla:* "Nueva venta" de la demo:
prenda (buscador por nombre o código), talle, cantidad, "Agregar", carrito con "Quitar", total y "Confirmar
venta". Al guardar, el aviso de la demo: "Venta registrada: $ … Se descontó 1 prenda del stock."

**RF-22 · Impedir venta sin stock.** Bloquear las variantes en orden de `id` antes de leer el stock; si alguna no
alcanza, 409 `INSUFFICIENT_STOCK` y nada se guarda. El CHECK `stock >= 0` de la base es la última defensa,
no el control. *Pantalla:* el selector de talle muestra cuántas quedan y deshabilita los agotados; "Quedan N
en talle X" como en la demo. Si el servidor igual responde `INSUFFICIENT_STOCK` (otra vendió antes), se
muestra el mensaje y se refresca el stock.

**RF-21.1 · Ventas del día y detalle.** `GET /sales?date=` (por defecto hoy, hora de Argentina), la más nueva
primero, con las anuladas. `GET /sales/:id` con líneas y pagos. *Pantalla:* lista "Ventas de hoy" (hora,
vendedora, detalle, pago, total) como la tabla de "Caja del día" de la demo, y el detalle al tocar una.

**RF-18 · Precio según el medio.** Efectivo, débito, transferencia y QR → `CASH`: promo si tiene, si no
efectivo. Si hay crédito (solo o con otros medios) → `CARD`: precio tarjeta, aunque tenga promo. Lo calcula el backend (#1). *Pantalla:* al elegir el medio, el
carrito muestra el precio que corresponde.

**RF-18.1 · Calcular el total antes de cobrar.** `POST /sales/preview` con las líneas y la lista; no guarda.
*Pantalla:* el total del resumen sale de acá cada vez que cambia el carrito o el medio.

**RF-23 · Medios de pago.** Botones: Efectivo, Débito, Crédito, Transferencia y QR. Crédito pide 1, 3 o 6
cuotas, todas al mismo precio; para 6 cuotas hace falta una migración nueva que cambie el CHECK de
`sale_payments` (contrato §6). *Pantalla:* los botones de la demo **sin** "Vale", "A cuenta" ni "Seña".

**RF-24 · Pago mixto.** Hasta 4 pagos sin repetir medio; la suma da exacto el total (400
`PAYMENTS_TOTAL_MISMATCH`). Si uno de los pagos es con crédito, toda la venta va a precio tarjeta y los pagos suman ese total
(#7). *Pantalla:* en vez
de "Mitad y mitad" con precio calculado de la demo, "Agregar otro medio" con su monto y "Falta cobrar $ …".

**RF-26 · Venta de Córdoba.** `channel = CORDOBA` y `notes` hasta 200. Mismo stock, mismos precios y pagos.
Motivo del movimiento: "Venta de Córdoba #id". *Pantalla:* "¿Dónde se vendió? En el local / Córdoba" con la
nota y el texto de la demo ("Las ventas de Córdoba salen del mismo stock…").

**RF-25 · Anular venta.** Solo jefa (`@Roles(UserRole.OWNER)`), motivo de 1 a 200. En una transacción:
`VOIDED` con fecha, quién y motivo, y un `SALE_VOID` por línea que devuelve la cantidad, aunque la variante
esté dada de baja (#10). Ya anulada: 409 `SALE_ALREADY_VOIDED`. *Pantalla:* en el detalle de la venta, botón
"Anular venta" (solo jefa) que pide el motivo y confirma.
