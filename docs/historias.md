# Historias de usuario y sprints

Copia de trabajo del **Seguimiento de proyecto** (Google Drive). Cada historia tiene su issue en Jira
con el mismo ID y cada commit la menciona (por ejemplo `HU-07`).

## Product Backlog

Etapa 1 (stock y ventas): HU-01 a HU-18. Etapa 2 (clientas, señas y caja): HU-19 a HU-24.

| ID | Historia de usuario | RF | Prioridad | Estimación | Sprint |
|---|---|---|---|---|---|
| HU-01 | Como desarrolladora, quiero la base de datos, el backend y el frontend publicados, para construir sobre algo que ya funciona en internet. | — | 1 | 8 h | 1 |
| HU-02 | Como jefa, quiero que cada persona entre con su usuario y vea solo lo que su rol permite, para proteger el stock y los precios. | RF-01 a RF-06 | 1 | 8 h | 1 |
| HU-03 | Como jefa, quiero dar de alta, editar y dar de baja prendas con sus talles y colores, para tener el catálogo al día. | RF-07 a RF-10 | 1 | 8 h | 2 |
| HU-04 | Como jefa, quiero cargar costo, precio efectivo, tarjeta y promo, y cambiar el recargo de tarjeta (35% por defecto), para manejar mis precios. Las empleadas no ven el costo. | RF-17, RF-19, RF-20 | 1 | 4 h | 2 |
| HU-05 | Como empleada, quiero ver el stock por talle con filtros y búsqueda, para responderle rápido a una clienta. | RF-11 | 1 | 6 h | 2 |
| HU-06 | Como jefa, quiero ver qué prendas tienen poco stock o están agotadas, para reponer a tiempo. | RF-12 | 2 | 2 h | 2 |
| HU-07 | Como empleada, quiero cargar una venta eligiendo prendas y talles, y que el stock se descuente solo, sin poder vender lo que no hay. | RF-21, RF-22 | 1 | 10 h | 3 |
| HU-08 | Como empleada, quiero elegir el medio de pago (efectivo, débito, crédito, transferencia, QR o vale) y que el precio se ajuste solo: efectivo, débito, transferencia y QR a precio efectivo; crédito a precio tarjeta. | RF-18, RF-23 | 1 | 4 h | 3 |
| HU-09 | Como empleada, quiero dividir el pago de una venta en dos o más medios, para cobrar mitad y mitad. | RF-24 | 1 | 2 h | 3 |
| HU-10 | Como jefa, quiero anular una venta y que las prendas vuelvan al stock, para corregir errores y hacer cambios. | RF-25 | 2 | 4 h | 3 |
| HU-11 | Como empleada, quiero cargar las ventas de Córdoba cuando la jefa me avisa que están pagadas, y que descuenten del mismo stock. | RF-26 | 2 | 2 h | 3 |
| HU-12 | Como jefa, quiero registrar ingresos y ajustes de stock y ver el historial de movimientos de cada prenda, para saber quién cambió el stock y por qué. Las empleadas también ven el historial. | RF-13, RF-14 | 2 | 3 h | 4 |
| HU-13 | Como jefa, quiero ver el historial de ventas con filtros y el resumen del día por medio de pago, y poder exportar los datos, para controlar el local. | RF-27, RF-39, RF-41 | 1 | 5 h | 4 |
| HU-14 | Como jefa, quiero ver las ventas por mes, para saber cómo va el local. | RF-40 | 2 | 2 h | 4 |
| HU-15 | Como jefa, quiero que la app tenga el logo y los colores del local y se use bien en el celular. | RNF-03, RNF-11 | 1 | 10 h | 4 |
| HU-16 | Como jefa, quiero que mis prendas y el stock contado ya estén cargados al empezar, para no cargar todo a mano. | RF-15 | 1 | 6 h | 4 |
| HU-17 | Como jefa, quiero consultar la planilla vieja "ROPA STOCK", para no perder el historial. | RF-16 | 3 | 2 h | 4 |
| HU-18 | Como jefa, quiero probar la app con ventas reales y aprender a usarla con mis empleadas antes de dejar la planilla. | — | 1 | 8 h | 5 |
| HU-19 | Como empleada, quiero buscar o cargar una clienta con nombre y teléfono. | RF-28, RF-29 | 1 | 3 h | 6 |
| HU-20 | Como empleada, quiero cargar una venta a cuenta, a precio tarjeta, que quede como deuda de la clienta. | RF-30 | 1 | 6 h | 6 |
| HU-21 | Como empleada, quiero registrar pagos parciales de una deuda y ver el saldo de la clienta. | RF-31, RF-32 | 1 | 5 h | 6 |
| HU-22 | Como empleada, quiero señar una prenda para que nadie más la venda hasta que se pague o se cancele. | RF-33 a RF-35 | 2 | 8 h | 6 |
| HU-23 | Como empleada, quiero abrir y cerrar la caja de mi turno, con retiros y gastos, y ver si el efectivo coincide. | RF-36 a RF-38 | 1 | 10 h | 7 |
| HU-24 | Como jefa, quiero que las deudas y señas actuales del Drive estén cargadas, y aprender a usar la etapa 2. | RF-15 | 1 | 4 h | 7 |

## Sprints

| Sprint | Objetivo | Historias | Horas | Entrega |
|---|---|---|---|---|
| 1 | Base técnica, datos ordenados e inicio de sesión con roles | HU-01, HU-02 | 16 h + margen | — |
| 2 | Catálogo de prendas con talles, precios y vista de stock | HU-03 a HU-06 | 20 h | — |
| 3 | Ventas que descuentan stock, con todos los medios de pago | HU-07 a HU-11 | 22 h | — |
| 4 | Historiales, diseño del local y carga del stock real | HU-12 a HU-17 | 28 h | — |
| 5 | Prueba con ventas reales y capacitación | HU-18 | 8 h + margen | Etapa 1 |
| 6 | Clientas, ventas a cuenta y señas | HU-19 a HU-22 | 22 h | — |
| 7 | Caja por turno, carga de deudas y entrega final | HU-23, HU-24 | 14 h + margen | Etapa 2 |

## Sprint 1

**Objetivo:** que la jefa y una empleada puedan entrar a la app publicada con su usuario y vean
pantallas distintas según su rol.

| Tarea | Historia | Estimación | Estado |
|---|---|---|---|
| Crear el repositorio y el proyecto web | HU-01 | 1 h | Por hacer |
| Crear las cuentas de Vercel, Render y Neon a nombre del local | HU-01 | 1 h | Por hacer |
| Diseñar las tablas: prendas, variantes, ventas, detalle, pagos, movimientos de stock y usuarias | HU-01 | 3 h | Por hacer |
| Publicar la app vacía y verificar que abre en compu y celular | HU-01 | 1 h | Por hacer |
| Ordenar los datos del Drive para la carga (categorías, precios, códigos) | HU-01 | 2 h | Por hacer |
| Pantalla de inicio de sesión | HU-02 | 2 h | Por hacer |
| Login con JWT y roles jefa y empleada (Guards de NestJS) | HU-02 | 3 h | Por hacer |
| Menú distinto por rol y alta de usuarias por la jefa | HU-02 | 2 h | Por hacer |
| Probar los permisos con un usuario de cada rol | HU-02 | 1 h | Por hacer |

### Estado en el repo

- HU-01: estructura, esquema y migración inicial en `main`. Falta crear las cuentas de Neon, Render
  y Vercel, publicar y ordenar los datos del Drive.
- HU-02: backend y frontend en la rama `HU-02-login-roles` (PR #1), sin mergear.
