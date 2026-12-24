# Contrato local de señas, clientas y abonos

Alcance aprobado el 23/12/2026, RF-15, 28 a 35 y 38. Ambas usuarias con sesión. El servidor habilita con RESERVATIONS_ENABLED=true y caja habilitada. Prefijo /api/reservations. GET 200, POST 201. Identificadores enteros positivos. Todo POST usa requestId UUID, con las garantías de caja. Dinero decimal exacto de dos lugares, JSON numérico. Fecha de servidor UTC, presentación en Argentina.

- GET /customers?q= busca por nombre o teléfono. POST /customers recibe name y phone obligatorios. Devuelven lista o ficha con id, name y phone.
- POST /preview recibe items de variantId y quantity. Responde total y detalle por variante. Usar efectivo sin promo ni precio por cantidad. POST raíz suma customerId, total confirmado y primer pago. Reserva y descuenta una sola vez en transacción. Se admiten efectivo, débito, crédito, transferencia y QR. Crédito en 1, 3 o 6 cuotas. Ningún recargo sobre la seña. Los pagos requieren amount positivo, method e installments solo en crédito y cashSessionId si hay efectivo.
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
- `POST /preview` acepta `kind`: `RESERVATION` (por defecto, precio efectivo sin promo) o `ACCOUNT`. Con `ACCOUNT` cada prenda va a **precio tarjeta normal**: sin promo ni precios por cantidad (RF-18). Una prenda "solo contado" responde 400 `CASH_ONLY_ITEM` con cualquier `kind` (S4 §8 #41); lo que ya estaba cargado se cobra, se devuelve o se cancela igual.
- `POST /` con `kind: "ACCOUNT"`: la clienta se lleva las prendas. El stock baja en la misma transacción con un movimiento `SALE` con motivo "Venta a cuenta #id" y sin venta vinculada. `payment` es **opcional** (entrega del momento) y no puede superar el total. En la seña sigue siendo obligatorio.
- Al completar el total, la cuenta se registra como venta (`priceList: CARD`) por el total, con todos los abonos como pagos y sin volver a mover stock, igual que la seña. Las ventas del día y del mes la muestran cuando se salda. El efectivo de cada abono entra al turno del día en que se cobra.
- Una cuenta no se cancela por la API.

**Abono a la deuda de la clienta (RF-31, RF-32)**
- `POST /customers/:id/payments`: `{ requestId, payment, cashSessionId? }`, con un solo medio igual que el abono de una seña. Se aplica a las cuentas pendientes **de la más vieja a la más nueva**: crea un abono por cuenta tocada y, si es en efectivo, un movimiento de caja por cada uno. Si supera la deuda: 400 `VALIDATION_ERROR` "El abono supera la deuda". Si no tiene deuda: 400 "La clienta no tiene deuda".
- Responde `{ customerId, debt, applied: [{ id, amount, status, saleId }] }`, donde `debt` es lo que queda.
- `POST /:id/payments` sigue sirviendo para abonar una cuenta o seña puntual.

**Pantallas**
- Nueva venta: si señas está habilitado, arriba de la forma de pago se elige **Venta**, **Seña** o **A cuenta**, como en la demo. En Seña y A cuenta se elige o registra la clienta y el botón dice "Apartar con seña" o "Anotar a cuenta".
- Cuentas y señas: pestañas **Por clienta**, Pendientes, Saldadas y Canceladas (pedido de la clienta, 24/12/2026; reemplaza «Clientas con deuda», que mostraba solo los fiados).
  - **Por clienta** es una carpeta por clienta con el total que le falta, sumando cuentas y señas pendientes. La arma el front con `GET /`; `GET /debtors` sigue igual, solo con las cuentas. Lo que está a prueba no suma: todavía no es deuda.
  - Adentro: el total, cada prenda con su total, lo abonado y lo que falta, lo que tiene a prueba, lo ya cerrado, y sus datos para editar. El abono a la deuda sigue siendo solo de las cuentas; cada seña se cobra en la suya.
  - El nombre se busca por palabras sueltas, sin acentos y por cómo suena: "karina alamo" o "cari alamo" encuentran a "Carina Álamo". También al elegir la clienta en Nueva venta.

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
- **Pendiente:** adaptar el script a las columnas reales de la planilla del Drive cuando Jazmin la comparta. Resuelto por `db:import-excel` (HU-31, más abajo), que lee la planilla real.

**Decisiones tomadas a pedido de Jazmin (23/12/2026)**
7. Anular un fiado es solo de la jefa, y lo abonado pasa a saldo a favor.
8. En el historial de caja, la empleada ve solo el día de hoy; la jefa ve todos los días y el chanchito.
9. La importación usa una plantilla propia mientras no tengamos la planilla del Drive.

## Chanchito, cierre de caja y seña entregada (HU-20, HU-23, HU-27)

Agregado el 23/12/2026, con lo que pidió la clienta y decisiones tomadas a pedido de Jazmin.

**El chanchito se configura una sola vez**
- `POST /cash/sessions` ya no exige el chanchito: se abre la caja aunque nunca se haya inicializado. Ya no responde 409 `RESERVE_NOT_INITIALIZED` al abrir.
- `POST /cash/reserve` sigue igual: la jefa lo usa una vez, al empezar a usar el sistema. Mientras no esté inicializado, los pases y los retiros o gastos del chanchito siguen dando 409 `RESERVE_NOT_INITIALIZED`. La pantalla no ofrece esas opciones.

**Cierre de caja**
- Se cuentan solo los billetes y monedas de la caja, sin el chanchito. Lo cobrado por transferencia, QR, débito o crédito no está en la caja y no se cuenta.
- `GET /cash` agrega `session.otherMethods: { method, total }[]`: lo cobrado con medios que no son efectivo desde que se abrió el turno, sumando ventas completadas, cambios y abonos de señas y cuentas. Es solo informativo y no entra en el esperado.

**Seña entregada**
- `Reservation` suma `deliveredAt` (fecha o `null`) y `deliveredBy` (`{ id, name }` o `null`), que también llegan en `GET /reservations`. Solo una seña puede tenerlos (CHECK en la base).
- `POST /reservations/:id/deliver` con `{ requestId }`: marca como entregada una seña pendiente (aunque no esté pagada del todo) o ya saldada. La pueden marcar la jefa y la empleada. Responde `{ id, status, deliveredAt }`.
  - Si no es una seña: 400 `VALIDATION_ERROR` "Solo se marca como entregada una seña".
  - Si ya figura entregada: 400 "La prenda ya figura como entregada".
  - Si no existe o está cancelada: 400 "La operación ya no está pendiente. Actualizá la lista."
- Entregar no mueve stock: la prenda ya se descontó al señarla. La venta se crea recién cuando se termina de pagar.
- Al terminar de pagar una seña **no** se marca entregada sola: se marca a mano con "Prenda entregada" cuando la clienta se la lleva (cambio pedido por Jazmin el 23/12/2026).
- Una seña entregada **no se puede cancelar**: 400 "La prenda ya se entregó: no se puede cancelar la seña".

**Stock de cuentas y señas (lo que dijo la clienta)**
- Fiado: la prenda se descuenta al cargarlo, porque la clienta se la lleva. Ya era así.
- Seña: la prenda queda apartada. No se puede vender a otra clienta y no figura como vendida hasta que se termina de pagar.

**Decisiones tomadas a pedido de Jazmin (23/12/2026)**
10. El chanchito no frena la apertura de caja. Se configura una sola vez, desde la pantalla de Caja (solo la jefa).
11. El cierre pide el total contado en la caja (billetes y monedas). Los otros medios se muestran aparte y no se cuentan.
12. La jefa y la empleada pueden marcar una seña como entregada. Después ya no se puede cancelar.

## A prueba, precio efectivo de empleadas y descontado del sueldo (HU-11, HU-20)

Agregado el 23/12/2026, con lo que explicó la clienta y lo que confirmó Jazmin.

**A prueba (Córdoba y empleadas)**
- Es un registro más de `reservations`, con `kind = 'TRIAL'`. Lo cargan la jefa y las empleadas desde Nueva venta: `POST /reservations` con `{ requestId, kind: 'TRIAL', customerId, items, total, channel? }`. `channel` es `STORE` (por defecto, las empleadas) o `CORDOBA`.
- No se cobra al salir: si viene `payment`, responde 400 "La prenda a prueba se cobra cuando decide quedársela".
- Para el resto de los tipos, `channel: 'CORDOBA'` responde 400 "Córdoba se carga como venta o a prueba".
- La prenda queda **apartada**: el stock baja con un movimiento `RESERVATION`, así que nadie más la puede vender. Todavía no figura como vendida.
- Precio: el efectivo o la promo del día en que salió. Se guarda también el precio tarjeta de ese día (`reservation_items.card_unit_price`; `NULL` en las "solo contado" que salieron antes de la decisión S4 §8 #41).
- `POST /reservations/preview` acepta `kind: 'TRIAL'` y un `customerId` opcional.
- Respuestas: `Entry` suma `channel` y el estado `RETURNED`. `Customer` suma `cashPrice`.

**Las tres salidas de una prenda a prueba pendiente** (jefa y empleadas):
- **Pagó:** `POST /reservations/:id/payments` con un solo pago por el total. Errores:
  - pago parcial: 400 "La prenda a prueba se paga entera, en un solo pago";
  - crédito: 400 "A prueba se cobra a precio efectivo: no se paga con crédito".

  Se registra la venta con el canal del registro (Córdoba o local) y lista `CASH`, sin volver a mover el stock. Córdoba se cobra por transferencia, como hasta ahora; la pantalla ofrece ese medio primero.
- **Se la queda a cuenta:** `POST /reservations/:id/to-account` con `{ requestId }`. Pasa a `kind = 'ACCOUNT'`:
  - va al precio tarjeta guardado o, si la ficha tiene `cashPrice`, conserva el precio efectivo;
  - no vuelve a mover el stock;
  - con una prenda "solo contado" responde 400 `CASH_ONLY_ITEM`.

  Responde `{ id, kind, status, balance }`.
- **La devolvió:** `POST /reservations/:id/return` con `{ requestId }`. El stock vuelve con `RESERVATION_RELEASE` y el registro queda `RETURNED`. Responde `{ id, status }`.

Las tres responden 400 "La operación ya no está pendiente. Actualizá la lista." si el registro no está pendiente, y 400 "Solo se devuelve una prenda a prueba" (o "Solo pasa a cuenta…") si no es a prueba. Las ventas de Córdoba ya cargadas quedan igual.

**Fichas con precio efectivo (Angy y Zoe)**
- `PATCH /reservations/customers/:id` acepta `cashPrice: boolean`. **Solo la jefa**: la empleada recibe 403 `FORBIDDEN`.
- Vale solo para el fiado: con `cashPrice`, el fiado va al precio efectivo, o a la promo si la prenda tiene. Al saldarse, la venta queda con lista `CASH`. La seña no cambia.

**Descontado del sueldo**
- Nuevo medio `PAYROLL`. Solo lo aceptan los pagos de cuentas y de prendas a prueba (`POST /reservations/:id/payments`, `POST /reservations/customers/:id/payments` y la entrega de `POST /reservations`). Una venta común lo rechaza con 400 `VALIDATION_ERROR`.
- Lo registra **solo la jefa** (403 `FORBIDDEN`). Errores:
  - en fichas sin `cashPrice`: 400 "Descontado del sueldo es solo para las fichas que pagan a precio efectivo";
  - en una seña: 400 "Descontado del sueldo sirve para una prenda a prueba o para la cuenta".
- No entra en la caja: no crea movimiento de efectivo y no figura en `session.otherMethods`.
- En los resúmenes suma en `total` y va aparte, fuera de `byMethod`:
  - `GET /sales/summary` suma `payroll: { count, amount }`;
  - `GET /sales/monthly` suma, en cada mes, `payroll: { amount }`.

**Fiado de las clientas del local:** no cambia. El stock se descuenta en el momento y no pasa por "A prueba".

**Decisiones tomadas a pedido de Jazmin (23/12/2026)**
13. A prueba se carga desde Nueva venta, como la seña y la cuenta, y se maneja en su pantalla "A prueba". Los colores eran rojo (pagó) y celeste (la devolvió); los cambia la decisión 18.
14. Una prenda a prueba se paga entera, en un solo pago y sin crédito, porque está a precio efectivo.
15. Al pasar a cuenta, el fiado usa el precio tarjeta del día en que salió la prenda, no el de hoy.
16. El fiado de una ficha con precio efectivo toma la promo si la prenda tiene, como cualquier medio a precio efectivo (RF-18).
17. Descontado del sueldo suma en el total de ventas y se muestra aparte; no aparece en `byMethod` ni en la caja.

## Lo anterior a la app: ventas, Córdoba, cuentas y caja (HU-31, RF-40)

Lo de la planilla "CB - BASE DATOS GENERAL" se consulta en el apartado que le corresponde. Solo se agrega: no cambia ventas, caja ni cuentas de la app. El único stock que se mueve es el de las prendas de Córdoba que siguen a prueba, que quedan apartadas.

| Hoja | Dónde se ve |
| --- | --- |
| DETALLE de cada mes | Ventas (por día) y Ventas por mes. Sus movimientos de efectivo, en Historial de caja |
| CORDOBA | A prueba, junto con las prendas de la app, con el color de su estado |
| CUENTAS y las hojas propias de una clienta | Cuentas y señas, en la ficha de cada clienta |
| BASE DE DATOS | Stock. Ya se cargó con la HU-16; esta carga no lo toca |
| CAJA_HOY y VENTA | Nada para cargar: son el resumen del día y el formulario vacío |

**Consultas**
- `GET /sales/legacy` (las dos), con los filtros de `GET /sales`. Página de `{ id, date, seller, kind, code, description, quantity, amount, collected, note, payments: [{ method, amount }] }`. `kind`: `SALE`, `ACCOUNT` (se llevó a cuenta, no cobra), `DEPOSIT`, `ACCOUNT_PAYMENT` o `EXCHANGE_DIFFERENCE`. `method: null` = la planilla no dice con qué se pagó. No hay hora: `date` es aaaa-mm-dd.
- `GET /sales/daily?month=aaaa-mm` (solo la jefa): `{ month, days: [{ date, total, salesCount, legacyGarments }] }`, del día más nuevo al más viejo.
- `GET /sales/summary` y cada mes de `GET /sales/monthly` suman `legacy: { garments, collected, unknownMethod }` y `oldDebts: { count, collected }`. **Los dos ya están dentro del total.** `oldDebts` son los pagos hechos en la app de deudas que vinieron de la planilla: antes entraban en caja y no sumaban en las ventas.
- `GET /legacy-trials?status&origin&q&page&pageSize` (las dos): lista vieja de Córdoba y `counts` por estado. `status`: `ON_TRIAL`, `PAID`, `RETURNED`, `ACCOUNT`, `EXCHANGE` o `UNCLEAR`. `origin`: `CORDOBA` o `STORE` (empleadas; la hoja no lo dice, se reconoce porque la clienta es una de las que anotan). No suma plata: lo que se pagó ya está en DETALLE.
- `PATCH /legacy-trials/:id` con `{ status }` (las dos): corrige una prenda cerrada y responde la prenda con `changed: { from, by, at }`. 404 si no existe; 400 si está apartada en la app o si se quiere pasar a `ON_TRIAL` una que no vino así.
- `GET /reservations` suma `fromSheet`: una prenda a prueba que venía de la planilla.
- `GET /cash/history` suma `legacy: [{ id, seller, description, amount }]`, con `amount` negativo si salió plata. No es parte de ningún turno ni cambia el efectivo. Mismos permisos: la empleada, solo hoy.

**Carga (script, desde la PC de Jazmin)**
1. Cerrar la planilla y bajarla como Excel (.xlsx), **fuera del repo**: tiene datos de clientas.
2. Hacer una copia (branch) de la base en Neon.
3. Prueba, no guarda nada: `npm run db:import-excel -- --file <planilla.xlsx> --user <usuario de la jefa>`. Muestra cantidades, deudas, avisos y clientas con nombres parecidos.
4. Si dos nombres son la misma clienta: agregar `--unir "NOMBRE EN LA PLANILLA=NOMBRE QUE QUEDA"`. Para no cargar una clienta: `--sin "NOMBRE"`, o `--sin "HOJA:FILA"` para una sola cuenta. Las dos se pueden repetir. Lo que ya cobraron sigue en las ventas viejas.
5. Guardar: el mismo comando con `--apply`. Entra todo o nada, y una segunda vez se rechaza.
6. En PowerShell, si `npm run` no toma las opciones, correr `node --experimental-strip-types prisma/import-excel.ts` con las mismas.
7. Para dar marcha atrás: `npm run db:import-excel -- --quitar` muestra qué sacaría y con `--apply` lo saca. Solo borra lo importado; una cuenta que ya tuvo un movimiento en la app se queda. No volver a la copia de Neon: se perderían las ventas nuevas.

**Decisiones tomadas a pedido de Jazmin (23/12/2026)**
18. Colores de A prueba, pastel: verde (pagó), rojo (la devolvió) y amarillo (a prueba). Están en un solo lugar, `--color-trial-*` de `globals.css`.
19. El 23/12 suma las dos partes: la mañana está en la planilla y la tarde, en la app.
20. La fecha de cada venta es la del título del día en DETALLE, porque la columna FECHA tiene errores.
21. Las hojas no se copian enteras: cada una va a su apartado. HISTORIAL, NOTIFICACIONES_STOCK y las hojas sueltas quedan afuera.
22. Las prendas de Córdoba que siguen a prueba quedan apartadas en la app al cargar la planilla: descuentan del stock y tienen las mismas tres salidas que una prenda nueva, para la jefa y las empleadas. Si paga, es una venta de ese día. La que no tiene código o unidades en la app no se fuerza: el script la lista.
23. "Exportar ventas" baja solo las ventas de la app.
24. "Volver" deja la pantalla anterior como estaba: solapa, búsqueda, mes o día (guardados en la URL) y altura.
25. Las que ya estaban cerradas se pueden corregir (jefa y empleadas). Solo cambia la lista: lo cobrado ya está en las ventas viejas. Queda quién lo cambió, cuándo y qué decía la planilla.
26. `--quitar` devuelve al stock las que nadie marcó. Lo que ya marcaron o corrigieron se queda, y una carga nueva no lo pisa.
