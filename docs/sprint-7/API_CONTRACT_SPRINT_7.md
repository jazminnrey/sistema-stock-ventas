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
