# Historias del Sprint 2

**Objetivo del sprint:** que la jefa cargue sus prendas con talles, colores y precios, y que todas vean el
stock por talle con filtros, búsqueda y aviso de poco stock.

**Fuentes:** Seguimiento de proyecto (Sprint 2) y Plan v0.4 (RF-07 a RF-12, RF-17, RF-19, RF-20, tabla 4.9,
RNF-02, RNF-03, RNF-07 a RNF-09). Copias en [`../backlog.md`](../backlog.md) y
[`../requerimientos.md`](../requerimientos.md). Contrato de API: [`API_CONTRACT_SPRINT_2.md`](API_CONTRACT_SPRINT_2.md).
Prototipo de las pantallas: [`../prototipo/demo.html`](../prototipo/demo.html) (pestaña "Stock").

> Los criterios de aceptación (CA) salen del texto de los RF. Lo que el plan no define está en la sección 3
> como **propuesta**: no se programa hasta que jazmin la confirme (o la cambie).

**Jira:** CB Sprint 2 (11/12 al 18/12/2026). HU-03 = CB-5, HU-04 = CB-6, HU-05 = CB-7, HU-06 = CB-8.

---

## 0. Asignaciones

| Historia | Capa | Responsable | Rama | Carpeta | Estado |
|---|---|---|---|---|---|
| HU-03 | backend | jazmin | `feature/HU-03-prendas` | `backend/src/products/`, `backend/src/catalog/` | Por hacer |
| HU-03 | frontend | jazmin | `feature/HU-03-prendas` | `frontend/src/features/products/` | Por hacer |
| HU-04 | backend | jazmin | `feature/HU-04-precios` | `backend/src/products/`, `backend/src/settings/` | Por hacer |
| HU-04 | frontend | jazmin | `feature/HU-04-precios` | `frontend/src/features/products/` | Por hacer |
| HU-05 | backend | jazmin | `feature/HU-05-stock` | `backend/src/products/` | Por hacer |
| HU-05 | frontend | jazmin | `feature/HU-05-stock` | `frontend/src/features/stock/` | Por hacer |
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
| Backend: listar talles y categorías, y crear categorías (jefa) | 1 h | Por hacer |
| Backend: alta, edición, baja y reactivación de prendas | 2 h | Por hacer |
| Backend: variantes por talle y color, con stock inicial y su movimiento `INITIAL_LOAD` | 2 h | Por hacer |
| Frontend: formulario de prenda con sus talles y colores (solo jefa) | 2 h | Por hacer |
| Pruebas e2e: prendas, variantes y permisos por rol | 1 h | Por hacer |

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
| Backend: precios con recargo por prenda y su historial (`product_price_history`) | 1,5 h | Por hacer |
| Backend: recargo por defecto en la configuración del local (solo jefa) | 0,5 h | Por hacer |
| Frontend: campos de precios con el precio tarjeta calculado, ocultos para empleadas | 1,5 h | Por hacer |
| Pruebas: una empleada nunca recibe el costo ni el % de recargo | 0,5 h | Por hacer |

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
| Backend: listado de prendas con stock por variante, filtros, búsqueda y paginado | 2,5 h | Por hacer |
| Frontend: pantalla de stock por talle (como la pestaña "Stock" del prototipo) | 3 h | Por hacer |
| Pruebas de filtros, búsqueda y de lo que ve cada rol | 0,5 h | Por hacer |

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
| Frontend: marca y filtro de poco stock y agotadas en la pantalla de stock | 1 h | Por hacer |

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

## 2. Decisiones tomadas

| # | Fecha | Decisión |
|---|---|---|
| 7 | 12/12/2026 | **El costo es opcional.** Si una prenda no tiene costo es porque no lo tiene, pero el formulario siempre muestra el campo para cargarlo (lo dijo jazmin) |
| 9 | 12/12/2026 | **El precio tarjeta se calcula sobre el precio efectivo, nunca sobre la promo** (lo dijo jazmin). Tener promo no cambia el precio tarjeta |

---

## 3. Pendientes (a confirmar por jazmin)

Ninguna sale del plan: son propuestas. El detalle de cada una está en el contrato, §8.

| # | Tema | Propuesta | Historia |
|---|---|---|---|
| 1 | Código de la prenda | Se guarda sin espacios en los bordes y en mayúsculas, y es único sin importar mayúsculas | HU-03 |
| 2 | Categorías | La jefa las crea desde el formulario de prenda (nombre único). Editarlas o borrarlas queda para más adelante | HU-03 |
| 3 | Stock al crear | El stock de cada variante se carga solo al crearla; después se cambia con ingresos y ajustes (HU-12) | HU-03 |
| 4 | Talle y color | Una variante no cambia de talle ni de color: se da de baja y se crea otra | HU-03 |
| 5 | Baja de variante | Solo si su stock es 0 | HU-03 |
| 6 | Color | Texto libre, opcional, hasta 30 caracteres; se compara sin mayúsculas | HU-03 |
| 7 | Costo obligatorio | **Decidido** (sección 2): opcional, con el campo siempre visible | HU-04 |
| 8 | Precio tarjeta | Si la jefa no lo escribe, se calcula: efectivo × (1 + % / 100), redondeado a $10 (como el prototipo). Si lo escribe, se guarda el que escribió | HU-04 |
| 9 | Promo y tarjeta | **Decidido** (sección 2): sobre el efectivo | HU-04 |
| 10 | Promo | Opcional y menor que el precio efectivo | HU-04 |
| 11 | Montos en la API | Números (no strings), con hasta 2 decimales | HU-03, HU-04 |
| 12 | Listado de stock | Paginado de 30 (hasta 100), ordenado por nombre; muestra solo las variantes que cumplen los filtros | HU-05 |
| 13 | Búsqueda | Contiene el texto, sin importar mayúsculas, en nombre o código. Los acentos sí cuentan ("pantalon" no encuentra "pantalón") | HU-05 |
| 14 | Prendas dadas de baja | La empleada nunca las ve; la jefa las ve si lo pide con un filtro | HU-03, HU-05 |
| 15 | Poco stock | Una variante tiene poco stock si su stock es mayor que 0 y menor o igual al mínimo (con mínimo 2: quedan 1 o 2) | HU-06 |
| 16 | Talle "Sin asignar" | Depende de lo que responda la clienta sobre el talle de la planilla. No entra en este sprint | HU-16 |
