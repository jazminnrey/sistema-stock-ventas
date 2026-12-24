# Product Backlog y sprints

Copia de trabajo del **Seguimiento de proyecto v0.6** (Google Drive), más la ampliación del 21/12/2026 que todavía no está en el Drive. Cada historia tiene su issue en Jira
con el mismo ID y cada commit la menciona (por ejemplo `HU-07`).

## Estado al 23/12/2026

Revisado contra el código de `main` y los PR mergeados hasta el #48, todo publicado. "Hecha" quiere decir programada, con sus pruebas y publicada; si además hay que cargar o confirmar algo, está en la segunda tabla.
De 33 historias, 26 están hechas, 4 tienen una parte hecha y 3 están por hacer.

| Estado | Historias |
|---|---|
| **Hecha** | HU-01 a HU-17, HU-19 a HU-23, HU-27, HU-29, HU-30, HU-32 |
| **Falta una parte** | HU-24, HU-26, HU-28, HU-31 |
| **Por hacer** | HU-18, HU-33, HU-34 |

### Lo que falta programar

| Historia | Qué está hecho | Qué falta |
|---|---|---|
| HU-26 | Cambios, devoluciones y emisión del saldo a favor (PR #42) | Parte 2: **usar el saldo a favor para pagar una venta**. Hoy se emite (también al cancelar una seña o un fiado) y se consulta por número, pero vence a los 10 días hábiles sin poder gastarse. Falta aprobar el contrato: S5 §7 |
| HU-28 | Historial de caja por día, con turnos, movimientos y cierres (PR #46) | Segunda parte: **conciliación y correcciones de la jefa** (CA-28.3, E13). Incluye resolver la anulación de una venta cobrada en efectivo en un turno ya cerrado, o de una venta que salió de saldar una seña o una cuenta: hoy la app solo deja el aviso "Anulación pendiente de revisión" y la venta sigue vigente |
| HU-34 | — | Ayudas para cargar códigos (pedidas el 20/12, falta detallar la historia). Sumar el arreglo de "Transferencia", que se corta en pantallas de unos 770 a 900 px de ancho |
| HU-33 | — | Etiquetas con código y precio. Idea sin definir |

### Lo que falta cargar, probar o confirmar

| Historia | Pendiente |
|---|---|
| HU-31 y HU-24 | **Carga de la planilla en la base real** (`db:import-excel`): ventas, Córdoba, cuentas, señas y caja anteriores. El programa está publicado (PR #47); falta confirmar que la carga terminó |
| HU-24 | Capacitación de la etapa 2: cuentas, señas, caja y chanchito |
| HU-18 | Prueba real y capacitación de la etapa 1. Falta aprobar los criterios (PR #43, abierto; hay que actualizarle la regla de "solo contado" antes de mergearlo) |
| HU-16 | Las prendas y el stock ya están en la app. Quedaron 7 códigos con stock en la planilla que no están en la app; decidir si se cargan |
| HU-17 | Confirmar que se cargaron las dos hojas de la planilla vieja (`db:import-legacy`) |
| HU-29 | La jefa tiene que cargar "2 por $7.000" en CB104-01, en Precios por cantidad |
| HU-15 | Probar en Safari (iPhone), CA-15.4 |
| HU-27 | La jefa tiene que informar el importe inicial del chanchito, si todavía no lo hizo |

### Requisitos generales sin resolver

- **RNF-10, copia de seguridad diaria.** No hay ninguna automática en el repo. Importa más desde que la app tiene datos reales. Revisar qué ofrece hoy el plan de Neon y definir dónde se guarda la copia.
- **RNF-06, sin demoras por inactividad.** El plan gratis de Render se duerme a los 15 minutos y la primera entrada tarda cerca de un minuto.

### Orden sugerido

1. Confirmar la carga de la planilla (HU-31 y HU-24).
2. Copia de seguridad diaria (RNF-10).
3. Usar el saldo a favor (HU-26, parte 2), porque los saldos vencen.
4. Prueba real y capacitación (HU-18 y la parte de HU-24).
5. Correcciones de caja (HU-28, segunda parte).
6. HU-34 y HU-33.

## Product Backlog

**Etapa 1** — HU-01 a HU-18, HU-26 y HU-29 a HU-31. Antes de cuentas y señas se revisa HU-10 y se incorpora el cambio de prendas.

**Etapa 2** — HU-19 a HU-24, HU-27, HU-28 y HU-32. **Sin etapa** — HU-33 y HU-34.

**Numeración unificada el 21/12/2026.** Este backlog une el Seguimiento v0.6 con la ampliación de cambios, caja y chanchito. HU-26, HU-27 y HU-28 son cambios de prendas, chanchito e historial de efectivo. "Proveedor y solo contado" (HU-27 en el v0.6 del Drive) pasa a ser **HU-29** y "Separar Cargar mercadería del Historial" (antes HU-26) pasa a ser **HU-30**. HU-31 son las ventas anteriores a la app. HU-25 no se usa: es la rama vieja de importación. El 23/12 se suman HU-32 (a prueba y descontado del sueldo, que en los commits figura como HU-11 y HU-20), HU-33 (etiquetas) y HU-34 (ayudas para cargar códigos).

**Total estimado:** 206 a 250 h, sin HU-31 a HU-34 ni la revisión de HU-10. Las historias suman 182 a 218 h; el resto son 9 a 17 h de integración y pruebas (Sprint 10) y las 15 h de margen de la propuesta original, que eran 130 h de historias más ese margen (145 h).

| ID | Historia de usuario | RF | Prioridad | Estimación | Sprint |
|---|---|---|---|---|---|
| HU-01 | Como desarrolladora, quiero la base de datos, el backend y el frontend publicados, para construir sobre algo que ya funciona en internet. | — | 1 | 8 h | 1 |
| HU-02 | Como jefa, quiero que cada persona entre con su usuario y vea solo lo que su rol permite, para proteger el stock y los precios. | RF-01 a RF-06 | 1 | 8 h | 1 |
| HU-03 | Como jefa, quiero dar de alta, editar y dar de baja prendas con sus talles y colores, para tener el catálogo al día. | RF-07 a RF-10 | 1 | 8 h | 2 |
| HU-04 | Como jefa, quiero cargar costo, precio efectivo, tarjeta y promo, y cambiar el recargo de tarjeta (35% por defecto), para manejar mis precios. Las empleadas no ven el costo. | RF-17, RF-19, RF-20 | 1 | 4 h | 2 |
| HU-05 | Como empleada, quiero ver el stock por talle con filtros y búsqueda, para responderle rápido a una clienta. | RF-11 | 1 | 6 h | 2 |
| HU-06 | Como jefa, quiero ver qué prendas tienen poco stock o están agotadas, para reponer a tiempo. | RF-12 | 2 | 2 h | 2 |
| HU-07 | Como empleada, quiero cargar una venta eligiendo prendas y talles, y que el stock se descuente solo, sin poder vender lo que no hay. | RF-21, RF-22 | 1 | 10 h | 3 |
| HU-08 | Como empleada, quiero elegir el medio de pago (efectivo, débito, crédito, transferencia o QR) y que el precio se ajuste solo: efectivo, débito, transferencia y QR a precio efectivo; crédito (1, 3 o 6 cuotas) a precio tarjeta. Sin vales ni gift cards. | RF-18, RF-23 | 1 | 4 h | 3 |
| HU-09 | Como empleada, quiero dividir el pago de una venta en dos o más medios, para cobrar mitad y mitad. | RF-24 | 1 | 2 h | 3 |
| HU-10 | Como jefa, quiero anular una venta y que las prendas vuelvan al stock, una sola vez para corregir errores, dejando constancia del motivo. | RF-25 | 2 | 4 h | 3 |
| HU-11 | Como empleada, quiero cargar las ventas de Córdoba cuando la jefa me avisa que están pagadas, y que descuenten del mismo stock. | RF-26 | 2 | 2 h | 3 |
| HU-12 | Como jefa, quiero registrar ingresos y ajustes de stock y ver el historial de movimientos de cada prenda, para saber quién cambió el stock y por qué. Las empleadas también ven el historial. | RF-13, RF-14 | 2 | 3 h | 4 |
| HU-13 | Como jefa, quiero ver el historial de ventas con filtros y el resumen del día por medio de pago, y poder exportar los datos, para controlar el local. | RF-27, RF-39, RF-41 | 1 | 5 h | 4 |
| HU-14 | Como jefa, quiero ver las ventas por mes, para saber cómo va el local. | RF-40 | 2 | 2 h | 4 |
| HU-15 | Como jefa, quiero que la app tenga el logo y los colores del local y se use bien en el celular. | RNF-03, RNF-11 | 1 | 10 h | 4 |
| HU-16 | Como jefa, quiero que mis prendas y el stock actual de la planilla ya estén cargados al empezar (sin talle; los talles van con la mercadería nueva), para no cargar todo a mano. | RF-15 | 1 | 6 h | 4 |
| HU-17 | Como jefa, quiero consultar la planilla vieja "ROPA STOCK", para no perder el historial. | RF-16 | 3 | 2 h | 4 |
| HU-18 | Como jefa, quiero probar la app con ventas reales y practicar ventas, anulaciones y cambios con mis empleadas antes de dejar la planilla. | — | 1 | 8 h | 6 |
| HU-19 | Como empleada, quiero buscar o cargar una clienta con nombre y teléfono. | RF-28, RF-29 | 1 | 3 h | 7 |
| HU-20 | Como empleada, quiero cargar una venta a cuenta, a precio tarjeta, que quede como deuda de la clienta. | RF-30 | 1 | 6 h | 7 |
| HU-21 | Como empleada, quiero registrar pagos parciales de una deuda y ver el saldo de la clienta. | RF-31, RF-32 | 1 | 5 h | 7 |
| HU-22 | Como empleada, quiero señar una prenda para que nadie más la venda hasta que se pague o se cancele. | RF-33 a RF-35 | 2 | 8 h | 7 |
| HU-23 | Como empleada, quiero abrir y cerrar mi turno, registrar retiros y gastos según su origen y comparar lo contado con lo esperado. | RF-36 a RF-38, RF-44 | 1 | 14–22 h | 8 |
| HU-24 | Como jefa, quiero que las deudas y señas actuales del Drive estén cargadas, y aprender a usar la etapa 2. | RF-15 | 1 | 4 h | 10 |
| HU-26 | Como empleada, quiero registrar el cambio por etiqueta, vinculado a la venta cuando se identifica, y su diferencia de precio para actualizar las variantes sin ajustar stock manualmente. | RF-14, RF-42, RF-43, RF-47, RF-48 | 1 | 24–40 h | 5 |
| HU-27 | Como usuaria autorizada, quiero consultar los dos saldos y transferir efectivo entre caja y chanchito sin generar ventas ni gastos. | RF-44, RF-45 | 1 | 10–16 h | 9 |
| HU-28 | Como usuaria autorizada, quiero consultar el historial de efectivo y reconstruir los saldos para explicar las diferencias de cierre. | RF-38, RF-46 | 1 | 8–14 h | 9 |
| HU-29 | Como jefa, quiero guardar el proveedor de cada prenda y filtrar el stock por proveedor, para saber a quién volver a comprarle; y marcar ofertas como "solo contado", para que no se vendan con crédito, seña, a cuenta ni a prueba. | RF-07, RF-11, RF-18 | 1 | 4 h | 4 |
| HU-30 | Como jefa, quiero una pantalla solo para cargar mercadería y otra para ver el historial, para no mezclar la carga con la consulta. | RF-13, RF-14 | 2 | 2 h | 4 |
| HU-31 | Como jefa, quiero consultar las ventas de los meses anteriores a la app, con el total por mes, los medios de pago y el detalle de cada venta. | RF-40 | 1 | Sin estimar | Adelantada |
| HU-32 | Como empleada, quiero registrar las prendas que salen a prueba (Córdoba y empleadas) para que queden apartadas hasta que se paguen, pasen a cuenta o vuelvan; y como jefa, quiero que las empleadas paguen a precio efectivo y poder descontarlo del sueldo. | RF-26, RF-30, RF-31 | 1 | Sin estimar | Adelantada |
| HU-33 | Como jefa, quiero imprimir etiquetas con el código y el precio de cada prenda. Definir la máquina y si el código es por modelo. La impresión de etiquetas está fuera del alcance acordado (4.10): se cotiza aparte. | — | Por definir | Por estimar | Sin sprint |
| HU-34 | Como jefa, quiero ver los códigos que ya existen y el siguiente libre al cargar una prenda nueva, y que me avise si el código ya está usado, para no repetirlos. | RF-07 | Por definir | Por estimar | Sin sprint |

## Sprints

**Adelanto acordado el 23/12/2026.** Se priorizan HU-23 y HU-27 junto con la trazabilidad necesaria para HU-28. El historial completo y la conciliación siguen en una segunda entrega. Ese mismo día se adelantaron también HU-19 a HU-22, HU-31 y HU-32 ([historias](sprint-7/HISTORIAS_SPRINT_7.md) y [contrato](sprint-7/API_CONTRACT_SPRINT_7.md) del Sprint 7). La tabla conserva el plan original de sprints y horas: lo que está hecho se mira en [Estado](#estado-al-23122026). Ver [plan por capa](PLAN_CAJA.md) y [borrador de contratos](CONTRATO_CAJA.md).

| Sprint | Objetivo | Historias | Horas | Entrega |
|---|---|---|---|---|
| 1 | Base técnica, datos ordenados e inicio de sesión con roles | HU-01, HU-02 | 16 h + margen | — |
| 2 | Catálogo de prendas con talles, precios y vista de stock | HU-03 a HU-06 | 20 h | — |
| 3 | Ventas que descuentan stock, con todos los medios de pago | HU-07 a HU-11 | 22 h | — |
| 4 | Historiales, diseño del local y carga del stock real (stock de "CB - BASE DATOS GENERAL" tal como está, sin conteo por talle) | HU-12 a HU-17, HU-29, HU-30 | 34 h | — |
| 5 | Revisar HU-10 y registrar cambios antes de la etapa 2 | HU-10 (regresión), HU-26 | 24–40 h + revisión | — |
| 6 | Validar ventas, anulación y cambios con el equipo | HU-18 | 8 h + margen | Etapa 1 |
| 7 | Clientas, cuentas, pagos y señas | HU-19 a HU-22 | 22 h | — |
| 8 | Apertura, movimientos y cierre de caja | HU-23 | 14–22 h | — |
| 9 | Reserva, transferencias y conciliación | HU-27, HU-28 | 18–30 h | — |
| 10 | Integración, pruebas, carga de deudas y capacitación | HU-24 y validación transversal | 4 h + 9–17 h | Etapa 2 |

Desde el Sprint 5, las estimaciones son orientativas. Ajustar a la capacidad semanal antes de comprometer fechas. Si HU-26 requiere otra semana, replanificar antes de HU-18 y desplazar los sprints siguientes. Las 4 h originales de HU-10 ya se contabilizaron en el Sprint 3. HU-23 reemplaza la estimación original de 10 h.

## Dependencias y aceptación de las ampliaciones

- **Sprint 4.** Orden: HU-29 → HU-16 → HU-17 → HU-30. HU-29 va antes para que la importación ya traiga el proveedor. Grupos 14 y 16 confirmados. El contrato de HU-16 ya sigue P3 (excluir stock cero) y P4 (omitir y listar sin precio). J4 respondida por jazmin (22/12): HU-17 va con la opción B, una tabla en la app; las 2 h estimadas eran para la opción A.
- **HU-31.** Va aparte de HU-14 (ventas de la app) y de HU-17 (stock viejo). El programa carga febrero a diciembre de 2026, por prenda y por día, más Córdoba, cuentas y caja (contrato S7).
- **Sprints 5 y 6.** Revisar HU-10 y completar HU-26 según el [plan de historias](sprint-5/HISTORIAS_SPRINT_5.md). HU-12 debe mostrar ambos movimientos. Validar el efecto acordado en HU-13 y HU-14. Practicar con cada rol antes de cerrar HU-18.
- **Sprint 7.** Iniciar HU-19 a HU-22 después de la entrega de etapa 1. Al cancelar una seña reconocer saldo a favor (RF-35). Identificar los cobros de cuentas y señas que deberán integrarse con caja.
- **HU-23.** CA-23.1 exigir conteo y responsable al abrir, sin superponer turnos mañana y tarde. CA-23.2 distinguir efectivo de otros medios, incluso en pagos mixtos, y registrar gastos y retiros con origen y motivo. CA-23.3 mostrar el esperado del turno a las empleadas. Ante diferencia exigir alerta en la app, motivo y autorización de la jefa para cerrar. Cerrar las precisiones de caja y revisar HU-07 a HU-11, HU-21, HU-22 y HU-26. Validar el segundo origen al integrar HU-27.
- **HU-27.** Depende de HU-23. CA-27.1 consultar saldos según permisos. Bloquear retiros sin fondos y alertar a la jefa en la app. CA-27.2 transferir en ambos sentidos con trazabilidad y sin duplicación. CA-27.3 comprobar que un fallo no altera saldos y que la transferencia conserva el total sin alterar ventas ni gastos.
- **HU-28.** Depende de HU-23 y HU-27. CA-28.1 consultar movimientos e identificar su origen. CA-28.2 reconstruir saldos y verificar el cierre sin contar dos veces una transferencia. CA-28.3 verificar acceso y correcciones según E4 y E13.
- **Sprint 10.** Reservar 5–9 h para integración y 4–8 h para pruebas adicionales. Incluir caja, chanchito y conciliación en la capacitación de HU-24.

Los criterios nuevos son de planificación. Las precisiones del [registro de respuestas](PREGUNTAS_CLIENTA.md) requieren confirmación antes de cerrar los contratos correspondientes.

## Detalle de cada sprint

Documentación disponible por sprint:

- [`docs/sprint-1/`](sprint-1/): `HISTORIAS_SPRINT_1.md` y `API_CONTRACT_SPRINT_1.md` (cerrado el 11/12/2026).
- [`docs/sprint-2/`](sprint-2/): `HISTORIAS_SPRINT_2.md` y `API_CONTRACT_SPRINT_2.md` (11/12 al 18/12/2026, todas las historias hechas).
- [`docs/sprint-3/`](sprint-3/): `HISTORIAS_SPRINT_3.md` y `API_CONTRACT_SPRINT_3.md` (todas las historias hechas y en `main` el 17/12/2026).
- [`docs/sprint-4/`](sprint-4/): `HISTORIAS_SPRINT_4.md` y `API_CONTRACT_SPRINT_4.md` (borrador v1 del 17/12/2026; fechas a confirmar).
- [Sprint 5](sprint-5/HISTORIAS_SPRINT_5.md) — planificación de HU-10 y HU-26. [Contrato de API](sprint-5/API_CONTRACT_SPRINT_5.md) y [modelo de datos](sprint-5/MODELO_DE_DATOS_SPRINT_5.md) en borrador.


## Alcance adicional por estimar

- **Etapa 1, Sprint 5.** Incluir en el análisis de HU-26 las devoluciones sin reemplazo y el saldo a favor (RF-48). Reestimar antes de comprometer las 24–40 h originales. Resolver los pendientes de §8 del contrato sin depender de cuentas de etapa 2.
- **HU-31 y HU-32.** Se hicieron sin estimar. Sumarlas al hablar del precio con la clienta: no estaban en las 145 h de la propuesta.
- **Etapa 2.** En HU-27 verificar que una empleada pueda guardar efectivo, gastar o retirar sin conocer el total ni transferir de vuelta a caja. En HU-28 verificar que solo la jefa consulte el historial completo y corrija errores.
