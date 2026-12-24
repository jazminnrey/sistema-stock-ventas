# Historias del Sprint 4

> **Actualización del 21/12/2026.** Ver [respuestas P1 a P4](../PREGUNTAS_CLIENTA.md) y el [backlog unificado](../backlog.md).
> HU-16: categorías confirmadas (también 14 Pantalón bengalina y 16 Pantalón morley); no se importan las prendas
> sin stock (208 con cero y 17 con la cantidad vacía); las que sigan sin precio se omiten y se listan. El 105-05
> lo corrige la clienta en la planilla (pantalón y saco) y avisa cómo quedó. Las ventas anteriores a la app son HU-31.
> Se suman al sprint HU-29 (proveedor y "solo contado", §5) y HU-30 (separar Mercadería e Historial, §6).

**Objetivo del sprint:** historiales, diseño del local y carga del stock real. La jefa carga ingresos y ajustes
de stock y todas ven por qué cambió el stock; la jefa controla las ventas con filtros, el resumen del día, las
ventas por mes y la exportación; la app queda con la identidad del local y cómoda en el celular; y las prendas
y el stock de la planilla quedan cargados para la prueba del Sprint 5.

**Fuentes:** Seguimiento de proyecto v0.5 (Sprint 4: HU-12 a HU-17, 28 h; "usa el stock de CB - BASE DATOS
GENERAL tal como está, sin conteo por talle") y Plan v0.5 (RF-13 a RF-16, RF-27, RF-39 a RF-41, tabla 4.9,
RNF-03, RNF-04, RNF-08 a RNF-11, RNF-13). Copias en [`../backlog.md`](../backlog.md) y
[`../requerimientos.md`](../requerimientos.md). Contrato de API: [`API_CONTRACT_SPRINT_4.md`](API_CONTRACT_SPRINT_4.md).
Prototipo: [`../prototipo/demo.html`](../prototipo/demo.html) (pestañas "Historial", `id="v-historial"`; "Caja
del día", `id="v-caja"`, solo la parte de ventas y "Por forma de pago"; "Ventas por mes", `id="v-meses"`).

> **Borrador v1 (17/12/2026).** Los criterios de aceptación (CA) salen del texto de los RF. Lo que el plan no
> define está **propuesto** en la sección 2 (y en el contrato, §8): **no está aprobado** hasta que jazmin lo
> diga. Las preguntas abiertas están en la sección 3. `/historia` frena si un criterio depende de algo sin
> aprobar. **Excepción:** HU-29 y HU-16 están aprobadas por jazmin desde el 21/12/2026 (contrato, §8 #14 a #21 y
> #23 a #40).

**Jira:** CB Sprint 4 (fechas a confirmar, §3 J2). HU-12 = CB-14, HU-13 = CB-15, HU-14 = CB-16, HU-15 = CB-17,
HU-16 = CB-18, HU-17 = CB-19. Subtareas por operación (sección 4): RF-13 = CB-64, RF-14 = CB-65, RF-27 =
CB-66, RF-39 = CB-67, RF-41 = CB-68, RF-40 = CB-69, RNF-03 = CB-70, RF-15.1 = CB-71, RF-15 = CB-72, RF-16 = CB-73.

---

## 0. Asignaciones

| Historia | Capa | Responsable | Rama | Carpeta | Estado |
|---|---|---|---|---|---|
| HU-12 | backend | jazmin | `feature/HU-12-movimientos-stock` | `backend/src/stock-movements/` (módulo nuevo) | Hecho (PR #21) |
| HU-12 | frontend | jazmin | `feature/HU-12-movimientos-stock` | `frontend/src/features/stock-movements/` (nueva) | Hecho (PR #21) |
| HU-13 | backend | jazmin | `feature/HU-13-historial-ventas` | `backend/src/sales/`, `backend/src/exports/` (módulo nuevo) | Hecho (PR #22) |
| HU-13 | frontend | jazmin | `feature/HU-13-historial-ventas` | `frontend/src/features/sales/`, `frontend/src/features/stock/` (botón exportar) | Hecho (PR #23) |
| HU-14 | backend y frontend | jazmin | `feature/HU-14-ventas-por-mes` | `backend/src/sales/`, `frontend/src/features/sales/` | Hecho (PR #24) |
| HU-15 | frontend | jazmin | `feature/HU-15-celular` | `frontend/src/` (todas las pantallas) | Hecho en Chrome (rama `feature/HU-15-celular`); falta probar en Safari (iPhone) |
| HU-16 | backend | jazmin | `feature/HU-16-importar-planilla` | `backend/prisma/` (migración, seed y `import-planilla.ts`) | Por hacer. Contrato aprobado el 21/12: §3.7, §3.8, decisiones #14 a #21 y #34 a #40 |
| HU-17 | backend | jazmin | `feature/HU-17-planilla-vieja` | `backend/src/legacy-stock/` (módulo nuevo), `backend/prisma/` (migración e `import-legacy-stock.ts`) | Hecho (rama `feature/HU-17-planilla-vieja`); falta la carga real |
| HU-17 | frontend | jazmin | `feature/HU-17-planilla-vieja` | `frontend/src/features/stock-movements/` | Hecho (rama `feature/HU-17-planilla-vieja`) |
| HU-29 | backend y frontend | jazmin | `feature/HU-29-proveedor-solo-contado` | `backend/prisma/`, `backend/src/products/`, `backend/src/sales/`, `frontend/src/features/` | Primera parte hecha (PR #35). Falta: solo efectivo o QR, y precios por cantidad (contrato §3.11) |
| HU-30 | frontend | jazmin | `feature/HU-30-separar-mercaderia` | `frontend/src/features/stock-movements/` | Hecho (rama `feature/HU-30-separar-mercaderia`) |

Orden de lo que falta (21/12): HU-16 → segunda parte de HU-29 → carga real de la planilla → HU-17 → HU-30.

Orden sugerido: HU-12 → HU-13 → HU-14 → HU-16 → HU-17 → HU-15. HU-12 primero porque sin ingresos no se puede
reponer lo que se vende; HU-16 cuando la clienta conteste P2 a P4; HU-15 al final, para revisar en el celular
también las pantallas nuevas.

---

## HU-12 · Ingresos y ajustes de stock, y su historial

> Como jefa, quiero registrar ingresos y ajustes de stock y ver el historial de movimientos de cada prenda,
> para saber quién cambió el stock y por qué. Las empleadas también ven el historial.

**RF:** RF-13, RF-14. **RNF:** RNF-07, RNF-08, RNF-09. **Estimación:** 3 h.
**Depende de:** HU-03 (variantes), HU-07 y HU-10 (movimientos de venta y anulación).

### Tareas

| Tarea | Estimación | Estado |
|---|---|---|
| Backend: módulo `stock-movements` con `POST` (ingreso o ajuste, en una transacción) y `GET` con filtros | 1,5 h | Hecho (PR #21) |
| Frontend: pantalla "Historial" con filtros, tabla y formulario "Cargar mercadería o ajustar" (solo jefa) | 1 h | Hecho (PR #21) |
| Pruebas e2e: ajuste que dejaría negativo, empleada 403 al cargar y 200 al ver, movimiento con usuaria y motivo | 0,5 h | Hecho (PR #21) |

### Criterios de aceptación

- **CA-12.1** (RF-13) La jefa registra un ingreso de mercadería de una o más variantes con su motivo, y el stock
  sube.
- **CA-12.2** (RF-13) La jefa registra un ajuste con su motivo, que suma o resta (#3), y el stock cambia.
- **CA-12.3** (RF-13, RNF-08) Un ajuste no puede dejar el stock negativo: 409 `INSUFFICIENT_STOCK` y no se
  guarda nada.
- **CA-12.4** (RF-14, RNF-09) Cada ingreso y cada ajuste deja un movimiento con tipo, cantidad con signo, stock
  resultante, usuaria, fecha y motivo, en la misma transacción que el cambio de stock.
- **CA-12.5** (RF-14, tabla 4.9) Jefa y empleadas ven el historial de movimientos (ventas, anulaciones,
  ingresos, ajustes y cargas), filtrando por prenda, tipo, local o Córdoba y fechas.
- **CA-12.6** (RNF-07) Solo la jefa carga ingresos y ajustes: la empleada recibe 403 y no ve el formulario.
- **CA-12.7** (#4) No se cargan movimientos a prendas o talles dados de baja: 400 `VARIANT_NOT_AVAILABLE`.
- **CA-12.8** (RF-19) El historial no lleva costo ni % de recargo.

---

## HU-13 · Historial de ventas, resumen del día y exportar

> Como jefa, quiero ver el historial de ventas con filtros y el resumen del día por medio de pago, y poder
> exportar los datos, para controlar el local.

**RF:** RF-27, RF-39, RF-41. **RNF:** RNF-02, RNF-10. **Estimación:** 5 h. **Depende de:** HU-07 a HU-11.

### Tareas

| Tarea | Estimación | Estado |
|---|---|---|
| Backend: filtros de `GET /sales` (rango, vendedora, medio, canal, estado) | 1 h | Hecho (PR #22) |
| Backend: `GET /sales/summary` | 0,5 h | Hecho (PR #22) |
| Backend: módulo `exports` con los dos Excel | 1,5 h | Hecho (PR #22) |
| Frontend: filtros en "Ventas", tarjeta "Resumen del día" y botones "Exportar" (solo jefa) | 1,5 h | Hecho (PR #23) |
| Pruebas: filtros combinados, resumen con pago mixto y anuladas, Excel con montos como número, empleada 403 al exportar | 0,5 h | Hecho (PR #22) |

### Criterios de aceptación

- **CA-13.1** (RF-27) Se consulta el historial de ventas filtrando por fecha (un día o un rango), usuaria y medio
  de pago; también por local o Córdoba y por completadas o anuladas.
- **CA-13.2** (RF-39) Se ve el total vendido en el día y lo cobrado por cada medio de pago; un pago mixto suma a
  cada medio su parte.
- **CA-13.3** (RF-39) Las ventas anuladas no suman en el resumen: aparecen aparte.
- **CA-13.4** (RF-41) La jefa exporta prendas y stock, y las ventas de un rango, a una planilla (Excel `.xlsx`, que
  también abre Google Sheets).
- **CA-13.5** (RF-41, RNF-07) Solo la jefa exporta: la empleada recibe 403 y no ve el botón.
- **CA-13.6** (tabla 4.9) Jefa y empleadas ven el resumen del día.
- **CA-13.7** (RF-19) Ninguna respuesta de historial ni de resumen lleva costo ni % de recargo; la exportación,
  que es solo de la jefa, sí.

---

## HU-14 · Ventas por mes

> Como jefa, quiero ver las ventas por mes, para saber cómo va el local.

**RF:** RF-40. **Estimación:** 2 h. **Depende de:** HU-07 a HU-11.

### Tareas

| Tarea | Estimación | Estado |
|---|---|---|
| Backend: `GET /sales/monthly?year=` | 0,5 h | Hecho (PR #24) |
| Frontend: pantalla "Ventas por mes" como la demo (meses, KPIs, por forma de pago, Córdoba aparte) | 1 h | Hecho (PR #24) |
| Pruebas: mes sin ventas, anuladas afuera, pago mixto, empleada 403 | 0,5 h | Hecho (PR #24) |

### Criterios de aceptación

- **CA-14.1** (RF-40) La jefa ve las ventas de cada mes del año con el total por medio de pago.
- **CA-14.2** (#11) Para el mes elegido ve: vendido, cantidad de ventas, ticket promedio y la variación contra el
  mes anterior; y las ventas de Córdoba aparte.
- **CA-14.3** (RF-40) Las ventas anuladas no cuentan.
- **CA-14.4** (RF-40, tabla 4.9) Solo la jefa: la empleada recibe 403 y no ve la pestaña.

---

## HU-15 · Logo, colores y uso en el celular

> Como jefa, quiero que la app tenga el logo y los colores del local y se use bien en el celular.

**RNF:** RNF-03, RNF-04, RNF-11. **Estimación:** 10 h. **Depende de:** todas las pantallas del sprint.

Buena parte ya está hecha: logo, paleta dorada y letra Lora (PR #4), encabezado y botones (PR #7 y #8),
encabezado en tres bloques con el papel del logo y login (PR #12), y el ojito de la contraseña (PR #13).
Lo que se decidió está en esos PR; no se cambia sin preguntar.

### Tareas

| Tarea | Estimación | Estado |
|---|---|---|
| Logo, paleta y letra del local | 4 h | Hecho (PR #4, #7, #8) |
| Encabezado en tres bloques con el papel del logo, login | 2 h | Hecho (PR #12, #13) |
| Revisar cada pantalla a 360 px de ancho (Inicio, Stock, Historial, Nueva venta, Ventas, detalle, Ventas por mes, Usuarias, Configuración, prendas) y arreglar lo que se rompa | 3 h | Hecho (rama `feature/HU-15-celular`) |
| Probar en Chrome (Android) y Safari (iPhone) | 1 h | Chrome hecho (a 360 px en la PC); falta Safari en el iPhone |

### Criterios de aceptación

- **CA-15.1** (RNF-11) La app muestra el logo del local en el encabezado y en el ingreso, con su paleta y su
  letra. *(Hecho.)*
- **CA-15.2** (RNF-03) Cada pantalla se usa en un celular de 360 px de ancho sin que la página se corra de
  costado; las tablas anchas se deslizan dentro de su recuadro.
- **CA-15.3** (RNF-03) El menú se puede usar en el celular con las pestañas nuevas (§3 J5).
- **CA-15.4** (RNF-04) Funciona en Chrome y Safari actuales.

---

## HU-16 · Importar las prendas y el stock de la planilla

> Como jefa, quiero que mis prendas y el stock actual de la planilla ya estén cargados al empezar (sin talle;
> los talles van con la mercadería nueva), para no cargar todo a mano.

**RF:** RF-15. **RNF:** RNF-08, RNF-09. **Estimación:** 6 h. **Depende de:** HU-03, HU-04 y las respuestas P2 a
P4 de la clienta.

### Tareas

| Tarea | Estimación | Estado |
|---|---|---|
| Migración `talle_sin_talle` y talle "Sin talle" en el seed; el alta de prendas no lo acepta | 1 h | Por hacer |
| Script `db:import`: lee el CSV, arma categorías, nombres, precios y stock, prueba sin guardar y `--apply` | 3 h | Por hacer |
| Pruebas con un CSV ficticio: filas salteadas, precios faltantes, código repetido, correrlo dos veces | 1 h | Por hacer |
| Correrlo en producción desde la PC de jazmin y revisar con la jefa | 1 h | Por hacer |

### Criterios de aceptación

- **CA-16.1** (RF-15) Las prendas de "CB - BASE DATOS GENERAL" con stock y con precio quedan cargadas con código, nombre, categoría,
  precios y costo (#16 a #20).
- Las prendas del grupo 12 (campera de paño) no se importan, aunque tengan stock; la prueba las lista.
- **CA-16.2** (RF-15) El stock de cada prenda queda en una variante "Sin talle", con su movimiento
  `INITIAL_LOAD` "Importado de la planilla" (#21). El stock total importado coincide con el de las
  filas que entraron.
- **CA-16.3** (#14) "Sin talle" se vende, se ajusta y se ve en Stock como cualquier talle, pero no se puede
  elegir al cargar una prenda o un talle nuevo.
- **CA-16.4** (#15) La prueba sin `--apply` no guarda nada y lista lo que se saltea y por qué.
- **CA-16.5** (#15, RNF-08) Con `--apply` entra todo o nada; correrlo dos veces no duplica prendas.
- **CA-16.6** Los datos reales no se suben al repo ni se usan en las pruebas.

---

## HU-17 · Consultar la planilla vieja "ROPA STOCK"

> Como jefa, quiero consultar la planilla vieja "ROPA STOCK", para no perder el historial.

**RF:** RF-16. **RNF:** RNF-13. **Estimación:** 2 h (era para la opción A; falta reestimar la B). **Depende de:** —

### Tareas (opción B, elegida por jazmin el 22/12)

| Tarea | Estimación | Estado |
|---|---|---|
| Backend: tabla `legacy_stock`, `GET /legacy-stock` y script `db:import-legacy`, con pruebas | — | Hecho |
| Frontend: tarjeta "Archivo de la planilla vieja" en Historial, solo jefa, con el texto, la búsqueda, el filtro de temporada y la tabla de la demo | — | Hecho |
| Revisar que la empleada no la ve en la pantalla | — | Hecho |
| Carga real de las dos hojas: primero sin `--apply`, después con `--apply` | — | Por hacer |

### Criterios de aceptación

- **CA-17.1** (RF-16) La jefa consulta la planilla "ROPA STOCK" (2022 a 2026) en modo lectura, sin que se
  mezcle con el stock nuevo.
- **CA-17.2** (RF-16) Solo la jefa la ve.
- **CA-17.3** (RNF-13) Los nombres de clientas que tiene la planilla no se copian a la app.

---

## 1. Fuera del Sprint 4

- **Prueba con ventas reales y capacitación:** HU-18 (Sprint 5).
- **Caja del turno** (efectivo inicial, retiros, cierre): HU-23 (etapa 2). Del "Caja del día" de la demo solo
  se toman las ventas del día y "Por forma de pago".
- **Seña y venta a cuenta en el historial de stock**: etapa 2 (HU-20 y HU-22). Los tipos "Seña" y "Venta a
  cuenta" del filtro de la demo no van.
- **Devolución de clienta como movimiento:** no hay; se anula la venta (#5).
- **Copia de seguridad diaria de la base** (RNF-10): tarea programada en GitHub Actions; no es de ninguna
  historia del Sprint 4. Queda anotada como arrastre técnico.
- **Lector de código de barras, tickets, posnet, ARCA:** fuera de alcance (plan 4.10).
- ~~Proveedor de la planilla~~: **cambió el 21/12/2026.** La clienta quiere guardar el proveedor de cada
  prenda (ver §5, HU-29). HU-16 lo importa de la columna PROVEEDOR cuando la fila lo tiene. Lo que sigue fuera
  de alcance son los pedidos, pagos y cuentas con proveedores.

---

## 2. Decisiones del sprint (propuestas)

**Ninguna está aprobada.** Las propone este documento porque el plan no las define; jazmin las aprueba o
cambia. **Excepción:** las #14 a #21 (HU-16) están aprobadas desde el 21/12/2026, igual que las #23 a #40 del
contrato. El detalle y el porqué están en el contrato, §8.

| # | Tema | Propuesta | Historia |
|---|---|---|---|
| 1 | Ingresos y ajustes | `POST /stock-movements`: tipo, motivo y de 1 a 50 variantes, en una transacción | HU-12 |
| 2 | Motivo | Obligatorio en los dos; la pantalla propone "Compra a proveedor" en el ingreso | HU-12 |
| 3 | Ajuste | Suma o resta; nunca deja el stock negativo | HU-12 |
| 4 | Dadas de baja | No se cargan movimientos a prendas o talles dados de baja | HU-12 |
| 5 | Devolución | No es un movimiento: se anula la venta | HU-12 |
| 6 | Historial | Todas ven todo, también lo dado de baja; 50 por página | HU-12 |
| 7 | Filtros del historial | Prenda, variante, tipo, local o Córdoba, fechas | HU-12 |
| 8 | Historial de ventas | Filtros nuevos en `GET /sales`, rango de hasta 366 días | HU-13 |
| 9 | Quién ve el historial de ventas | Todas (a confirmar, J3) | HU-13 |
| 10 | Resumen del día | `GET /sales/summary` para todas; anuladas aparte | HU-13 |
| 11 | Ventas por mes | `GET /sales/monthly`, solo jefa, con los datos de la demo (aprobada por jazmin en HU-14) | HU-14 |
| 12 | Medios en el mes | Cada medio por separado (no "tarjeta" junto) (aprobada por jazmin en HU-14) | HU-14 |
| 13 | Exportar | Excel (`.xlsx`) con `write-excel-file`, dos archivos (aprobada por jazmin en HU-13) | HU-13 |
| 14 | Talle de la planilla | "Sin talle", solo para la importación | HU-16 |
| 15 | Cómo se importa | Script con prueba y `--apply`, una transacción, no pisa lo que existe | HU-16 |
| 16 | Código | Tal cual, en mayúsculas; no se unifican formatos | HU-16 |
| 17 | Categoría | Por el grupo del código, con equivalencias que arma la jefa | HU-16 |
| 18 | Nombre | CATEGORIA + DESCRIPCION | HU-16 |
| 19 | Sin precio | No se importan; se listan | HU-16 |
| 20 | Precios | Tal cual; % calculado; tarjeta faltante con 35% | HU-16 |
| 21 | Stock | Variante "Sin talle" con `INITIAL_LOAD`; con 0 o vacío, la prenda no se importa (P3) | HU-16 |
| 22 | Planilla vieja | B: tabla en la app (elegida por jazmin el 22/12) | HU-17 |

### 2.1 Pantallas (propuestas)

Lo que la demo no resuelve o hay que cambiar de ella:

- **Menú:** pestañas nuevas "Historial" (todas) y "Ventas por mes" (solo jefa), en el orden de la demo: Inicio,
  Stock, Historial, Nueva venta, Ventas, Ventas por mes, Usuarios, Configuración.
- **Historial (HU-12):** como `id="v-historial"`. El filtro "Prenda" es un buscador por nombre o código (no un
  desplegable: son unas 660 prendas). "Tipo": Ingreso, Ajuste, Venta, Anulación, Carga inicial (sin "Venta a
  cuenta", "Seña" ni "Devolución"). "Movimiento" del formulario: "Ingreso de mercadería (suma)", "Ajuste por
  conteo (resta)" y "Ajuste por conteo (suma)". El formulario permite sumar varios talles de la misma prenda
  antes de guardar.
- **Ventas (HU-13):** la lista "Ventas de hoy" del Sprint 3 suma filtros (Desde, Hasta, Vendedora, Medio, Local o
  Córdoba, Estado) y arriba la tarjeta "Por forma de pago" de `id="v-caja"` (total cobrado, cantidad y barras
  por medio), sin la caja. El filtro Vendedora solo lo ve la jefa (usa `GET /users`, que es de la jefa).
  "Exportar ventas" exporta el rango filtrado.
- **Stock (HU-13):** botón "Exportar prendas y stock", solo jefa.
- **Ventas por mes (HU-14):** como `id="v-meses"`, con un selector de año. La nota "Para tener en cuenta" de la
  demo no va (habla de ventas a cuenta y señas, que son de la etapa 2).

---

## 3. Preguntas abiertas

### 3.1 Para jazmin

| # | Pregunta | Propuesta |
|---|---|---|
| J1 | ¿Aprobás las decisiones #1 a #21 y las pantallas de 2.1? | — |
| J2 | El Sprint 3 terminó el 17/12. ¿El Sprint 4 arranca ya o el 25/12? | Arrancar ya |
| J3 | ¿La empleada ve el historial de ventas con filtros? | Sí, como hoy ve cualquier día |
| J4 | Planilla vieja: ¿A (enlace) o B (tabla en la app)? | A. **Respondida por jazmin (22/12/2026): B** |
| J5 | Con 8 pestañas, ¿el menú del celular sigue siendo la barra que se desliza? | Sí. **Respondida por jazmin (20/12/2026): se deja la barra que se desliza** |
| J6 | ¿Se borra la rama `feature/HU-25-importar-planilla`? | Sí, al terminar HU-16 |

### 3.2 Para la clienta

| # | Pregunta | Historia |
|---|---|---|
| P1 | ¿Ventas por mes con los meses de la planilla, o solo desde la app? | HU-14. **Respondida:** también quiere los meses anteriores; va aparte, en HU-31 |
| P2 | Nombre de la categoría de cada grupo de código | HU-16. **Respondida:** lista confirmada en `docs/PREGUNTAS_CLIENTA.md`. La columna CATEGORIA de la planilla va al nombre (#18). El 105-05 lo corrige la clienta en la planilla y avisa |
| P3 | ¿Se importan las 208 prendas con stock 0? | HU-16. **Respondida:** no se importan (#21) |
| P4 | ¿Completa los precios de las 23 prendas que no tienen antes de importar? | HU-16. Las que no tengan precio el día de la importación se omiten y se listan (#19). CB104-01 (ofertas) no lleva precio tarjeta: es "solo contado" (HU-29) |
| P5 | Ofertas "solo contado": ¿se pueden pagar también con débito o transferencia? | HU-29. **Respondida (21/12):** no, solo efectivo o QR. **Cambió el 23/12:** sí, también débito y transferencia |
| P6 | CB104-01: ¿por qué tiene promo $3.500? | HU-29. **Respondida (21/12):** es 2 por $7.000; una sola sale $4.000. Lo que salen 3 o más lo configura la jefa en la app |

---

## 4. Requisitos por operación (para programar de a uno)

Igual que en los sprints 2 y 3: cada historia partida en operaciones chicas, con el RF del plan y un sufijo
cuando un RF tiene más de una. Se pide de a una:

```text
/historia HU-12 backend RF-13
```

**Orden sugerido:** el de la tabla, de arriba hacia abajo.

### 4.1 Resumen

| ID | Operación | Historia | Endpoint | Quién | Contrato | CA | Decisiones |
|---|---|---|---|---|---|---|---|
| RF-13 | Registrar ingreso o ajuste | HU-12 | `POST /stock-movements` | Jefa | §3.1 | CA-12.1 a 12.4, 12.6, 12.7 | #1 a #5 |
| RF-14 | Consultar historial de stock | HU-12 | `GET /stock-movements` | Todas | §3.2 | CA-12.5, 12.8 | #6, #7 |
| RF-27 | Historial de ventas con filtros | HU-13 | `GET /sales` | Todas (J3) | §3.3 | CA-13.1, 13.7 | #8, #9 |
| RF-39 | Resumen del día | HU-13 | `GET /sales/summary` | Todas | §3.4 | CA-13.2, 13.3, 13.6 | #10 |
| RF-41 | Exportar prendas, stock y ventas | HU-13 | `GET /exports/*.xlsx` | Jefa | §3.6 | CA-13.4, 13.5, 13.7 | #13 |
| RF-40 | Ventas por mes | HU-14 | `GET /sales/monthly` | Jefa | §3.5 | CA-14.1 a 14.4 | #11, #12, P1 |
| RF-15.1 | Talle "Sin talle" | HU-16 | migración, `GET /sizes`, alta de variantes | Jefa | §3.7, §6 | CA-16.3 | #14 |
| RF-15 | Importar la planilla | HU-16 | script `db:import` | jazmin | §3.8 | CA-16.1, 16.2, 16.4 a 16.6 | #15 a #21, P2 a P4 |
| RF-16 | Planilla vieja | HU-17 | `GET /legacy-stock`, script `db:import-legacy` | Jefa | §3.9 | CA-17.1 a 17.3 | #22 |
| RNF-03 | Uso en el celular | HU-15 | — | Todas | — | CA-15.2 a 15.4 | J5 |

### 4.2 Detalle

Para cada operación: qué hace, reglas que más se olvidan y la pantalla (frontend).

**RF-13 · Ingreso o ajuste.** Solo jefa (`@Roles(UserRole.OWNER)`). Validar tipo, motivo y líneas; bloquear
las variantes en orden de `id`; calcular el stock nuevo y cortar con 409 `INSUFFICIENT_STOCK` si alguna queda
negativa; en la misma transacción, `stock` nuevo y un `StockMovement` por línea (`RESTOCK` o `ADJUSTMENT`,
cantidad con signo, `stockAfter`, motivo, usuaria). *Pantalla:* "Cargar mercadería o ajustar" de la demo, a
la derecha del historial: Movimiento, Prenda (buscador), Talle (los activos de la prenda, con cuántas quedan),
Cantidad, Motivo y "Guardar movimiento". Aviso: "Guardado: +3 {prenda} ({talle})." La empleada ve el cartel
de la demo ("Solo la jefa carga ingresos…" sin "devoluciones").

**RF-14 · Historial de stock.** `GET /stock-movements` con filtros y paginado, para todas, con lo dado de baja.
El canal sale de la venta del movimiento. *Pantalla:* tabla Fecha, Prenda (con talle y color), Movimiento,
Cant. (+ verde, − rojo como la demo), Quién, Motivo. Desde la venta (`SALE`/`SALE_VOID`) se puede abrir el
detalle de la venta. Vacío: "No hay movimientos con esos filtros."

**RF-27 · Historial de ventas.** Ampliar el `ListSalesQuery` del Sprint 3 sin romper `date`. `method` filtra
ventas que tengan un pago con ese medio. *Pantalla:* filtros arriba de la lista "Ventas"; el título cambia de
"Ventas de hoy" al rango elegido.

**RF-39 · Resumen del día.** Sumar por los pagos (`sale_payments.amount`) de ventas `COMPLETED` del día;
anuladas aparte. Fecha en hora de Argentina. *Pantalla:* tarjeta "Por forma de pago" de la demo (total cobrado,
ventas, barras por medio), arriba de la lista cuando el filtro es un solo día.

**RF-41 · Exportar.** Dos endpoints que bajan un Excel (`.xlsx`), solo jefa, con montos como número y fechas
como fecha de Excel (§3.6). Usa la dependencia `write-excel-file` (#13). *Pantalla:* "Exportar prendas y stock" en Stock y "Exportar ventas" en Ventas, solo jefa; bajan el
archivo.

**RF-40 · Ventas por mes.** Agrupar por mes en hora de Argentina, sin anuladas; ticket promedio y variación los
calcula el backend. *Pantalla:* demo `id="v-meses"`: barras por mes, KPIs del mes elegido (Vendido en …,
Ventas, Ticket promedio, Contra el mes anterior), barras por forma de pago y "Ventas de Córdoba" aparte. La
empleada no ve la pestaña.

**RF-15.1 · Talle "Sin talle".** Migración nueva con `ADD VALUE 'UNASSIGNED'` e `INSERT` del talle; el seed
también lo crea. El alta de prenda y de variante responde 400 `UNASSIGNED_SIZE_NOT_ALLOWED` con ese talle y
el formulario no lo muestra.

**RF-15 · Importar la planilla.** `backend/prisma/import-planilla.ts` y el script `db:import` en
`backend/package.json`. Lee el CSV con `csv-parse` (devDependency). Reglas de cada columna en el contrato, §3.8 y §8 #16 a #21 y #34 a #39.
Los CSV reales quedan fuera del repo; las pruebas usan uno ficticio en `backend/test/`. Antes de `--apply` en
producción, jazmin revisa la salida de la prueba con la jefa.

**RF-16 · Planilla vieja.** Opción B: tarjeta "Archivo de la planilla vieja" de la demo, con su texto, la búsqueda
por artículo, el filtro de temporada y la tabla; solo jefa. Los datos salen de `GET /legacy-stock` y se cargan una
vez con `db:import-legacy` (contrato §3.9).

**RNF-03 · Celular.** Recorrer cada pantalla a 360 px y en Safari; arreglar lo que se corra. No cambiar colores,
letra ni encabezado (decididos en los PR #4 a #13).

---

## 5. HU-29 · Proveedor y prendas "solo contado" (agregada el 21/12/2026)

**RF:** RF-07, RF-11, RF-18. **Estimación:** 4 h. **Prioridad:** 1. **Conviene antes de HU-16**, para que la
importación ya traiga el proveedor. Sale de las respuestas de la clienta del 21/12 (Plan v0.6).

> Como jefa, quiero guardar el proveedor de cada prenda y filtrar el stock por proveedor, para saber a quién
> volver a comprarle; y marcar ofertas como "solo contado", para que no se vendan con crédito, seña, a cuenta ni a prueba.

**Cambios al modelo (aprobados por jazmin el 21/12/2026):** ver `docs/modelo-de-datos.md`, sección
"Proveedor y solo contado (HU-29)". **Contrato (aprobado):** [`API_CONTRACT_SPRINT_4.md`](API_CONTRACT_SPRINT_4.md), §3.10 y
decisiones #23 a #30 (hecho, PR #35), y **§3.11, #32 y #33 (falta)**: solo efectivo o QR, y precios por cantidad.

**Criterios de aceptación:**

- **CA-29.1** La jefa carga o cambia el proveedor al dar de alta o editar una prenda; es opcional.
- **CA-29.2** En Stock se puede filtrar por proveedor (y "Sin proveedor"). La empleada también lo ve.
- **CA-29.3** La jefa marca una prenda como "solo contado": no tiene precio tarjeta ni recargo.
- **CA-29.4** Una venta con alguna prenda "solo contado" se paga en efectivo, QR, débito, transferencia o una
  mezcla de ellos (cambio del 23/12, contrato §8 #41). Crédito, solo o en pago mixto, se rechaza (`CASH_ONLY_ITEM`, 400), y la
  pantalla no lo ofrece. Tampoco se puede señar, anotar a cuenta ni dar a prueba.
- **CA-29.5** La jefa configura en cada prenda, si quiere, cuánto se cobra **en total** por llevar 2, 3 o más
  unidades, y puede agregar, cambiar o quitar cantidades. Sin nada cargado, todo sigue como hoy. Las
  empleadas no lo editan: la venta lo aplica sola y muestra el total antes de cobrar.
- **CA-29.6** Ejemplo, CB104-01 (efectivo $4.000, 2 por $7.000): 1 unidad, $4.000; 2, $7.000, aunque sean de
  distinto talle o color; 3, lo que la jefa haya cargado para 3. Si no cargó 3, se cobra 2 por $7.000 más
  una a $4.000 ($11.000).
- **CA-29.7** Con crédito no se aplican los precios por cantidad: va el precio tarjeta, como con la promo.
- Al importar (HU-16), CB104-01 trae promo $3.500 de la planilla: entra sin promo, para que una sola no se cobre
  $3.500. El 2 por $7.000 lo carga la jefa en la app.
- La estimación de 4 h es anterior a los precios por cantidad: reestimar antes de empezar.

---

## 6. HU-30 · Separar "Cargar mercadería" del "Historial de stock"

**Como** jefa, **quiero** una pantalla solo para cargar mercadería y otra aparte para ver el historial,
**para** no mezclar la carga con la consulta y que cada una vea solo lo que le corresponde.

- Requisitos: RF-13 (cargar ingresos y ajustes, solo jefa) y RF-14 (historial de movimientos).
- Estimación: 2 h.
- Capas: frontend (el backend no cambia).

### Cómo está hoy

`/mercaderia` (`StockMovementsPage.tsx`) junta dos cosas en una sola pantalla:
- **Historial** (filtros + `MovementsTable`): lo ven las dos.
- **Formulario** `MovementForm`: la jefa lo ve; a la empleada le aparece un cartel "Solo la jefa carga ingresos y ajustes".

El backend ya está bien para la carga: `POST /stock-movements` tiene `@Roles(OWNER)`. El `GET` no tiene `@Roles`, así que lo ven las dos.

### Decisión (jazmin, 20/12)

Opción A: **Cargar mercadería** solo la jefa; **Historial** lo ven la jefa y las empleadas, como dijo María el 10/12. RF-14 y la tabla 4.9 no cambian.

### Qué hay que hacer

#### Frontend
1. Partir `StockMovementsPage` en dos páginas dentro de `features/stock-movements/`:
   - `LoadStockPage.tsx` → ruta `/mercaderia`, título "Cargar mercadería". Solo `MovementForm` (ocupa el ancho normal de formulario, no el ancho grande).
   - `StockHistoryPage.tsx` → ruta `/historial`, título "Historial de stock". Filtros + tabla + "Ver más" (lo que hoy está en la columna izquierda). Sin el cartel de "Solo la jefa…".
2. `router.tsx`: `/mercaderia` envuelto en `<RequireSession roles={['OWNER']}>`. `/historial` sin `roles` (lo ven las dos).
3. `AppLayout.tsx`, `MENU`:
   - `{ to: '/mercaderia', label: 'Cargar mercadería', roles: ['OWNER'] }`
   - `{ to: '/historial', label: 'Historial', roles: ['OWNER', 'EMPLOYEE'] }`
   - En `wide`, cambiar `'/mercaderia'` por `'/historial'` (la tabla necesita ancho; el formulario no).
4. Después de guardar una carga, el mensaje de éxito del formulario suma un link "Ver en el historial" que lleva a `/historial`.
5. Borrar `StockMovementsPage.tsx` y el cartel de la empleada.

### Criterios de aceptación

- **CA-30.1** La jefa ve en el menú "Cargar mercadería" e "Historial", y cada una abre su pantalla.
- **CA-30.2** La empleada no ve "Cargar mercadería" en el menú y, si entra a `/mercaderia` escribiendo la dirección, no puede cargar nada (la manda al inicio, como pasa hoy con `/usuarios`).
- **CA-30.3** Al guardar una carga, el stock se actualiza igual que hoy y aparece "Ver en el historial".
- **CA-30.4** La empleada ve "Historial" con los mismos filtros que la jefa.
- **CA-30.5** En el celular, las dos pantallas se usan sin scroll horizontal (como HU-15).

### Fuera de esta historia

- Que la empleada vea solo sus propios movimientos o solo los del día o que el historial sea solo de la jefa: habría que acordarlo con María.
