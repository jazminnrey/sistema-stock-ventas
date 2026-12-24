# Sprint 5 · Anulaciones y cambios de prendas

**Etapa 1.** [Contrato v1](API_CONTRACT_SPRINT_5.md), aprobado por jazmin el 22/12/2026 (parte 1).

## 0. Asignaciones

| Historia | Capa | Responsable | Rama | Carpeta | Estado |
|---|---|---|---|---|---|
| HU-10 (revisión) | backend | jazmin | Por definir | `backend/src/sales/` | Por hacer |
| HU-26, parte 1 | backend | jazmin | `feature/HU-26-cambios` | `backend/src/exchanges/` (módulo nuevo) | Hecho (rama `feature/HU-26-cambios`) |
| HU-26, parte 1 | frontend | jazmin | `feature/HU-26-cambios` | `frontend/src/features/exchanges/` (nueva) | Hecho (rama `feature/HU-26-cambios`) |
| HU-26, parte 2 (usar el saldo) | backend y frontend | jazmin | Por definir | Por definir | Falta detallar el contrato (§7) |

## HU-10 · Revisar la anulación completa (entregada en Sprint 3)

Como jefa, quiero corregir una venta mal registrada, identificar quién la anuló y recuperar las unidades una sola vez.

- Revalidar [CA-10.1 a CA-10.4](../sprint-3/HISTORIAS_SPRINT_3.md#L145) y RF-25. Solo la jefa anula con motivo. La venta permanece en el historial y, sin dependencias, cada línea vuelve al stock con SALE_VOID.
- Probar con datos ficticios una venta de varias líneas, el rechazo a una empleada, el motivo vacío, la repetición y dos anulaciones simultáneas. Verificar que no haya devoluciones duplicadas ni escrituras parciales.
- Sin límite temporal. Solo la jefa corrige cambios y anula tras un cambio. Resolver D5 y D6 antes de definir los efectos. Reestimar si cambia la regla vigente.

**Transición.** CA-10.5 y la decisión 11 del [contrato S3](../sprint-3/API_CONTRACT_SPRINT_3.md) describen anular y volver a vender. La decisión 5 del [contrato S4](../sprint-4/API_CONTRACT_SPRINT_4.md) remite a ese flujo. Se conservan como antecedentes de la versión actual. Al habilitar HU-26, el flujo específico reemplazará esa instrucción para cambios. Las devoluciones sin reemplazo generan saldo a favor (RF-48).

## HU-26 · Registrar un cambio (pendiente)

Como empleada, quiero registrar lo que recibo y lo que entrego contra la venta original para que se actualice el stock sin hacer ajustes manuales.

**Dependencias** — HU-07 a HU-12, RF-06, RF-14, RF-20, RF-22, RF-25, RF-42, RF-43, RF-47 y RF-48. Revisar impacto en HU-13 y HU-14. Se planifica antes de cuentas, señas y caja. La integración con efectivo por turno corresponde a HU-23.

| Criterio propuesto | Verificación con datos ficticios |
|---|---|
| CA-26.1 | Buscar la compra por prenda, clienta o día. Vincular venta y líneas cuando se identifiquen. Si la empleada recuerda la venta no localizada, registrar monto reconocido y motivo para revisión de la jefa. Conservar los precios históricos y las líneas ajenas al cambio. |
| CA-26.2 | Registrar variantes, talles, colores y cantidades devueltas y entregadas en cambios parciales, de una por varias y viceversa. |
| CA-26.3 | Impedir superar las unidades disponibles para cambio, contemplando operaciones anteriores y simultáneas. |
| CA-26.4 | Reintegrar lo que corresponda y descontar lo entregado. Si falta stock o falla un paso, no persiste ninguna parte del cambio. |
| CA-26.5 | Registrar fecha, hora, motivo, responsable y movimientos vinculados, consultables desde HU-12. |
| CA-26.6 | Registrar lo cobrado ese día y mes. Si sobra importe o no hay reemplazo, registrar saldo a favor sin devolver dinero. Reconocer lo pagado originalmente. Probar que al pagar cualquier parte de la diferencia con crédito se deduce ese importe del precio tarjeta nuevo. Ver D3 y D4. |
| CA-26.7 | Un reintento de la misma operación no duplica stock ni importes. |
| CA-26.8 | Una empleada puede registrar los cambios permitidos sin obtener acceso a ajustes, anulación, costos o recargos. |
| CA-26.9 | Verificar el tratamiento aprobado para ventas anuladas, cambios previos, prendas dañadas y correcciones. |
| CA-26.10 | Probar 10 días de lunes a sábado, contando la compra como día 1 y excluyendo domingos y feriados con cierre. Ver D1. Rechazar segundos cambios de la misma prenda, promociones, liquidaciones, Córdoba y artículos rotos, manchados o fallados. |
| CA-26.11 | **Reemplazado (22/12, §8 #6):** los cambios no se corrigen ni se anulan en la app, y una venta con cambios no se puede anular. |

## Devoluciones y anulaciones posteriores

- CA-26.12 (la emisión, en la parte 1; el uso, en la parte 2) — Una empleada puede recibir una devolución sin reemplazo y generar saldo. Verificar usos parciales en distintos días dentro de los 10 días hábiles y combinaciones con efectivo, transferencia o tarjeta. Definir vigencia exacta y comprobante según D4.
- CA-26.13 — **Reemplazado (22/12, §8 #6):** como una venta con cambios no se anula, la prenda no puede entrar dos veces.
- La etiqueta identifica producto y precio. No prueba una venta, su fecha, el precio cobrado ni un cambio previo. La excepción se admite con motivo e importe reconocido. Ver controles pendientes D1 y D2.
- Separar errores sin cobro de devoluciones reales. No descontar efectivo ficticio ni duplicar stock. Queda pendiente el detalle de reportes en D6.

## Orden de trabajo y cierre

1. Revisar HU-10 y resolver [pendientes del contrato §8](API_CONTRACT_SPRINT_5.md) según el [registro de respuestas](../PREGUNTAS_CLIENTA.md).
2. Acordar criterios, permisos, reglas económicas, modelo y contrato de API. Confirmar con jazmin las decisiones técnicas y visuales. Mantener el diseño aprobado.
3. Planificar backend y frontend por separado. Probar atomicidad, concurrencia, permisos, trazabilidad y reportes.
4. Validar el circuito completo antes de HU-18. Si excede la semana, replanificar el remanente dentro de la etapa 1 antes de iniciar HU-19 a HU-22.

Reestimar las 24–40 h de HU-26 por las excepciones y el saldo a favor. La revisión de HU-10 se estima aparte. No hay fechas comprometidas.
