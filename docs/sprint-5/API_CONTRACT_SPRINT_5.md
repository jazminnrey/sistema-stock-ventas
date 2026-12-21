# Contrato de API · Sprint 5 · HU-10 y HU-26

**v0.1 · Borrador documental para revisión.** Etapa 1. Los nombres, rutas, cuerpos, límites nuevos, permisos propuestos, códigos y mensajes de esta versión no están implementados ni aprobados para desarrollo. Las reglas confirmadas se distinguen de las preguntas de §8. No cambia el comportamiento desplegado ni el diseño visual.

Fuentes: [historias S5](HISTORIAS_SPRINT_5.md), [modelo propuesto](MODELO_DE_DATOS_SPRINT_5.md), [respuestas](../PREGUNTAS_CLIENTA.md), [RF-06, 14, 18, 20, 22–25, 39–43 y 47–48](../requerimientos.md). Hereda [S1 §5](../sprint-1/API_CONTRACT_SPRINT_1.md), [S2](../sprint-2/API_CONTRACT_SPRINT_2.md), [S3 §§2–3](../sprint-3/API_CONTRACT_SPRINT_3.md) y [S4 §3](../sprint-4/API_CONTRACT_SPRINT_4.md). Una vez aprobado, el cambio específico sustituye S3 decisión 11 y S4 decisión 5 para cambios. Se mantiene la anulación completa para errores.

## 1. Reglas confirmadas

- Solo la jefa anula ventas por error, sin límite de tiempo, con motivo. Solo ella corrige cambios. Una devolución real se registra como cambio con o sin reemplazo. Nunca se devuelve dinero.
- Las empleadas pueden cambiar o recibir sin reemplazo, sin permiso para ajustar stock directamente. Se admite una parte de la compra, varias por una y una por varias. Un único cambio por unidad. Se excluyen Córdoba, promociones, liquidaciones y prendas rotas, manchadas o falladas.
- Diez días hábiles del local, lunes a sábado excepto feriados con cierre. La fecha de compra cuenta como día 1 si es hábil. Se admite todo el día 10 en hora argentina. Sin feriados, una compra el lunes 01/06/2026 permite cambiar hasta el jueves 11/06/2026 inclusive. Si el miércoles 03/06 fuera feriado cerrado, hasta el viernes 12/06. Para venta en día no hábil ver §8.
- La etiqueta contiene código y precio, no fecha ni número de venta. Si la empleada recuerda una compra sin venta identificable, puede declarar importe reconocido y motivo. La jefa debe poder revisarla. No simular una venta ni asociar automáticamente por código.
- Reconocer lo realmente pagado por cada unidad devuelta. Si la diferencia incluye cualquier pago con crédito, aun mixto, aplicar precio tarjeta a todas las entregas y luego descontar el importe reconocido. En los demás medios usar S3 §3.2. No recalcular lo devuelto por la lista actual.
- Generar saldo por el excedente o el total reconocido si no hay reemplazo. Identificar por nombre y teléfono, registrar importe original, disponible, emisión, vencimiento, responsable e historial. Dura diez días hábiles. Se puede usar parcialmente otro día y combinar con efectivo, transferencia o tarjeta. Vigencia del remanente en §8.
- El servidor determina usuaria, fecha, hora, precios del catálogo, totales y stock. Sin costos ni recargos en respuestas. Prefijo /api, sesión obligatoria, fechas de instante ISO UTC, día local YYYY-MM-DD en America/Argentina/Buenos_Aires. Pesos JSON number con hasta dos decimales y cálculos Decimal(12,2).

## 2. Superficie propuesta

| Método y ruta sin prefijo | Acceso | Resultado |
|---|---|---|
| GET /sales/:id | Ambas, S3 | 200 Sale original |
| GET /exchanges/candidates?code=… | Ambas | 200 página de líneas candidatas, §3 |
| POST /exchanges/preview | Ambas | 200 ExchangeQuote, sin efectos |
| POST /exchanges | Ambas | 201 Exchange, creación atómica |
| GET /exchanges/:id | Ambas, sin datos de contacto | 200 Exchange |
| GET /exchanges?unlinked=true | OWNER | 200 página de excepciones para revisión |
| POST /sales/:id/void | OWNER | 200 Sale, S3 §3.5 con salvaguardas de §6 |
| POST /exchanges/:id/reverse | OWNER | Reservado, no habilitar hasta resolver §8 |
| GET /store-credits/:id | Ambas, consulta puntual propuesta | 200 Credit, §5 |
| GET /store-credits/:id/entries | OWNER propuesto | 200 página de CreditEntry |
| POST /sales/preview y POST /sales | Ambas | Extensión para aplicar saldo, §5 |

Ambas = OWNER y EMPLOYEE. La habilitación de OWNER para registrar cambios y los accesos nuevos a saldos requieren ratificación. Solo OWNER revisa el listado de excepciones. Propuesta de paginación para rutas nuevas: page entero desde 1, pageSize de 1 a 100, por defecto 1 y 20 respectivamente. Respuesta {items, page, pageSize, total}. Orden por fecha e id descendentes. No incluir teléfonos, nombres de titulares ni notas de venta en listados.

## 3. Tipos y búsquedas

Convención de borrador: campos obligatorios salvo ?, null solo donde se declara. Id entero positivo. SaleItemInput, SalePaymentInput, SalePayment, PriceList y Sale se toman de S3 §2. Los tipos siguientes describen JSON, sin implementar DTO.

```ts
type Actor = { id: number, name: string }
type ReturnInput = { saleItemId: number, quantity: number }
type UnlinkedReturn = { variantId: number, quantity: number, recognizedUnitPrice: number }
type Origin =
  | { saleId: number, returns: ReturnInput[] }
  | { saleId: null, returns: UnlinkedReturn[] }
type Draft = Origin & { deliveries: SaleItemInput[], reason: string }
type PreviewInput = Draft & { priceList: PriceList | null }
type ConfirmInput = Draft & {
  payments: SalePaymentInput[]
  holder?: { name: string, phone: string }
}
type Line = { variantId: number, quantity: number, unitPrice: number, lineTotal: number }
type ExchangeQuote = {
  saleId: number | null, priceList: PriceList | null
  returns: (Line & { saleItemId: number | null })[], deliveries: Line[]
  returnedTotal: number, deliveredTotal: number, amountDue: number, creditToIssue: number
}
type Exchange = ExchangeQuote & {
  id: number, reason: string, actor: Actor, createdAt: string,
  payments: SalePayment[], storeCreditId: number | null, reversedAt: string | null
}
type Candidate = {
  saleId: number, saleItemId: number, createdAt: string, variantId: number,
  quantity: number, remainingQuantity: number, unitPrice: number,
  lastExchangeOn: string | null
}
type Credit = {
  id: number, exchangeId: number, originalAmount: number, availableAmount: number,
  issuedAt: string, expiresOn: string, issuedBy: Actor,
  status: 'AVAILABLE' | 'USED' | 'EXPIRED' | 'CANCELLED'
}
type CreditEntry = {
  id: number, storeCreditId: number, kind: 'ISSUE' | 'USE' | 'RESTORE' | 'CANCEL',
  amount: number, saleId: number | null, actor: Actor, createdAt: string
}
```

Candidates recibe código exacto de producto sin espacios externos. Retorna Candidate[] paginado para ventas locales completadas con ese producto. Sin coincidencias, página vacía. Una coincidencia no prueba elegibilidad. remainingQuantity descuenta devoluciones vigentes. lastExchangeOn puede ser null si falta calendario. El detalle S3 identifica talle y color. Para excepciones, el listado devuelve Exchange[] paginado con saleId null. El motivo debe explicar la excepción, sin datos personales. No hay aprobación previa ni cambio de permisos de HU-12.

## 4. Cotizar y confirmar un cambio

1. PreviewInput y ConfirmInput admiten 1–50 devoluciones, 0–50 entregas, cantidades enteras de 1–999, sin repetir línea ni variante dentro de cada lista. reason sin espacios en extremos, de 1 a 200 caracteres. Sin entregas, priceList null en preview. Con entregas, CASH o CARD. Una cotización no reserva stock, emite saldo ni escribe datos.
2. Con saleId verificar estado COMPLETED, canal STORE, pertenencia de cada línea, plazo y cantidad restante. Recuperar variante y SaleItem.unitPrice. Prohibir precio manual. Sin saleId exigir variante existente, motivo e importe unitario reconocido positivo. El servidor no puede inferir el plazo, estado físico ni cambios anteriores en este caso. Ver §8 antes de implementar controles incompletos.
3. Validar las entregas como S3. Calcular returnedTotal y deliveredTotal sumando cantidad por precio. amountDue = máximo de cero y entregado menos devuelto. creditToIssue = máximo de cero y devuelto menos entregado. Nunca son positivos a la vez.
4. Confirmar con pagos reales. De 1 a 4 pagos sin repetir medio si hay diferencia positiva, importes positivos de suma exacta y cuotas 1, 3 o 6 solo en CREDIT. Si no corresponde cobro, payments vacío. Recalcular la lista desde los pagos. Sin entregas, lista null. Con entregas sin cobro, consultar §8 sobre la lista aplicable. No confirmar sobre una cotización que difiere de las condiciones vigentes.
5. holder obligatorio solo cuando creditToIssue es positivo. Nombre y teléfono como texto no vacío sin espacios extremos. Longitud, normalización y acreditación de identidad pendientes. No se admiten importe emitido, usuaria ni fecha enviados por el cliente.
6. Confirmar en una transacción según [modelo §4](MODELO_DE_DATOS_SPRINT_5.md). Crear ingresos y salidas por variante y su stock resultante, pagos de diferencia o emisión y primer asiento. Devolver Exchange. En una devolución sin reemplazo, deliveries y payments son listas vacías.

### Ejemplos ficticios de confirmación

La línea 41 tiene una unidad pagada a $ 20.000. La variante 75 cuesta $ 40.500 con tarjeta. La cotización CARD devuelve returnedTotal 20000, deliveredTotal 40500, amountDue 20500 y creditToIssue 0. Solo se cobran $ 20.500.

```json
{"saleId":8,"returns":[{"saleItemId":41,"quantity":1}],"deliveries":[{"variantId":75,"quantity":1}],"reason":"Cambio de talle","payments":[{"method":"CASH","amount":5000},{"method":"CREDIT","amount":15500,"installments":3}]}
```

Ejemplo independiente de devolución excepcional. Emite un saldo de $ 8.000 y deja el movimiento identificado para revisión.

```json
{"saleId":null,"returns":[{"variantId":19,"quantity":1,"recognizedUnitPrice":8000}],"deliveries":[],"reason":"Compra anterior al sistema recordada por la empleada","payments":[],"holder":{"name":"Persona ficticia","phone":"0000000000"}}
```

## 5. Consulta y uso de saldos

- GET por id devuelve Credit con saldo disponible a la fecha local. El historial devuelve CreditEntry[] paginado. ISSUE y USE son los únicos eventos definidos para el circuito normal. RESTORE y CANCEL quedan reservados. No ofrecer búsquedas masivas por nombre o teléfono. Identificación del comprobante, acceso a datos de contacto y prueba de titularidad pendientes.
- Propuesta de extensión de S3 §§3.1 y 3.2: campo opcional storeCredit con forma {id: number, amount: number} en venta y preview. Importe positivo con hasta dos decimales. Sin ese campo, mismos cuerpos, respuestas y errores de S3. El borrador muestra un saldo por compra, pendiente definir si se combinan varios.
- Con saldo, preview conserva SalePreview y suma storeCreditApplied y amountDue (números). Valida vigencia, remanente e importe menor o igual al total sin reservar fondos. La confirmación vuelve a validar bajo bloqueo. La venta mantiene total bruto de artículos. Pagos externos + consumo de saldo = total exacto. El consumo no es un SalePayment ni genera ingreso de efectivo. Respuesta Sale extendida con storeCreditApplied y storeCreditId, también en GET de la venta con saldo. No enviar identificación de la titular.
- Ejemplo independiente. Una venta de $ 10.000 aplica $ 3.000 de un saldo de $ 8.000 y cobra $ 7.000 por transferencia. Quedan $ 5.000, registrados en el historial del saldo. Si falla la venta, permanecen los $ 8.000. Sin definir lista para cobertura total, ver §8.
- Propuesta para POST /sales con consumo parcial:

```json
{"items":[{"variantId":23,"quantity":1}],"storeCredit":{"id":16,"amount":3000},"payments":[{"method":"TRANSFER","amount":7000}]}
```

## 6. Anulación, historial y reportes

- POST /sales/:id/void conserva {reason: string} de S3 §3.5, de 1 a 200 caracteres, respuesta 200 Sale. Solo OWNER. En error de carga sin operaciones relacionadas, restituir una vez las unidades, conservar venta, fecha, responsable y motivo. No emitir saldo ni registrar salida de dinero si nunca se cobró. No reabrir cierres históricos.
- Si existen cambios o consumos vinculados, la anulación simple de S3 podría duplicar unidades o importes. Se propone 409 OPERATION_REVIEW_REQUIRED hasta definir la resolución de §8. La jefa conserva la atribución de corregir. No ejecutar compensaciones parciales.
- POST /exchanges/:id/reverse es una reserva documental, no una ruta utilizable. Propuesta {reason: string} y resultado 200 Exchange con reversedAt, sin borrar la operación. Falta especificar conciliación de prendas e importes y saldos dependientes. Anular una venta y revertir un cambio son acciones diferentes.
- GET /stock-movements muestra los cuatro tipos del modelo S5, exchangeId nullable, variante, cantidad con signo, stock resultante, motivo y responsable. No aceptar estos tipos en POST manual.
- GET /sales/summary y GET /sales/monthly deben reflejar solo el cobro adicional del cambio como ingreso en el día y mes locales, desglosado por medio. No sumar el valor completo de la nueva prenda, emisiones ni usos de saldo como efectivo. Mantener histórico de venta original. Propuesta de exponer exchangeCollected y storeCreditApplied como importes separados por período. Falta cerrar cómo conviven con totales, conteos y exportación Excel de S4.

## 7. Idempotencia, errores y verificación

Propuesta: Idempotency-Key obligatorio en POST /exchanges y POST /sales con saldo, UUID generado por el cliente por intención de confirmar. Un reintento idéntico de la misma usuaria y ruta devuelve el recurso ya creado con su id y 201, aunque el saldo o stock haya cambiado. Reutilización con cuerpo diferente, 409. La clave no sustituye la exclusión mutua entre solicitudes distintas. La anulación de S3 conserva el 409 al repetir. Revalidar dentro de la transacción, con rollback íntegro.

Formato S1 {statusCode, code, message}. Sin sesión 401, sin permiso 403 FORBIDDEN, validación 400 VALIDATION_ERROR con string[]. Heredar de S3 SALE_NOT_FOUND, SALE_ALREADY_VOIDED, VARIANT_NOT_AVAILABLE, DUPLICATE_ITEM, DUPLICATE_PAYMENT_METHOD, PAYMENTS_TOTAL_MISMATCH e INSUFFICIENT_STOCK con sus mensajes y estados. Nuevos errores propuestos:

| HTTP | code | Condición | message |
|---|---|---|---|
| 404 | EXCHANGE_NOT_FOUND | Cambio inexistente | No existe ese cambio |
| 404 | STORE_CREDIT_NOT_FOUND | Saldo inexistente | No existe ese saldo a favor |
| 400 | EXCHANGE_NOT_ELIGIBLE | Canal, prenda o línea excluida | Esa prenda no admite cambio |
| 409 | EXCHANGE_WINDOW_CLOSED | Día posterior al último permitido | Venció el plazo de cambio |
| 409 | RETURN_QUANTITY_EXCEEDED | Cantidad ya devuelta o superior a la vendida | La cantidad supera las unidades disponibles para cambiar |
| 409 | STORE_CREDIT_EXPIRED | Fecha de uso posterior al vencimiento | Venció el saldo a favor |
| 409 | STORE_CREDIT_INSUFFICIENT | Remanente insuficiente | El saldo disponible no alcanza |
| 409 | IDEMPOTENCY_KEY_REUSED | Misma clave con otros datos | Esa solicitud ya se usó con otros datos |
| 409 | OPERATION_REVIEW_REQUIRED | Dependencias sin resolución segura | La operación requiere revisión de la jefa |

### Pruebas previstas, sin datos reales

| Cobertura | Resultado a verificar |
|---|---|
| CA-10.1–4, CA-26.11 y 13 | 403 para empleada, motivo obligatorio, doble anulación devuelve stock una vez, con dependencias no hay cambios parciales. |
| CA-26.1–3 y 10 | Código ambiguo, excepción con motivo, feriado cerrado, días 10 y 11, parciales contra la misma línea, segunda devolución y exclusiones. |
| CA-26.4–7 | Sin stock, fallo después del ingreso, reintento idéntico, clave reutilizada y dos solicitudes por la última unidad. Comprobar movimientos y totales. |
| CA-26.8–9 | Costo y recargo ausentes, contacto fuera del historial general, revisión de excepciones exclusiva de jefa. |
| CA-26.6 y 12 | Mixto con crédito, importes iguales, devolución sin reemplazo, consumo parcial, vencimiento, dos consumos simultáneos y fallo de venta sin perder saldo. |
| HU-12 a HU-14 | Ingreso y egreso consultables, diferencia cobrada una vez en su fecha, uso de saldo separado del dinero recibido. |

## 8. Pendientes que impiden cerrar el contrato

| ID | Decisión pendiente | Afecta |
|---|---|---|
| D1 | Quién mantiene los feriados con cierre, qué sucede si la compra fue en un día cerrado y cómo acreditar liquidación, promoción y cambio previo sin registro histórico. | Elegibilidad y fechas |
| D2 | Cómo validar el estado físico, distinguir unidades idénticas y detectar excepciones repetidas sin venta. La autorización para registrar excepciones con motivo e importe ya está confirmada. | Excepciones y auditoría |
| D3 | Lista si no hay diferencia que cobrar, si el medio cambia el signo de la diferencia o si el saldo cubre toda la compra. Confirmar medios adicionales, varios saldos y aplicación a otro cambio. El mixto con crédito está resuelto. | Cotización y cobro |
| D4 | Confirmar día inicial del saldo, vencimiento original tras uso parcial (respuesta tentativa), identificación del papel, validación de titular y permisos de consulta. Confirmar si se aplica la misma vigencia a señas canceladas en etapa 2. | Emisión y uso |
| D5 | Diferencia ya cobrada, saldo emitido ya gastado, saldo usado como pago, vencimiento al restituir, compra posterior y stock insuficiente para revertir. | Correcciones y anulaciones dependientes |
| D6 | Ajustes de períodos cerrados en reportes y Excel, separado del efectivo físico. No hay salida ficticia de dinero por corregir una carga. | HU-13, HU-14 y futura HU-23 |
| T1 | Aprobar diseño técnico, roles nuevos, migración, validaciones de contacto, límites, idempotencia y cómo detectar una cotización desactualizada incluso cuando no haya pago. | Backend y frontend |

Estas dudas no autorizan a implementar comportamientos por omisión. Preparar el plan previo de cada capa tras aprobar el contrato.
