# Plan previo de caja · HU-23, HU-27 y HU-28

**Prioridad acordada el 23/12/2026.** Adelantar el trabajo de las tres historias. La primera entrega apunta a operar caja, chanchito, gastos y retiros. La consulta histórica completa y la conciliación quedan para la segunda. El objetivo de esta tarde depende de las pruebas y del horario de apertura. Ninguna historia cambia de estado a entregada con este documento.

[Contrato de operación y pantallas](CONTRATO_CAJA.md) · [Backlog y criterios](backlog.md) · [Respuestas E1 a E13](PREGUNTAS_CLIENTA.md) · [Permisos y RF](requerimientos.md)

## 1. Fuentes y dependencias

- HU-23, CA-23.1 a 23.3, RF-36 a 38 y 44. Una caja compartida por turno, conteo obligatorio, cobros físicos y cierre con control de diferencias. En [el modelo](modelo-de-datos.md) se anticipa `cash_sessions`.
- HU-27, CA-27.1 a 27.3, RF-44 y 45. Reserva persistente, permisos según dirección y traslado indivisible. Depende del turno de HU-23.
- HU-28, CA-28.1 a 28.3, RF-38 y 46. Guardar desde la primera operación los datos para reconstruir saldos. La consulta, las correcciones y la conciliación requieren ambas historias anteriores.
- [Sprint 3](sprint-3/API_CONTRACT_SPRINT_3.md), HU-07 a 11, y [Sprint 5](sprint-5/API_CONTRACT_SPRINT_5.md) §§3.4, 3.7 y 4. Los pagos se registran junto con la operación. Una devolución genera crédito a favor, sin salida de billetes. El reintento de un cambio conserva su identificador.
- [Prototipo](prototipo/demo.html), vista «Caja del día», solo para presentación. No usar sus cálculos ni sus datos. El [esquema](../backend/prisma/schema.prisma) distingue la lista de precios del medio de pago.
- Las asignaciones originales eran sprints 8 y 9. Este adelanto no renumera los sprints ni modifica el contrato aprobado de HU-26. Falta asignar las ramas y el sprint formal. No hay archivos AGENTS.md en las dos capas en esta copia. Verificar las instrucciones vigentes antes de programar.

## 2. Orden de trabajo y aceptación

| Paso | Backend | Frontend | Condición para avanzar |
|---|---|---|---|
| 1 · HU-23 | Turno único, conteo, efectivo esperado y cierre. Vincular cobros de ventas y diferencias de cambios en su transacción. Gastos y retiros de caja. | Abrir, consultar esperado, registrar salida, contar y cerrar. Aviso a la jefa y autorización si difiere. | Aperturas simultáneas y carrera entre cobro y cierre resueltas. Los medios electrónicos no mueven efectivo. |
| 2 · HU-27 | Inicializar reserva una vez, sumar segundo origen a las salidas, validar permisos, trasladar y alertar. | Mostrar según rol, seleccionar origen y dirección, confirmar importe y motivo. | Ninguna respuesta a empleada filtra el total. Dos intentos simultáneos no pueden gastar el mismo saldo. |
| 3 · HU-28, base | Verificar que todo movimiento tenga origen, responsable, fecha, monto, motivo o vínculo automático y turno correspondiente. | Mostrar comprobación inmediata de la operación propia. | Reconstrucción con datos ficticios desde la apertura, sin duplicar transferencias. |
| 4 · HU-28, después | Consulta histórica, reconstrucción por turno, conciliación y correcciones auditadas de jefa. | Historial completo y detalle de diferencias para la jefa. | Los turnos anteriores se pueden explicar aun después de corregir. |

Los pasos 1 a 3 se validan juntos antes de activar el manejo de dinero. El control de diferencia al cerrar es obligatorio en la primera entrega aunque la conciliación histórica sea posterior.

### Archivos propuestos por historia y capa

Rutas desde la raíz. Las llaves enumeran archivos en el mismo directorio. Cada paso requiere revisión previa. No se crean ramas ni se modifica código con este plan.

| Historia | Backend | Frontend |
|---|---|---|
| HU-23 | Crear `backend/src/cash/{cash.module.ts,cash.controller.ts,cash.service.ts,cash.dto.ts,cash.service.spec.ts}` y `backend/test/cash.e2e-spec.ts`. Integrar en `backend/src/app.module.ts`. | Crear `frontend/src/features/cash/{CashPage.tsx,OpenShift.tsx,OutflowForm.tsx,CloseShift.tsx,CashAlerts.tsx,api.ts,types.ts}`. Integrar en `frontend/src/app/router.tsx`, `frontend/src/app/layouts/Dock.tsx` y `frontend/src/features/home/HomePage.tsx`. |
| HU-23 · integración | Revisar `backend/src/sales/sales.service.ts`, `backend/src/sales/dto/{create-sale.dto.ts,void-sale.dto.ts}`, `backend/src/exchanges/exchanges.service.ts`, `backend/src/exchanges/dto/exchange-input.dto.ts` y `backend/test/{sales.e2e-spec.ts,exchanges.e2e-spec.ts}`. Limitar el nuevo requisito a confirmación, sin afectar la cotización. | Revisar `frontend/src/features/sales/{NewSalePage.tsx,SalePage.tsx,api.ts,types.ts}` y `frontend/src/features/exchanges/{NewExchangePage.tsx,api.ts,types.ts}`. Mantener carrito y datos si falta turno. |
| HU-27 | Extender el módulo y las pruebas de HU-23. Crear `backend/src/cash/reserve.service.ts` y `backend/test/reserve.e2e-spec.ts`. | Extender página, salidas, tipos y API de HU-23. Crear `frontend/src/features/cash/{ReserveSetup.tsx,TransferForm.tsx}`. |
| HU-28 | Primero probar vínculos y reconstrucción en `backend/test/cash.e2e-spec.ts`. Después crear `backend/src/cash/cash-history.service.ts` y `backend/test/cash-history.e2e-spec.ts`. | Después crear `frontend/src/features/cash/{CashHistoryPage.tsx,ReconciliationPage.tsx}` y extender rutas, tipos y API solo para la jefa. |

HU-23 y HU-27 modifican por separado `backend/prisma/schema.prisma` y agregan migraciones nuevas en `backend/prisma/migrations/` mediante `npm run db:migrate -- --name descripcion`. Validar restricciones e índices en SQL. No editar migraciones previas ni instalar dependencias.

## 3. Pruebas de aceptación con datos ficticios

| Caso | Resultado esperado |
|---|---|
| Abrir mañana con $ 10.000 y reserva de $ 2.000. Otra usuaria intenta abrir tarde. | Un solo turno. Esperado $ 10.000. |
| Venta mixta de $ 3.000 en billetes y $ 7.000 por QR. Cobrar $ 500 en billetes por un cambio. | Caja $ 13.500. Reintentar el mismo cambio deja $ 13.500. |
| Venta por débito, Córdoba por transferencia y devolución con saldo a favor. | Caja sin cambios. |
| Empleada pasa $ 2.000 al chanchito y reintenta. | Caja $ 11.500, reserva $ 4.000, total físico $ 15.500. El pase no figura como gasto ni venta. |
| Gasto de caja de $ 500, retiro del chanchito de $ 1.000 y devolución de reserva a caja de $ 300 por la jefa. | Caja $ 11.300, reserva $ 2.700. La empleada no puede hacer el pase inverso. |
| Empleada intenta retirar $ 3.000 de la reserva. | Bloqueo, alerta para la jefa, ambos saldos intactos, respuesta sin saldo ni faltante. |
| Contar $ 11.200 al cierre. | Diferencia de −$ 100. Pedir motivo y autorización. Solo se cuenta la caja. Repetir con sobrante y con diferencia cero en escenarios independientes. |
| Abrir otro turno tras el cierre. | Nuevo conteo de caja, reserva de $ 2.700. No sumar de nuevo el cierre anterior. |

Probar además doble toque, pérdida de respuesta, falla entre los dos lados de un pase, permisos por API directa, cambio de turno con formulario abierto y regresión de ventas, stock, anulaciones y reportes.

Añadir pruebas de las decisiones del 23/12. Sin turno, aceptar pago electrónico puro y rechazar mixto con efectivo sin descontar stock. Si el último cierre contado fue $ 11.200 y se cuentan $ 11.100, exigir motivo, abrir por $ 11.100 y alertar. Revertir una sola vez el cobro ficticio del turno abierto. Si ya cerró, conservar el cierre y avisar a Mari.

## 4. Puesta en marcha

1. Antes de programar, resolver los pendientes del contrato, aprobar el plan por capa y confirmar cómo integrar HU-07 a 11 y HU-26. HU-21 y HU-22 quedan como integraciones futuras. Acordar en particular el estado de la venta y su stock cuando una anulación requiere revisión, el bloqueo temporal durante el cierre y la extensión de alertas a gastos y pases.
2. Probar migración y recorrido completo con datos ficticios en una base aislada. Verificar una cuenta de cada rol en escritorio y celular. Backend desde `backend/` con `npm run lint`, `npm test`, `npm run test:e2e` y `npm run build`. Frontend desde `frontend/` con `npm run lint`, `npm run build` y recorrido manual.
3. Publicar solo tras aprobar las pruebas y coordinar con Mari un corte sin operaciones en curso. Comprobar versión, migración, salud, sesión y compatibilidad antes de exigir turno. No bloquear las ventas actuales con una publicación parcial.
4. Mari cuenta ambas reservas al corte. Verificar los importes informados de $ 36.000 en caja y $ 0 en chanchito. Inicializar la reserva una única vez y abrir el turno con lo contado. Nunca crear una venta, ingreso ficticio ni importe predeterminado. Los cobros anteriores al corte ya están en el conteo.
5. Acompañar el primer cobro real y revisar la variación. Si hay una inconsistencia, detener movimientos de caja, guardar evidencia y reconstruir desde el último conteo. No borrar registros ni repetir cobros.

**Si ya abrió el local** y la entrega no está validada, mantener ventas y stock actuales. Anotar por separado hora, responsable, origen, destino, importe y motivo de cada gasto, retiro o pase. Distinguir billetes de pagos electrónicos y controlar el cierre manualmente. Empezar en el siguiente corte acordado sin duplicar movimientos.
