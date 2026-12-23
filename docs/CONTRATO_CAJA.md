# Contratos de caja y chanchito · HU-23, HU-27 y HU-28

**Primera entrega aprobada el 23/12/2026.** La sección 7 queda para después. CASH_ENABLED=true habilita caja. Mantener desactivada hasta el corte acordado.

## 1. Acuerdos de negocio

Fuentes [RF-36 a 38, RF-44 a 46 y permisos](requerimientos.md), [E1 a E13](PREGUNTAS_CLIENTA.md) y [criterios del backlog](backlog.md). Jazmin confirmó el 23/12 las siguientes precisiones.

- Contar antes de abrir. Si difiere del último cierre, exigir motivo, abrir por el importe contado y avisar a Mari. Comparar con lo contado al cerrar. La primera apertura carece de comparación.
- Una vez habilitada caja, sin turno se bloquean los movimientos y cobros en efectivo. Las ventas electrónicas siguen habilitadas. Un pago mixto con una parte física requiere turno para toda la operación.
- Al anular una venta mal cargada, revertir el cobro ficticio si su turno sigue abierto. Derivar los casos de turnos cerrados a Mari para revisión. No devolver dinero ni alterar cierres previos automáticamente.
- Adelantar la operación diaria. Guardar la trazabilidad desde el inicio. Postergar el historial completo, la conciliación y la interfaz de correcciones.

| Operación | Jefa | Empleada |
|---|---|---|
| Abrir, consultar esperado del turno y contar al cierre | Sí | Sí |
| Autorizar cierre con diferencia | Sí | No |
| Gasto o retiro de cualquiera de los dos orígenes | Sí | Sí, sin autorización previa |
| Pasar de caja a chanchito | Sí | Sí |
| Pasar de chanchito a caja | Sí | No |
| Ver reserva total, historial completo y corregir | Sí | No |

**Ejemplo del local.** Si Mari se lleva dinero a casa, registra un retiro del lugar de donde lo sacó. Si lo guarda en el chanchito, registra un pase. Si paga un gasto del local, registra un gasto. Solo el pase mantiene el total físico del local.

## 2. Contrato HTTP propuesto · primera entrega

Prefijo `/api`, sesión obligatoria. El servidor determina usuaria, rol, fecha y hora. Fechas ISO UTC, día y turno del local en Argentina. Identificadores enteros positivos salvo `requestId` UUID. Importes JSON numéricos en pesos con hasta dos decimales, Decimal(12,2) en persistencia y cálculos exactos. Conteos y reserva inicial admiten cero. Importes de operaciones mayores que cero. Motivos obligatorios de 1 a 250 caracteres sin espacios exteriores cuando se indican. Rechazar atributos desconocidos.

Cada POST incluye `requestId` además de los campos indicados. Toda escritura sobre un turno abierto lleva su `sessionId` en ruta o cuerpo. GET devuelve 200. POST que crea un recurso devuelve 201, resolución o cierre 200. El reintento idéntico recupera el resultado original con igual estado HTTP, sujeto a permisos actuales. No reenviar al cliente un saldo antiguo como si fuera actual. Refrescar siempre el estado.

| Método y ruta | Acceso y entrada | Resultado |
|---|---|---|
| GET `/cash/status` | Ambas | Estado según rol, incluso sin turno |
| POST `/cash/reserve` | Jefa, `amount`, una sola vez antes de la primera apertura | 201, `{amount, initializedAt}`. Es configuración inicial, no un ingreso del turno |
| POST `/cash/sessions` | Ambas, `shift: MORNING o AFTERNOON`, `counted`, `reason?` si hay diferencia | 201, turno. Detectar diferencia antes de guardar. Reenviar con motivo si se solicitó, alertar en la misma transacción |
| POST `/cash/outflows` | Ambas, `sessionId, kind: EXPENSE o WITHDRAWAL, source: DRAWER o RESERVE, amount, reason` | 201, comprobante de salida |
| POST `/cash/transfers` | Ambas hacia reserva, solo jefa hacia caja. `sessionId, source, destination, amount, reason` | 201, comprobante único. Origen y destino distintos de la pareja DRAWER y RESERVE |
| POST `/cash/sessions/:id/close` | Ambas, `counted` | 200, cierre si coincide. Si difiere, guardar intento, alertar y devolver 202 con diferencia para justificar |
| POST `/cash/sessions/:id/justify` | Ambas, `attemptId, reason` | 200, intento pendiente de autorización |
| POST `/cash/sessions/:id/approve` | Jefa, `attemptId` ya justificado | 200, cierre autorizado y responsable |
| GET `/cash/alerts` | Jefa | Alertas pendientes, más recientes primero, incluso con caja cerrada |
| POST `/cash/alerts/:id/acknowledge` | Jefa | 200, `{id, acknowledgedAt}`. Marcar leída no autoriza un cierre ni corrige saldos |

**Respuestas propuestas.** Los campos son obligatorios salvo los indicados. Los importes de diferencia pueden ser negativos.

- Estado de empleada — `{enabled, reserveInitialized, session}`. Jefa agrega `reserveAmount` (null si falta inicializar) y `pendingAlertCount`. Sin turno, `session: null`. Si está deshabilitado, no ofrecer operaciones. El estado de activación se controla en servidor.
- Turno — `{id, shift, openedAt, openedBy, openingCount, expected, status, pendingClose}`. Responsable `{id, name}`. Estados `OPEN`, `NEEDS_REASON`, `PENDING_APPROVAL`, `CLOSED`. Intento pendiente null o `{attemptId, counted, expected, difference, countedBy, countedAt, reason}`, motivo null hasta justificar.
- Cierre — `{sessionId, status, attempt, closedBy, closedAt, approvedBy}`. En 202 los tres últimos son null. Sin diferencia, aprobación null. La jefa también debe justificar y aprobar explícitamente si ella misma cuenta y difiere.
- Comprobante — `{id, sessionId, kind, source, destination, amount, reason, createdAt, createdBy}`. Destino null en gastos y retiros. Tipo `TRANSFER` en pases. No incluir saldo de reserva ni suma de ambos fondos.
- Alertas — `{items: [{id, type, sessionId, createdAt, createdBy, reason, referenceId, amount}]}`. Datos no aplicables null. Tipos `OPENING_DIFFERENCE`, `INSUFFICIENT_FUNDS`, `CLOSING_DIFFERENCE`, `VOID_REVIEW`. Enlazar turno, intento o venta. Incluir origen y tipo de salida en intentos sin fondos. Mantener cierres pendientes visibles hasta su resolución.

### Concurrencia, reintentos y saldos

- Un solo turno activo global, incluso mientras se justifica o autoriza. El cierre compara solo la caja. Diferencia = contado − esperado. Mientras se revisa, bloquear nuevos movimientos físicos y permitir volver a contar con otro intento. Preservar el anterior como sustituido. Rechazar autorizaciones sobre un intento sustituido. Si el recuento coincide, conservar la alerta y el motivo del intento con diferencia.
- Esperado = apertura + billetes recibidos por ventas y diferencias de cambios + pases recibidos − pases enviados − retiros y gastos de caja − cobros ficticios revertidos en ese turno. La reserva se acumula entre turnos y días con sus propios pases y salidas. No duplicar la apertura ni arrastrar automáticamente el esperado.
- Bloquear el turno y el saldo necesario en orden estable, comprobar sesión y fondos al escribir. Un pase tiene un único registro con origen y destino. Si falla, ningún saldo cambia. Aprobado para E7 — extender bloqueo y aviso por fondos insuficientes a gastos y pases. Persistir la alerta aunque se responda 409, sin crear una salida ni revelar el disponible. Deduplicar también alertas por reintento.
- Clave única por usuaria y UUID, huella de método, ruta y cuerpo normalizado. Resolver reintentos antes de revalidar turno o fondos. Un cambio de datos requiere nueva clave. Una caída antes de confirmar revierte todo. Una respuesta perdida permite recuperar el resultado sin repetir la operación.

## 3. Integración con operaciones existentes

- [Sprint 3 §§3.1, 3.2 y 3.5](sprint-3/API_CONTRACT_SPRINT_3.md) y [Sprint 5 §§3.4 y 3.7](sprint-5/API_CONTRACT_SPRINT_5.md). Presupuestar no mueve dinero. En confirmación usar exclusivamente `SalePayment.method` o `ExchangePayment.method` igual a `CASH`. Nunca usar la lista de precios. QR, débito, transferencia y crédito aportan cero. Córdoba por transferencia aporta cero. Una devolución con saldo a favor tampoco mueve billetes.
- Propuesta una vez activo el módulo — extender `POST /sales` con `requestId` obligatorio para cobros físicos, reutilizar el de `POST /exchanges`. Agregar `cashSessionId` cuando haya billetes en ambos. Comparar con el turno activo. Validar antes de confirmar en la misma transacción de venta o cambio, pagos, stock y movimientos. Si falla caja, no queda una operación parcial. Conservar respuestas anteriores. Los cobros electrónicos puros no requieren turno.
- En `POST /sales/:id/void` conservar las restricciones vigentes de HU-10 y HU-26. Proponer `requestId` y confirmación explícita `fictitiousCashPayment` para cobros físicos. Si confirma y la venta pertenece al turno abierto, contramovimiento único por cobro, sin devolución ni segundo descuento manual. Si el turno cerró, carece de vínculo por ser anterior al corte o el efectivo sí se recibió, elevar alerta a Mari sin tocar efectivo. Responder 202 con {review: true} y mantener venta y stock intactos hasta su revisión. No alterar las reglas de stock de una anulación confirmada.
- Al integrar señas y pagos de cuentas, sumar solo su parte física una vez, enlazada al cobro. No anticipar endpoints de esas historias. Ningún movimiento de caja genera ventas, descuentos de stock o gastos ficticios.

## 4. Errores y textos propuestos

Formato de Sprint 1 §5, `{statusCode, code, message}`. 401 y 403 existentes. Validación 400 con `VALIDATION_ERROR` y lista de mensajes, por ejemplo «Ingresá un importe mayor que cero», «Ingresá el efectivo contado» o «Escribí el motivo». Los códigos siguientes son propuestas de 409.

| Código | Texto |
|---|---|
| CASH_NOT_ENABLED | Caja todavía no está habilitada. |
| RESERVE_NOT_INITIALIZED | Pedile a la jefa que confirme el importe inicial del chanchito. |
| RESERVE_ALREADY_INITIALIZED | El chanchito ya tiene un importe inicial. |
| CASH_SESSION_EXISTS | Ya hay un turno abierto. Actualizá la pantalla. |
| CASH_SESSION_REQUIRED | Abrí la caja antes de registrar efectivo. |
| CASH_SESSION_CHANGED | Cambió el turno. Revisá la caja antes de continuar. |
| CASH_OPENING_REASON_REQUIRED | El conteo difiere del último cierre. Explicá el motivo para abrir. |
| CASH_INSUFFICIENT_FUNDS | No se pudo completar el movimiento por falta de efectivo. Se avisó a la jefa. |
| CASH_CLOSE_PENDING | Hay un cierre en revisión. Revisá la caja. |
| CASH_ATTEMPT_CHANGED | El conteo cambió. Revisá el último intento. |
| CASH_REQUEST_CONFLICT | Este pedido ya se usó con otros datos. Revisá la operación. |

## 5. Contrato de pantallas propuesto

1. **Caja del día** en el menú de escritorio y en **Más** del celular. Consultar estado al entrar y al volver a la pantalla. Si falta la reserva, solo la jefa ve «Inicializar chanchito» y confirma una vez, incluso para cero. Sin turno, «Abrir caja», turno, efectivo contado y motivo cuando corresponda.
2. **Turno abierto** muestra turno y efectivo esperado. Solo la jefa ve total del chanchito y alertas. Acciones «Registrar retiro», «Registrar gasto», «Pasar al chanchito» y, solo para jefa, «Volver a caja». Mostrar origen, destino cuando corresponda, importe, motivo y resumen antes de confirmar. Un retiro personal no se clasifica como gasto.
3. **Cobro** mantiene el carrito si falta turno. Ofrecer «Abrir caja» sin cambiar el medio elegido. En cambio con diferencia, mismo control. Al volver, verificar turno e importes. Al anular, consultar a Mari si el cobro se había registrado por error. Nunca sugerir un reintegro automático.
4. **Cerrar caja** pide contar el cajón. Mostrar esperado, contado y diferencia devueltos por servidor. Si difiere, «Explicá la diferencia» y «Enviar a la jefa». Mari revisa el intento vigente antes de «Autorizar cierre». Al cerrar, volver al estado sin turno. Alertas visibles para la jefa también en Inicio, con actualización al recuperar foco y consulta periódica mientras esté abierta la app.
5. Desactivar confirmación en curso. Ante corte de red, conservar identificador y datos para reintentar el mismo pedido. Refrescar datos de caja, ventas y stock afectados tras éxito. Vaciar datos privados al salir o cambiar de usuaria. No calcular saldos en React. Moneda en pesos y hora argentina.

## 6. Persistencia propuesta

Una migración nueva por historia que lo necesite. Identificadores enteros, relaciones por clave foránea, fechas UTC, importes Decimal(12,2). El historial debe poder reconstruirse sin usar registros de prueba ni recalcular precios históricos.

| Historia y tabla | Datos y garantías |
|---|---|
| HU-23 · `cash_sessions` | Turno, estado, apertura contada, motivo de diferencia, responsable y hora, cierre e intento final. Índice único parcial para un turno no cerrado. |
| HU-23 · `cash_close_attempts` | Turno, esperado congelado, contado, diferencia, motivo, responsable y fecha del conteo, autorización y sustitución cuando correspondan. |
| HU-23 · `cash_movements` | Turno, tipo, origen y destino aplicables, importe positivo, motivo, fecha, usuaria, vínculo a pago de venta o cambio y referencia al original al revertir. Un cobro por pago y una reversión por original. Sin edición ni borrado. |
| HU-23 · `cash_requests` y `cash_alerts` | Clave de reintento, huella, operación y resultado. Alertas vinculadas al pedido o hecho con lectura auditada y sin duplicados. |
| HU-27 · `cash_reserve` | Un único registro de inicialización con importe, fecha y jefa. Extender movimientos para el segundo origen y las transferencias. |
| HU-28 · segunda entrega | Definir restricciones de corrección por referencia al movimiento original. Conservar el original y cada intervención de la jefa. |

Propuesta de cálculo inicial mediante apertura o inicialización más movimientos vinculados, con bloqueo de la fila de turno y de la reserva cuando intervenga. No introducir acumulados editables. Nunca generar cobros retrospectivos por ventas anteriores a la activación.

## 7. Segunda entrega · propuesta de HU-28

Solo jefa. `GET /api/cash/movements` con filtros opcionales de turno, origen, destino, tipo, desde, hasta y cursor. Devolver `{items, nextCursor}` por fecha e identificador descendentes con comprobante, operación vinculada y responsable. `GET /api/cash/sessions/:id/reconciliation` devuelve apertura, totales por concepto y reserva, esperado, contado, diferencia, intentos y autorizaciones. Incluir pases una vez en el detalle y con signos opuestos al reconstruir ambas reservas.

Proponer `POST /api/cash/movements/:id/corrections` con motivo y referencia, mediante contramovimiento auditado. Quedan por definir alcance en turnos cerrados, importes parciales y límites de corrección. No habilitar esa ruta en la primera entrega. La pantalla de historial enlazará cada operación a su origen y mostrará qué corrigió la jefa.
