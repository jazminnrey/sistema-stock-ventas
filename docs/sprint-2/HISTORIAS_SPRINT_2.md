# Historias del Sprint 2

**Objetivo del sprint:** que la jefa cargue sus prendas con talles, colores y precios, y que todas vean el
stock por talle con filtros, búsqueda y aviso de poco stock.

**Fuentes:** Seguimiento de proyecto (Sprint 2) y Plan v0.4 (RF-07 a RF-12, RF-17, RF-19, RF-20, tabla 4.9,
RNF-02, RNF-03, RNF-07 a RNF-09). Copias en [`../backlog.md`](../backlog.md) y
[`../requerimientos.md`](../requerimientos.md). Contrato de API: [`API_CONTRACT_SPRINT_2.md`](API_CONTRACT_SPRINT_2.md).
Prototipo de las pantallas: [`../prototipo/demo.html`](../prototipo/demo.html) (pestaña "Stock").

> Los criterios de aceptación (CA) salen del texto de los RF. Lo que el plan no definía se decidió el
> 12/12/2026 (sección 2) y está en el contrato, §8. Lo que sigue abierto está en la sección 3.

**Jira:** CB Sprint 2 (11/12 al 18/12/2026). HU-03 = CB-5, HU-04 = CB-6, HU-05 = CB-7, HU-06 = CB-8.

---

## 0. Asignaciones

| Historia | Capa | Responsable | Rama | Carpeta | Estado |
|---|---|---|---|---|---|
| HU-03 | backend | jazmin | `feature/HU-03-prendas` | `backend/src/products/`, `backend/src/catalog/` | Hecho |
| HU-03 | frontend | jazmin | `feature/HU-03-prendas` | `frontend/src/features/products/` | Hecho |
| HU-04 | backend | jazmin | `feature/HU-04-precios` | `backend/src/products/`, `backend/src/settings/` | Hecho |
| HU-04 | frontend | jazmin | `feature/HU-04-precios` | `frontend/src/features/products/`, `frontend/src/features/settings/` | Hecho |
| HU-05 | backend | jazmin | `feature/HU-05-stock` | `backend/src/products/` | Hecho |
| HU-05 | frontend | jazmin | `feature/HU-05-stock` | `frontend/src/features/stock/` | Hecho |
| HU-06 | backend y frontend | jazmin | `feature/HU-06-poco-stock` | `backend/src/products/`, `frontend/src/features/stock/` | Por hacer |

Orden sugerido: HU-03 → HU-04 → HU-05 → HU-06 (cada una usa lo de la anterior).

**Arrastre del Sprint 1:** la publicación de HU-01 quedó hecha el 12/12/2026 (Neon, Render y Vercel; guía en
[`../PUBLICAR.md`](../PUBLICAR.md)). Cada merge a `main` se publica solo.

---

## HU-03 · Alta, edición y baja de prendas con talles y colores

> Como jefa, quiero dar de alta, editar y dar de baja prendas con sus talles y colores, para tener el
> catálogo al día.

**RF:** RF-07 a RF-10. **RNF:** RNF-07, RNF-08, RNF-09. **Estimación:** 8 h. **Depende de:** HU-01 (tablas
`products`, `product_variants`, `sizes`, `categories`), HU-02 (roles).

### Tareas

| Tarea | Estimación | Estado |
|---|---|---|
| Backend: listar talles y categorías, y crear categorías (jefa) | 1 h | Hecho |
| Backend: alta, edición, baja y reactivación de prendas | 2 h | Hecho |
| Backend: variantes por talle y color, con stock inicial y su movimiento `INITIAL_LOAD` | 2 h | Hecho |
| Frontend: formulario de prenda con sus talles y colores (solo jefa) | 2 h | Hecho |
| Pruebas e2e: prendas, variantes y permisos por rol | 1 h | Hecho |

### Criterios de aceptación

- **CA-03.1** (RF-07) La jefa da de alta una prenda con código, nombre, categoría, costo, precio efectivo,
  precio tarjeta y precio promo (opcional).
- **CA-03.2** (RF-07) El código es único: dos prendas no pueden tener el mismo. Puede ser el código de barras
  que ya tiene la prenda.
- **CA-03.3** (RF-08) La jefa modifica los datos de una prenda.
- **CA-03.4** (RF-09) La jefa da de baja una prenda (baja lógica): deja de aparecer para vender y en el stock
  de las empleadas, y su historial se conserva. Se puede reactivar.
- **CA-03.5** (RF-10) La jefa define las variantes de la prenda (talle y color) con su cantidad en stock. Los
  talles son letras (XS a XXXL), números (34 a 60) o talle único.
- **CA-03.6** (RF-10) No hay dos variantes iguales (misma prenda, talle y color).
- **CA-03.7** (RNF-09) Cada variante creada con stock mayor que 0 deja un movimiento `INITIAL_LOAD` con la
  usuaria y la fecha, en la misma transacción.
- **CA-03.8** (RNF-08) El stock de una variante nunca queda negativo.
- **CA-03.9** (tabla 4.9, RNF-07) Una empleada no puede crear, editar ni dar de baja prendas: el servidor
  responde 403.

---

## HU-04 · Costo, precios y recargo de tarjeta

> Como jefa, quiero cargar costo, precio efectivo, tarjeta y promo, y cambiar el recargo de tarjeta (35% por
> defecto), para manejar mis precios. Las empleadas no ven el costo.

**RF:** RF-17, RF-19, RF-20. **RNF:** RNF-09. **Estimación:** 4 h. **Depende de:** HU-03.

### Tareas

| Tarea | Estimación | Estado |
|---|---|---|
| Backend: precios con recargo por prenda y su historial (`product_price_history`) | 1,5 h | Hecho |
| Backend: recargo por defecto en la configuración del local (solo jefa) | 0,5 h | Hecho |
| Frontend: campos de precios con el precio tarjeta calculado, ocultos para empleadas | 1,5 h | Hecho |
| Pruebas: una empleada nunca recibe el costo ni el % de recargo | 0,5 h | Hecho |

### Criterios de aceptación

- **CA-04.1** (RF-17) El recargo de tarjeta por defecto es 35% y la jefa lo puede cambiar.
- **CA-04.2** (RF-17) Al cargar o editar una prenda, la jefa puede usar otro % para esa carga (por ejemplo,
  28%). Se guarda en la prenda.
- **CA-04.3** (dicho por la clienta, 10/12/2026) La jefa puede editar costo, promo, efectivo, tarjeta y el %.
- **CA-04.8** (decisión #9, 12/12/2026) El precio tarjeta se calcula sobre el precio efectivo, aunque la prenda
  tenga promo. Cargar o cambiar la promo no cambia el precio tarjeta.
- **CA-04.7** (decisión #7, 12/12/2026) El costo es opcional: una prenda se guarda sin costo, y el formulario
  siempre muestra el campo para cargarlo o borrarlo.
- **CA-04.4** (RF-19) El costo y el % de recargo los ve solo la jefa: la API no se los manda a una empleada.
- **CA-04.5** (RNF-09) Cada cambio de precios (costo, efectivo, tarjeta, promo o %) guarda una fila en el
  historial con quién y cuándo; ese historial no se edita ni se borra.
- **CA-04.6** (RF-20) Cambiar un precio no cambia nada ya guardado. (Las ventas llegan en el Sprint 3; acá
  alcanza con que el precio viejo quede en el historial.)

---

## HU-05 · Ver stock por talle con filtros y búsqueda

> Como empleada, quiero ver el stock por talle con filtros y búsqueda, para responderle rápido a una clienta.

**RF:** RF-11. **RNF:** RNF-02, RNF-03. **Estimación:** 6 h. **Depende de:** HU-03.

### Tareas

| Tarea | Estimación | Estado |
|---|---|---|
| Backend: listado de prendas con stock por variante, filtros, búsqueda y paginado | 2,5 h | Hecho |
| Frontend: pantalla de stock por talle en tabla (diseño en `docs/prototipo/STOCK_TABLA.md`) | 3 h | Hecho |
| Pruebas de filtros, búsqueda y de lo que ve cada rol | 0,5 h | Hecho |

### Criterios de aceptación

- **CA-05.1** (RF-11) Todas las usuarias (jefa y empleadas) consultan el stock por prenda, talle y color.
- **CA-05.2** (RF-11) Se filtra por categoría, talle y color.
- **CA-05.3** (RF-11) Se busca por nombre o por código.
- **CA-05.4** (RNF-02) La consulta responde en 3 segundos o menos con todo el catálogo cargado (unas 660
  prendas hoy).
- **CA-05.5** (RNF-03) La pantalla se usa bien en el celular.
- **CA-05.6** (RF-19) La empleada ve precio efectivo, tarjeta y promo, pero no el costo ni el %.

---

## HU-06 · Prendas con poco stock o agotadas

> Como jefa, quiero ver qué prendas tienen poco stock o están agotadas, para reponer a tiempo.

**RF:** RF-12. **Estimación:** 2 h. **Depende de:** HU-05.

### Tareas

| Tarea | Estimación | Estado |
|---|---|---|
| Backend: filtro de poco stock y agotadas según el mínimo del local | 0,5 h | Por hacer |
| Backend: la jefa cambia el mínimo en la configuración | 0,5 h | Por hacer |
| Frontend: marca y filtro de poco stock y agotadas en la pantalla de stock (cómo se ven: `docs/prototipo/STOCK_TABLA.md`) | 1 h | Por hacer |

### Criterios de aceptación

- **CA-06.1** (RF-12) El sistema señala las variantes agotadas (stock 0).
- **CA-06.2** (RF-12) El sistema señala las variantes con stock por debajo del mínimo (hoy 2, en
  `store_settings`).
- **CA-06.3** (RF-12) Se puede listar solo lo que tiene poco stock o está agotado.

---

## 1. Fuera del Sprint 2

- **Cambiar el stock de una variante que ya existe** (ingresos y ajustes con motivo): es HU-12 (Sprint 4,
  RF-13 y RF-14). En este sprint el stock solo se carga al crear la variante.
- **Ver el historial de movimientos de stock** en pantalla: HU-12.
- **Importar las prendas de la planilla** "CB - BASE DATOS GENERAL": HU-16 (Sprint 4). El borrador está en la
  rama `feature/HU-25-importar-planilla`, en pausa hasta que la clienta responda lo del talle.
- **Ventas y precio según medio de pago:** Sprint 3.
- **Lector de código de barras:** fuera de alcance (plan 4.10); la búsqueda por código ya sirve para sumarlo
  después.

---

## 2. Decisiones tomadas (12/12/2026)

Las aprobó jazmin. El detalle está en el contrato, §8.

| # | Tema | Decisión | Historia |
|---|---|---|---|
| 1 | Código de la prenda | Se guarda sin espacios en los bordes y en mayúsculas, y es único sin importar mayúsculas | HU-03 |
| 2 | Categorías | La jefa las crea desde el formulario de prenda (nombre único). Editarlas o borrarlas queda para más adelante | HU-03 |
| 3 | Stock al crear | El stock de cada variante se carga solo al crearla; después se cambia con ingresos y ajustes (HU-12) | HU-03 |
| 4 | Talle y color | Una variante no cambia de talle ni de color: se da de baja y se crea otra | HU-03 |
| 5 | Baja de variante | Solo si su stock es 0 | HU-03 |
| 6 | Color | Texto libre, opcional, hasta 30 caracteres; se compara sin mayúsculas | HU-03 |
| 7 | Costo | Opcional: si una prenda no tiene costo es porque no lo tiene, pero el formulario siempre muestra el campo | HU-04 |
| 8 | Precio tarjeta | Si la jefa no lo escribe, se calcula: efectivo × (1 + % / 100), redondeado a $10. Si lo escribe, se guarda el que escribió | HU-04 |
| 9 | Promo y tarjeta | El precio tarjeta se calcula sobre el efectivo, nunca sobre la promo | HU-04 |
| 10 | Promo | Opcional y mayor que 0; el monto lo decide la jefa, sin tope respecto del efectivo (cambiado el 12/12/2026) | HU-04 |
| 11 | Montos en la API | Números (no strings), con hasta 2 decimales | HU-03, HU-04 |
| 12 | Listado de stock | Paginado de 30 (hasta 100), ordenado por nombre; muestra solo las variantes que cumplen los filtros | HU-05 |
| 13 | Búsqueda | Contiene el texto, sin importar mayúsculas, en nombre o código. Los acentos cuentan ("pantalon" no encuentra "pantalón") | HU-05 |
| 14 | Prendas dadas de baja | La empleada nunca las ve; la jefa las ve si lo pide con un filtro | HU-03, HU-05 |
| 15 | Poco stock | Stock mayor que 0 y menor o igual al mínimo (con mínimo 2: quedan 1 o 2) | HU-06 |
| 17 | Variante dada de baja que se vuelve a crear | Se reactiva la misma, con el stock nuevo (y su movimiento `INITIAL_LOAD`) | HU-03 |

---

## 3. Pendientes

| # | Tema | Estado | Historia |
|---|---|---|---|
| 16 | Talle "Sin asignar" | Fuera de este sprint: depende de lo que responda la clienta sobre el talle de la planilla | HU-16 |

---

## 4. Requisitos por operación (para programar de a uno)

Cada historia está partida en operaciones chicas, una por cosa que hace la usuaria (alta, edición, baja,
consulta…). Cada operación lleva el RF del plan; cuando un RF tiene más de una operación, va con un sufijo
(`RF-10.1`, `RF-10.2`). Se pide de a una:

```text
/historia HU-03 backend RF-09
```

Para cada una: el endpoint y sus reglas están en el contrato (sección indicada), los criterios son los CA de la
historia y las decisiones son las de la sección 2. **Orden sugerido:** el de la tabla, de arriba hacia abajo.

### 4.1 Resumen

| ID | Operación | Historia | Endpoint | Quién | Contrato | CA | Decisiones |
|---|---|---|---|---|---|---|---|
| RF-10.0 | Listar talles | HU-03 | `GET /sizes` | Todas | §3.1 | CA-03.5 | — |
| RF-07.1 | Listar categorías | HU-03 | `GET /categories` | Todas | §3.2.1 | — | — |
| RF-07.2 | Crear categoría | HU-03 | `POST /categories` | Jefa | §3.2.2 | — | #2 |
| RF-07 | Registrar prenda (con sus talles y colores) | HU-03 | `POST /products` | Jefa | §3.3.3 | CA-03.1, 03.2, 03.5 a 03.9 | #1, #3, #6, #7 a #11 |
| RF-11.1 | Ver una prenda | HU-03 | `GET /products/:id` | Todas | §3.3.2 | CA-04.4 | #14 |
| RF-08 | Editar prenda | HU-03 | `PATCH /products/:id` | Jefa | §3.3.4 | CA-03.3, 03.9 | #1, #4, #7 a #11 |
| RF-09 | Dar de baja prenda | HU-03 | `DELETE /products/:id` | Jefa | §3.3.5 | CA-03.4, 03.9 | #14 |
| RF-09.1 | Reactivar prenda | HU-03 | `POST /products/:id/reactivate` | Jefa | §3.3.6 | CA-03.4 | — |
| RF-10.1 | Agregar talle y color a una prenda | HU-03 | `POST /products/:id/variants` | Jefa | §3.4.1 | CA-03.5 a 03.8 | #3, #4, #6, #17 |
| RF-10.2 | Dar de baja talle y color | HU-03 | `DELETE /products/:id/variants/:variantId` | Jefa | §3.4.2 | CA-03.9 | #5 |
| RF-17 | Configurar el recargo por defecto | HU-04 | `GET` y `PATCH /settings` | Jefa | §3.6 | CA-04.1 | — |
| RF-17.1 | Recargo por prenda y cálculo del precio tarjeta | HU-04 | dentro de `POST` y `PATCH /products` | Jefa | §3.3.3, §3.3.4 | CA-04.2, 04.3, 04.7, 04.8 | #7, #8, #9, #10 |
| RF-19 | Ocultar costo y % a las empleadas | HU-04 | todos los `GET /products` | Todas | §2, §4 | CA-04.4, 05.6 | — |
| RF-20 | Historial de precios | HU-04 | se graba en `POST`/`PATCH /products`; se lee en `GET /products/:id/price-history` | Jefa | §3.3.4, §3.5 | CA-04.5, 04.6 | — |
| RF-11 | Consultar stock con filtros y búsqueda | HU-05 | `GET /products` | Todas | §3.3.1 | CA-05.1 a 05.6 | #11 a #14 |
| RF-11 | Colores para el filtro de color | HU-05 | `GET /products/colors` | Todas | §3.3.7 | CA-05.2 | #6, #19 |
| RF-12 | Señalar poco stock y agotadas | HU-06 | `status` de cada variante y filtro `stockStatus` en `GET /products` | Todas | §3.3.1 | CA-06.1 a 06.3 | #15 |
| RF-12.1 | Configurar el mínimo de stock | HU-06 | `PATCH /settings` | Jefa | §3.6.2 | CA-06.2 | — |

### 4.2 Detalle

Para cada operación: qué hace, reglas que más se olvidan y la pantalla (frontend).

**RF-10.0 · Listar talles.** Devuelve los talles del seed ordenados por `sortOrder` (Único, XS a XXXL, 34 a 60).
No se crean ni se editan desde la app. *Pantalla:* el selector de talle del formulario de prenda y del filtro
de stock.

**RF-07.1 · Listar categorías.** Solo las activas, por nombre. *Pantalla:* selector del formulario y filtro de
stock.

**RF-07.2 · Crear categoría.** Nombre de 1 a 40, único sin importar mayúsculas (409 `CATEGORY_NAME_TAKEN`).
Editar o borrar categorías no entra (#2). *Pantalla:* opción "Nueva categoría" dentro del selector del
formulario de prenda.

**RF-07 · Registrar prenda.** Código, nombre, categoría, costo (opcional, #7), efectivo, % (si falta, el por
defecto), tarjeta (si falta, efectivo × (1 + %) redondeado a $10, nunca sobre la promo: #8 y #9), promo
(opcional, el monto que quiera la jefa: #10) y sus talles y colores con stock inicial. Todo en **una transacción**:
prenda, variantes, un `INITIAL_LOAD` por variante con stock > 0 y la primera fila del historial de precios.
Código en mayúsculas y único (#1); dos variantes iguales en el pedido: 400 `DUPLICATE_VARIANT`. *Pantalla:*
formulario de prenda (solo jefa), con el campo de costo siempre visible y una lista de talle + color + cantidad.

**RF-11.1 · Ver una prenda.** La prenda con todas sus variantes. A la empleada: sin costo ni % (RF-19) y 404 si
está dada de baja (#14). *Pantalla:* se usa para abrir el formulario de edición.

**RF-08 · Editar prenda.** Cambia datos y precios, **no** variantes ni stock. Si cambia efectivo o % y no
viene la tarjeta, la recalcula; cambiar solo la promo no la recalcula (#9). Si cambia algún precio, el costo o
el %, agrega una fila al historial (RF-20) en la misma transacción. `cost: null` borra el costo. *Pantalla:*
el mismo formulario de prenda, con los datos cargados.

**RF-09 · Dar de baja prenda.** `active = false`. No toca variantes, stock ni historial. Deja de verse para
las empleadas (#14). Responde 204, aunque ya estuviera dada de baja. *Pantalla:* botón "Dar de baja" con
confirmación.

**RF-09.1 · Reactivar prenda.** `active = true`. *Pantalla:* la jefa ve las dadas de baja con el filtro
`includeInactive` y tiene un botón "Reactivar".

**RF-10.1 · Agregar talle y color.** Crea la variante con su stock inicial y su `INITIAL_LOAD` si stock > 0.
Si ya existe **activa** con ese talle y color: 409 `VARIANT_EXISTS`. Si existe **dada de baja**, se reactiva la
misma con el stock nuevo (#17). Talle y color no se cambian después (#4); el stock tampoco, eso es HU-12 (#3).
Color opcional, hasta 30, sin importar mayúsculas (#6). *Pantalla:* "Agregar talle" dentro de la prenda.

**RF-10.2 · Dar de baja talle y color.** Solo con stock 0; si no, 400 `VARIANT_HAS_STOCK` (#5). *Pantalla:*
botón en cada talle de la prenda (solo jefa).

**RF-17 · Configurar el recargo por defecto.** `defaultCardSurchargePct` de 0 a 200 (hoy 35). Cambiarlo **no**
recalcula las prendas que ya existen: se usa en las próximas cargas. *Pantalla:* configuración del local
(solo jefa).

**RF-17.1 · Recargo por prenda y precio tarjeta.** Cada prenda guarda su propio % (por ejemplo 28% en una
carga). El precio tarjeta se calcula sobre el efectivo y se redondea a $10, pero la jefa lo puede escribir a
mano y se respeta (#8, #9). *Pantalla:* en el formulario de prenda, al escribir efectivo o %, se muestra el
precio tarjeta calculado y se puede pisar.

**RF-19 · Ocultar costo y % a las empleadas.** En toda respuesta a una empleada, las claves `cost` y
`cardSurchargePct` **no existen** (no van en `null`). No alcanza con esconderlas en pantalla. *Pruebas:* una
e2e por cada `GET` de prendas con usuaria empleada.

**RF-20 · Historial de precios.** Cada alta y cada cambio de precios, costo o % graba una fila con quién y
cuándo; no se edita ni se borra (trigger). La jefa la consulta, la más nueva primero. *Pantalla:* "Ver
historial de precios" en la prenda (solo jefa).

**RF-11 · Consultar stock.** Filtros por categoría, talle, color y búsqueda por nombre o código (contiene, sin
mayúsculas, con acentos: #13). Paginado de 30, hasta 100, por nombre (#12). Si se filtra por talle, color o
estado, vienen solo esas variantes. La empleada no ve lo dado de baja (#14). Responde en 3 segundos o menos
(RNF-02). *Pantalla:* la pestaña "Stock" del prototipo, cómoda en el celular.

**RF-12 · Señalar poco stock y agotadas.** Cada variante trae `status`: `OUT` con stock 0; `LOW` con stock
entre 1 y el mínimo, incluido (#15); `OK` el resto. Filtro `stockStatus` = `LOW`, `OUT` o `LOW_OR_OUT`.
*Pantalla:* marca de color en cada talle y un filtro "Poco stock / agotadas".

**RF-12.1 · Configurar el mínimo de stock.** `lowStockThreshold` entero de 0 a 100 (hoy 2). *Pantalla:* la
misma configuración del local que RF-17.
