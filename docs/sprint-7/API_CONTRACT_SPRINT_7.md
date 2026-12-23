# Contrato local de señas, clientas y abonos

Alcance aprobado el 23/12/2026, RF-15, 28 a 35 y 38. Ambas usuarias con sesión. El servidor habilita con RESERVATIONS_ENABLED=true y caja habilitada. Prefijo /api/reservations. GET 200, POST 201. Identificadores enteros positivos. Todo POST usa requestId UUID, con las garantías de caja. Dinero decimal exacto de dos lugares, JSON numérico. Fecha de servidor UTC, presentación en Argentina.

- GET /customers?q= busca por nombre o teléfono. POST /customers recibe name y phone obligatorios. Devuelven lista o ficha con id, name y phone.
- POST /preview recibe items de variantId y quantity. Responde total y detalle por variante. Usar efectivo sin promo ni precio por cantidad. POST raíz suma customerId, total confirmado y primer pago. Reserva y descuenta una sola vez en transacción. Se admiten efectivo, débito, crédito incluso en solo contado, transferencia y QR. Crédito en 1, 3 o 6 cuotas. Ningún recargo sobre la seña. Los pagos requieren amount positivo, method e installments solo en crédito y cashSessionId si hay efectivo.
- GET raíz devuelve fichas con id, cliente, tipo RESERVATION o ACCOUNT, descripción, fecha, estado, total, abonado, saldo, abonos con fecha y medio, referencia histórica, venta y saldo a favor cuando correspondan.
- POST /:id/payments recibe un pago como el inicial. No exceder el saldo. Solo el efectivo crea movimiento del turno. Al completar una seña nueva registrar la venta por el total con los pagos documentados. No volver a mover stock ni caja. El resumen de ventas muestra la venta al completarse, el efectivo del turno solo sus propios cobros.
- POST /:id/cancel con reason para seña pendiente. Reintegrar variantes reservadas, emitir StoreCredit por lo pagado, diez días hábiles del local desde cancelación según Sprint 5 §4.1. No entregar ni devolver dinero. Una seña ya saldada no se cancela por esta ruta.
- Errores de validación 400 VALIDATION_ERROR. Stock insuficiente 409 INSUFFICIENT_STOCK. Turnos y reintentos según contrato de caja. Revalidar estado y total antes de escribir.
- Persistir customers, reservations, reservation_items y reservation_payments. Asociar movimientos y créditos por referencia única. Históricos de CUENTAS conservan fecha local, importes, detalle, pagos originales y vendedoras sin fabricar teléfonos, fechas ni vínculos. Clave de fila original única, sin reconstruir ventas ni movimientos anteriores. Una seña sin variante histórica se salda por registro sin inventar una línea de venta. Al cancelar sin vínculo se indica revisar stock manualmente. Los datos privados se importan en base aislada, nunca como pruebas.
- Pantalla Cuentas y señas en el menú. Buscar, Nueva seña, Registrar abono y Cancelar seña. Mostrar pendientes, saldadas y canceladas. Pedir confirmación del precio y abono. Solo la jefa ve los números de teléfono en el saldo a favor.

## Cuentas y clientas (HU-19, HU-20, HU-21)

Agregado el 23/12/2026. Decisiones al final. Mismo prefijo, mismas banderas y mismo formato de error. Todo lo usan la jefa y la empleada.

**Clientas**
- `POST /customers`: `name` obligatorio (1 a 100), `phone` opcional (hasta 40; vacío se guarda como `null`). La seña ya no exige teléfono.
- `GET /customers/:id`: ficha `{ id, name, phone, debt, records }`. `debt` es la suma de los saldos de sus cuentas pendientes; `records` son sus señas y cuentas con la misma forma que `GET /`. 404 `NOT_FOUND` "No encontramos esa clienta".
- `PATCH /customers/:id`: `{ name?, phone? }` (`phone: ""` o `null` lo borra). Responde la clienta. Sin `requestId`: repetirlo da lo mismo.
- `GET /debtors`: clientas con deuda, de mayor a menor: `[{ customer, debt, count, oldest }]`. `count` es la cantidad de cuentas pendientes y `oldest` la fecha de la más vieja. Incluye las cuentas importadas.

**Venta a cuenta (fiado, RF-30)**
- `POST /preview` acepta `kind`: `RESERVATION` (por defecto, precio efectivo sin promo) o `ACCOUNT`. Con `ACCOUNT` cada prenda va a **precio tarjeta normal**: sin promo ni precios por cantidad (RF-18). Una prenda "solo contado" responde 400 `CASH_ONLY_ITEM`.
- `POST /` con `kind: "ACCOUNT"`: la clienta se lleva las prendas. El stock baja en la misma transacción con un movimiento `SALE` con motivo "Venta a cuenta #id" y sin venta vinculada. `payment` es **opcional** (entrega del momento) y no puede superar el total. En la seña sigue siendo obligatorio.
- Al completar el total, la cuenta se registra como venta (`priceList: CARD`) por el total, con todos los abonos como pagos y sin volver a mover stock, igual que la seña. Las ventas del día y del mes la muestran cuando se salda. El efectivo de cada abono entra al turno del día en que se cobra.
- Una cuenta no se cancela por la API.

**Abono a la deuda de la clienta (RF-31, RF-32)**
- `POST /customers/:id/payments`: `{ requestId, payment, cashSessionId? }`, con un solo medio igual que el abono de una seña. Se aplica a las cuentas pendientes **de la más vieja a la más nueva**: crea un abono por cuenta tocada y, si es en efectivo, un movimiento de caja por cada uno. Si supera la deuda: 400 `VALIDATION_ERROR` "El abono supera la deuda". Si no tiene deuda: 400 "La clienta no tiene deuda".
- Responde `{ customerId, debt, applied: [{ id, amount, status, saleId }] }`, donde `debt` es lo que queda.
- `POST /:id/payments` sigue sirviendo para abonar una cuenta o seña puntual.

**Pantallas**
- Nueva venta: si señas está habilitado, arriba de la forma de pago se elige **Venta**, **Seña** o **A cuenta**, como en la demo. En Seña y A cuenta se elige o registra la clienta y el botón dice "Apartar con seña" o "Anotar a cuenta".
- Cuentas y señas: pestañas **Clientas con deuda**, Pendientes, Saldadas y Canceladas. Desde una deudora se abre su ficha: editar nombre y teléfono, registrar un abono a la deuda y ver sus registros.

**Fuera de esta parte:** anular un fiado, usar el saldo a favor, importar las deudas del Drive (HU-24) y el historial de caja (HU-28).

**Decisiones tomadas a pedido de Jazmin (23/12/2026)**
1. El fiado cuenta como venta recién al saldarse, como dice la demo ("aparecen cuando se cobran").
2. La deuda es un saldo por clienta y el abono va primero a la cuenta más vieja.
3. Se puede dejar una entrega al anotar a cuenta.
4. La seña y la cuenta se cargan desde Nueva venta.
5. El teléfono de la clienta es opcional.
6. Saldo a favor e importación del Drive, para después.

## Anular un fiado, historial de caja e importar cuentas (HU-20, HU-28, HU-24)

Agregado el 23/12/2026, con decisiones tomadas a pedido de Jazmin.

**Anular una venta a cuenta**
- `POST /reservations/:id/cancel` con `{ requestId, reason }` también anula una cuenta pendiente. **Solo la jefa** (403 `FORBIDDEN` "No tenés permiso para hacer esto"), igual que anular una venta (RF-25).
- Vuelve el stock con un movimiento `SALE_VOID` y motivo "Anulación de venta a cuenta #id · motivo". Lo ya abonado queda como **saldo a favor**, igual que la seña cancelada (10 días hábiles). No devuelve efectivo.
- Una cuenta saldada ya es una venta: se anula desde la venta. Una cuenta importada no tiene prendas, así que no mueve stock.

**Historial de caja (HU-28, primera parte)**
- `GET /cash/history?date=aaaa-mm-dd`. Sin `date` es hoy en Argentina. Fecha inválida: 400 `VALIDATION_ERROR` "Revisá la fecha".
- La empleada ve solo hoy (otro día: 403 "Solo la jefa puede ver los días anteriores") y solo lo que pasa por la caja. La jefa ve cualquier día y también los movimientos del chanchito.
- Responde `{ date, sessions: [...] }` con los turnos abiertos ese día: `{ id, shift, status (OPEN | NEEDS_REASON | PENDING_APPROVAL | CLOSED), openedAt, openedBy, openingCount, openingReason, closedAt, closedBy, expected, movements, attempts }`.
- Cada movimiento: `{ id, createdAt, kind, source, destination, amount, drawerAfter, reason, createdBy, saleId, exchangeId, reservationId }`. `drawerAfter` es el efectivo en caja después del movimiento, calculado por el backend.
- Cada intento de cierre: `{ attemptId, counted, expected, difference, reason, countedBy, countedAt, approvedBy, approvedAt, replaced }`.
- La conciliación y las correcciones de la jefa siguen para la segunda parte.

**Importar cuentas y señas del Drive (HU-24, RF-15)**
- Es un script, como la importación de prendas: `npm run db:import-cuentas -- --file <CSV> --user <jefa> [--apply]`. Sin `--apply` solo muestra qué haría.
- El CSV sigue la plantilla `backend/prisma/plantilla-cuentas.csv`, separada por `;` o `,`, con las columnas `CLIENTA;TELEFONO;TIPO;FECHA;DETALLE;TOTAL;ABONADO;FILA_DRIVE`. TIPO es CUENTA o SEÑA y FECHA va en dd/mm/aaaa.
- Solo entran las vigentes: lo ya pagado se saltea. No mueve stock ni caja y no crea ventas. Una clienta con el mismo nombre y teléfono se reutiliza.
- Volver a correrlo no duplica nada: la clave es `FILA_DRIVE` o, si falta, clienta + fecha + total.
- **Pendiente:** adaptar el script a las columnas reales de la planilla del Drive cuando Jazmin la comparta. Hasta entonces, los datos se copian a la plantilla.

**Decisiones tomadas a pedido de Jazmin (23/12/2026)**
7. Anular un fiado es solo de la jefa, y lo abonado pasa a saldo a favor.
8. En el historial de caja, la empleada ve solo el día de hoy; la jefa ve todos los días y el chanchito.
9. La importación usa una plantilla propia mientras no tengamos la planilla del Drive.
