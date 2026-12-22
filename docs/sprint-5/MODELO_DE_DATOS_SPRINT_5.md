# Modelo de datos · Sprint 5

**Reemplazado (22/12/2026) por la §6 del [contrato v1](API_CONTRACT_SPRINT_5.md), que es más simple.** Queda como antecedente; no se programa desde acá.

**Borrador para revisión técnica.** Complementa el [modelo vigente](../modelo-de-datos.md) y el [contrato S5](API_CONTRACT_SPRINT_5.md). Ninguna de estas tablas nuevas existe aún. Las entidades, columnas, restricciones y estrategias de bloqueo son propuestas. Las decisiones abiertas de §8 del contrato no se convierten en valores predeterminados.

## 1. Relaciones y alcance

- Una Sale conserva sus SaleItem y SalePayment originales. Una venta admite varios cambios parciales. Cada Exchange identificado pertenece a una venta y puede devolver varias líneas. Una excepción carece de venta y líneas de origen, pero conserva variante, importe reconocido, motivo y responsable.
- Cada Exchange tiene una o más ExchangeReturn, cero o más ExchangeDelivery y cero o más ExchangePayment. La devolución sin reemplazo tiene cero entregas. Las entregas no se convierten en nuevas líneas revendibles de la venta original.
- Una operación con excedente genera un StoreCredit. Un saldo admite varios StoreCreditEntry. Un uso pertenece a una nueva venta. Las señas de etapa 2 necesitarán otro origen documentado, sin referencias ficticias en S5.
- Una corrección añade un ExchangeReversal y movimientos compensatorios. Su registro nunca borra los originales. Ver §5 antes de habilitarla.

## 2. Diccionario propuesto

Nombres Prisma en inglés, tablas y columnas PostgreSQL en snake_case. Salvo indicación, id entero autoincremental en cada tabla, referencias enteras obligatorias sin borrado en cascada. Sufijo ? indica nullable. Cantidades Int positivas. Importes Decimal(12,2) en pesos. Instantes DateTime UTC del servidor, fechas de negocio Date sin hora del local. Texto String. Sin datos de clientas en ejemplos, logs, semillas ni exportaciones generales.

| Modelo / tabla | Campos adicionales | Integridad y consultas |
|---|---|---|
| Exchange / exchanges | saleId? → Sale, userId → User, createdAt, reason, returnedTotal, deliveredTotal, priceList? (PriceList), requestId → OperationRequest | Una solicitud única. Sin venta implica excepción. Sin entregas, lista nula. Índices (saleId, createdAt), (userId, createdAt) y excepciones por fecha. |
| ExchangeReturn / exchange_returns | exchangeId → Exchange, saleItemId? → SaleItem, variantId → ProductVariant, quantity, unitPrice | Único (exchangeId, variantId). Con venta, exigir línea de esa venta y variante, precio histórico de SaleItem. En excepción, precio unitario reconocido declarado. |
| ExchangeDelivery / exchange_deliveries | exchangeId → Exchange, variantId → ProductVariant, quantity, unitPrice | Único (exchangeId, variantId). Conservar precio aplicado al entregar. |
| ExchangePayment / exchange_payments | exchangeId → Exchange, method, amount, installments?, reference? | Mismos tipos y reglas de SalePayment, importe positivo, único (exchangeId, method). Solo diferencia cobrada. |
| ExchangeReversal / exchange_reversals | exchangeId → Exchange único, userId → User, createdAt, reason, requestId → OperationRequest único | Propuesta para corrección total por jefa. Los efectos económicos siguen pendientes. |
| StoreCredit / store_credits | exchangeId → Exchange único, holderName, holderPhone (texto), originalAmount, issuedAt, expiresOn, issuedById → User | Original positivo, vencimiento inclusivo. Índice por expiresOn. Datos identificatorios restringidos. Pendiente normalización del teléfono y vínculo futuro con Customer. |
| StoreCreditEntry / store_credit_entries | storeCreditId → StoreCredit, kind, amount, createdAt, userId → User, saleId? → Sale, reversalOfId? → StoreCreditEntry, exchangeReversalId? → ExchangeReversal | Importe positivo. Tipo define signo. Índice (storeCreditId, createdAt, id). Una sola emisión por saldo, un uso por (saleId, storeCreditId), una compensación por asiento de origen mediante índices únicos parciales. |
| OperationRequest / operation_requests | userId → User, operation, key, payloadFingerprint, createdAt | Único (userId, operation, key). Huella del cuerpo canónico y destino, sin guardar el cuerpo con datos personales. Resolver el recurso por su FK única. |
| StoreClosedHoliday / store_closed_holidays | day (Date) único | Solo feriados con local cerrado. Fuente, carga y cambios del calendario pendientes. |

### Extensiones propuestas

- StockMovement conserva la protección contra edición y borrado. Agregar exchangeId? y exchangeReversalId? e índices. Nuevos tipos EXCHANGE_RETURN (+), EXCHANGE_DELIVERY (−), EXCHANGE_RETURN_REVERSAL (−), EXCHANGE_DELIVERY_REVERSAL (+). Exigir vínculo con cambio, variante, responsable, motivo, stockAfter y signo correcto. Solo compensaciones llevan reversión. Un movimiento por (exchangeId, type, variantId). saleId corresponde al origen cuando existe. El ajuste manual de HU-12 no acepta estos tipos.
- Sale suma requestId? único para confirmar ventas con saldo. Sale.total sigue siendo el valor completo de artículos. Para ventas con saldo, el importe cubierto se obtiene de los usos originales vinculados, sin modificar el total histórico. SalePayment representa exclusivamente el cobro externo. No activar VOUCHER.
- SaleItem necesita evidencia histórica de elegibilidad. Propuesta: guardar al vender promotionApplied y clearanceAtSale como booleanos nullable para distinguir ventas anteriores sin evidencia. Falta acordar cómo identificar liquidaciones y promociones no aplicadas por precio tarjeta. No deducir elegibilidad histórica del catálogo actual.
- Para registrar correcciones de venta sin cambios, conservar Sale.voidedAt, voidedById y voidReason. No añadir un segundo movimiento de anulación de la misma unidad.

## 3. Saldos e importes

- ISSUE suma el original una sola vez y coincide con la emisión. USE resta y requiere saleId. La compensación RESTORE de un uso y la cancelación CANCEL de una emisión se reservan para la política pendiente. Cada una apunta al asiento del mismo saldo que compensa. Prohibir compensar una compensación. Sin edición ni borrado de asientos.
- Remanente contable = suma de abonos menos débitos. Debe estar entre cero y originalAmount. Disponible = remanente si está vigente y no cancelado, cero en otro caso. No almacenar una segunda cifra mutable. Conservar remanente e historial tras vencer. No extender automáticamente la fecha por uso parcial, sujeto a confirmación de D4.
- returnedTotal y deliveredTotal son sumas de cantidad por precio unitario. Si la diferencia es positiva, iguala la suma de ExchangePayment. Si es negativa, su valor absoluto iguala el saldo emitido. Si es cero no hay pago ni emisión. Sumas no negativas, sin float.
- CHECK para importes, cantidades, tipos y nulabilidad dentro de una fila. Las sumas entre tablas, el vínculo de venta y línea, y la disponibilidad acumulada se verifican transaccionalmente. Los índices únicos por sí solos no limitan las devoluciones parciales.

## 4. Transacciones y concurrencia

1. Autenticar, validar permisos y reservar la clave de solicitud en la misma transacción. Un reintento idéntico recupera el recurso creado. Una clave con otros datos se rechaza. Ante rollback tampoco queda una reserva huérfana.
2. Bloquear en orden común los recursos involucrados, ordenando por id dentro de cada conjunto: ventas, líneas originales, cambios, saldos y variantes. La anulación de venta y el cambio compiten por la misma venta. Revalidar estado, fecha local, exclusiones y cantidades tras adquirir bloqueos.
3. Por SaleItem, sumar devoluciones vigentes y exigir que junto con la nueva no superen quantity. Para excepciones sin venta no se puede garantizar unicidad física por código. Marcar para revisión de jefa. La clave de reintento evita repetición técnica, no dos solicitudes independientes.
4. Bloquear cada saldo antes de volver a sumar sus movimientos. Dos consumos simultáneos nunca pueden gastar el mismo remanente. Verificar caducidad y total al confirmar. Crear venta, consumos, cobros y movimientos de stock en un solo commit.
5. Al cambiar, escribir cabecera, líneas, cobros o emisión y movimientos de stock dentro de la misma transacción. Descontar condicionado a existencias suficientes. Registrar stockAfter de cada paso. Cualquier fallo revierte todo, incluso si ya se había registrado el ingreso. Coordinar con el orden de bloqueo de S3 antes de implementar.

## 5. Anulación y corrección

Una venta errónea sin operaciones dependientes sigue S3. Para una venta con cambios, conciliar unidades netas por variante. Ejemplo ficticio: venta A −1, cambio A +1 y B −1. Si vuelve B, falta solo B +1. Si se revierte primero el cambio, la reversión debe compensar tanto la entrada como la salida antes de anular la venta. No ejecutar ambos caminos a la vez. Una corrección aislada puede requerir descontar una prenda que ya se revendió.

No habilitar una cascada automática ni recrear saldo ya gastado. Antes de definir la transacción final resolver D5, en particular compras posteriores, diferencia cobrada, saldo vencido y falta de stock para compensar. Una devolución legítima no anula la venta por error.

## 6. Migración y verificación futuras

Crear migración nueva solo tras aprobación. Agregar referencias nullable para registros antiguos, restricciones e índices, y protección de historiales con triggers compatibles con el esquema vigente. No fabricar saldos, fechas, promociones ni movimientos retroactivos. Validar ventas antiguas sin cambios, historial S4, concurrencia, reversión ante fallo y permisos sobre datos personales con datos ficticios. No se modifica Prisma ni se genera SQL en esta etapa.
