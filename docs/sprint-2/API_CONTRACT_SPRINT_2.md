# Contrato de API — Sprint 2

**Versión:** v2 (12/12/2026). Describe la API de HU-03 a HU-06. Todas las decisiones de la §8 (#1 a #15 y #17) las
aprobó jazmin el 12/12/2026. Solo queda fuera la #16 (talle "Sin asignar"), que depende de la clienta.
El 14/12/2026 se sumaron `GET /products/colors` (§3.3.7) y el filtro `noColor` (§3.3.1), decisión #19, para el
filtro de color de HU-05. Y `lowStockThreshold` en la respuesta de `GET /products` (§3.3.1, decisión #20), para
HU-06.

**Fuente de verdad del backend y del frontend** para todo lo de este sprint. Lo del Sprint 1 (sesión,
usuarias, formato de error) sigue en [`../sprint-1/API_CONTRACT_SPRINT_1.md`](../sprint-1/API_CONTRACT_SPRINT_1.md)
y no cambia.

---

## 1. Endpoints

Todas las rutas llevan el prefijo `/api` y piden sesión.

| Método | Ruta | Quién | Historia | Sección |
|---|---|---|---|---|
| GET | `/sizes` | Todas | HU-03 | §3.1 |
| GET | `/categories` | Todas | HU-03 | §3.2.1 |
| POST | `/categories` | Jefa | HU-03 | §3.2.2 |
| GET | `/products` | Todas | HU-05, HU-06 | §3.3.1 |
| GET | `/products/colors` | Todas | HU-05 | §3.3.7 |
| GET | `/products/:id` | Todas | HU-03 | §3.3.2 |
| POST | `/products` | Jefa | HU-03, HU-04 | §3.3.3 |
| PATCH | `/products/:id` | Jefa | HU-03, HU-04 | §3.3.4 |
| DELETE | `/products/:id` | Jefa | HU-03 | §3.3.5 |
| POST | `/products/:id/reactivate` | Jefa | HU-03 | §3.3.6 |
| POST | `/products/:id/variants` | Jefa | HU-03 | §3.4.1 |
| DELETE | `/products/:id/variants/:variantId` | Jefa | HU-03 | §3.4.2 |
| GET | `/products/:id/price-history` | Jefa | HU-04 | §3.5 |
| GET | `/settings` | Jefa | HU-04, HU-06 | §3.6.1 |
| PATCH | `/settings` | Jefa | HU-04, HU-06 | §3.6.2 |

---

## 2. Tipos

```ts
type SizeKind = 'LETTER' | 'NUMBER' | 'ONE_SIZE'
type StockStatus = 'OK' | 'LOW' | 'OUT'          // LOW y OUT: §3.3.1 (HU-06)

interface Size {
  id: number
  label: string            // "S", "42", "Único"
  kind: SizeKind
  sortOrder: number        // orden para mostrar: Único, letras, números
}

interface Category {
  id: number
  name: string
}

interface Variant {
  id: number
  size: Size
  color: string            // "" = sin color
  stock: number
  active: boolean
  status: StockStatus
}

// Lo que ven todas
interface ProductPublic {
  id: number
  code: string
  name: string
  category: Category
  cashPrice: number        // montos: number con hasta 2 decimales (§8 #11)
  cardPrice: number
  promoPrice: number | null
  active: boolean
  totalStock: number       // suma del stock de las variantes activas
  variants: Variant[]      // ordenadas por size.sortOrder y color
}

// Lo que ve la jefa: lo mismo más costo y recargo (RF-19)
interface ProductOwner extends ProductPublic {
  cost: number | null      // null = sin costo (§8 #7)
  cardSurchargePct: number // 0 a 200
}

interface Page<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

interface PriceHistoryRow {
  cost: number | null
  cashPrice: number
  cardPrice: number
  promoPrice: number | null
  cardSurchargePct: number
  changedBy: { id: number; name: string }
  changedAt: string        // ISO UTC
}

interface StoreSettings {
  defaultCardSurchargePct: number   // 35 al empezar
  lowStockThreshold: number         // 2 al empezar
}
```

**RF-19:** a una empleada la API le manda `ProductPublic`. Las claves `cost` y `cardSurchargePct` **no
existen** en su respuesta (no van en `null`: no van).

---

## 3. Detalle

### 3.1 `GET /sizes` (RF-10)

**200** `Size[]` ordenados por `sortOrder`. Son los del seed: Único; XS a XXXL; 34 a 60 de a 2.

### 3.2 Categorías

#### 3.2.1 `GET /categories`

**200** `Category[]` activas, por nombre.

#### 3.2.2 `POST /categories` (jefa, §8 #2)

| Campo | Tipo | Reglas |
|---|---|---|
| `name` | string | obligatorio, de 1 a 40, sin espacios en los bordes. Único sin importar mayúsculas |

| Caso | Status | `code` | Mensaje |
|---|---|---|---|
| Creada | 201 | — | `Category` |
| Ya existe | 409 | `CATEGORY_NAME_TAKEN` | "Ya existe esa categoría" |
| Validación | 400 | `VALIDATION_ERROR` | `string[]` |

### 3.3 Prendas

#### 3.3.1 `GET /products` (RF-11, RF-12)

Query (todos opcionales):

| Parámetro | Tipo | Qué hace |
|---|---|---|
| `q` | string | Contiene el texto en `name` o `code`, sin importar mayúsculas (§8 #13) |
| `categoryId` | number | Solo esa categoría |
| `sizeId` | number | Solo variantes de ese talle |
| `color` | string | Solo variantes de ese color (sin importar mayúsculas) |
| `noColor` | boolean | `true`: solo variantes sin color (`color = ""`). Junto con `color`, no encuentra nada (§8 #19) |
| `stockStatus` | `LOW` \| `OUT` \| `LOW_OR_OUT` | Solo variantes con ese estado (HU-06) |
| `includeInactive` | boolean | Jefa: incluye prendas y variantes dadas de baja. Empleada: se ignora (§8 #14) |
| `page` | number | Desde 1. Por defecto 1 |
| `pageSize` | number | De 1 a 100. Por defecto 30 (§8 #12) |

- Una prenda aparece si tiene al menos una variante que cumple `sizeId`, `color`, `noColor` y `stockStatus`; en
  `variants` vienen **solo las que cumplen** (§8 #12). Sin esos filtros, vienen todas sus
  variantes activas (y una prenda sin variantes aparece con `variants: []`).
- Orden: por `name`, después `code`.
- `status` de cada variante (§8 #15): `OUT` si `stock = 0`; `LOW` si `0 < stock ≤
  lowStockThreshold`; si no, `OK`.

**200** `Page<ProductPublic>` (empleada) o `Page<ProductOwner>` (jefa), más `lowStockThreshold: number`: el
mínimo con que se calculó el `status`, para la leyenda de la pantalla (§8 #20). Lo reciben las dos.

#### 3.3.2 `GET /products/:id`

**200** `ProductPublic` u `ProductOwner`, con todas las variantes (las dadas de baja, solo para la jefa).
Una empleada que pide una prenda dada de baja recibe 404.

| Caso | Status | `code` | Mensaje |
|---|---|---|---|
| No existe | 404 | `PRODUCT_NOT_FOUND` | "No existe esa prenda" |

#### 3.3.3 `POST /products` (jefa; RF-07, RF-10, RF-17)

| Campo | Tipo | Reglas |
|---|---|---|
| `code` | string | obligatorio, de 1 a 40. Se guarda sin espacios en los bordes y en mayúsculas; único sin importar mayúsculas (§8 #1) |
| `name` | string | obligatorio, de 1 a 120 |
| `categoryId` | number | obligatorio, categoría activa |
| `cost` | number \| null | opcional, ≥ 0. Si falta o es `null`, la prenda queda sin costo (§8 #7). En el `PATCH`, `null` borra el costo |
| `cashPrice` | number | obligatorio, > 0 |
| `cardSurchargePct` | number | opcional, de 0 a 200. Si falta, `defaultCardSurchargePct` |
| `cardPrice` | number | opcional, > 0. Si falta, se calcula **sobre `cashPrice`, nunca sobre `promoPrice`** (§8 #9); el redondeo, §8 #8 |
| `promoPrice` | number \| null | opcional, > 0. La fija la jefa: puede ser cualquier monto, también mayor que `cashPrice` (§8 #10) |
| `variants` | `{ sizeId: number; color?: string; stock: number }[]` | opcional. `color` hasta 30 (§8 #6), `stock` entero ≥ 0 |

Hace todo en **una transacción**: la prenda, sus variantes, un movimiento `INITIAL_LOAD` por cada variante
con `stock > 0` (motivo "Alta de la prenda") y la primera fila de `product_price_history`.

| Caso | Status | `code` | Mensaje |
|---|---|---|---|
| Creada | 201 | — | `ProductOwner` |
| Código repetido | 409 | `PRODUCT_CODE_TAKEN` | "Ya existe una prenda con ese código" |
| Categoría inexistente o dada de baja | 400 | `CATEGORY_NOT_FOUND` | "No existe esa categoría" |
| Talle inexistente | 400 | `SIZE_NOT_FOUND` | "No existe ese talle" |
| Dos variantes iguales en el pedido | 400 | `DUPLICATE_VARIANT` | "Hay dos variantes con el mismo talle y color" |
| Validación | 400 | `VALIDATION_ERROR` | `string[]` |

#### 3.3.4 `PATCH /products/:id` (jefa; RF-08, RF-17, RF-20)

Campos opcionales: `code`, `name`, `categoryId`, `cost`, `cashPrice`, `cardSurchargePct`, `cardPrice`,
`promoPrice` (con `null` se saca la promo). Mismas reglas que el alta. **No** cambia variantes ni stock.

- Si cambia `cashPrice` o `cardSurchargePct` y no viene `cardPrice`, el precio tarjeta se recalcula
  (§8 #8). Cambiar solo `promoPrice` **no** lo recalcula (§8 #9).
- Si cambia cualquier precio, el costo o el %, se agrega una fila a `product_price_history`, en la misma
  transacción (RNF-09).

| Caso | Status | `code` | Mensaje |
|---|---|---|---|
| Actualizada | 200 | — | `ProductOwner` |
| No existe | 404 | `PRODUCT_NOT_FOUND` | "No existe esa prenda" |
| Código repetido | 409 | `PRODUCT_CODE_TAKEN` | "Ya existe una prenda con ese código" |
| Categoría inexistente | 400 | `CATEGORY_NOT_FOUND` | "No existe esa categoría" |
| Validación | 400 | `VALIDATION_ERROR` | `string[]` |

#### 3.3.5 `DELETE /products/:id` (jefa; RF-09)

Baja lógica: `active = false`. No toca variantes, stock ni historial. **204**. 404 `PRODUCT_NOT_FOUND` si no
existe. Dar de baja una ya dada de baja responde 204 igual.

#### 3.3.6 `POST /products/:id/reactivate` (jefa)

`active = true`. **200** `ProductOwner`. 404 `PRODUCT_NOT_FOUND`.

#### 3.3.7 `GET /products/colors` (RF-11)

Los colores cargados, para el desplegable del filtro `color` de §3.3.1 (§8 #19).

- Solo los de variantes **activas** de prendas **activas**, para las dos usuarias.
- Sin repetir y sin importar mayúsculas: si un color está escrito de varias formas ("Negro" y "negro"),
  viene una sola vez, la que más variantes usan.
- Sin el color vacío (`""`, variantes sin color).
- En orden alfabético.

**200** `string[]`. Por ejemplo: `["Azul", "Blanco", "Negro"]`.

### 3.4 Variantes (jefa; RF-10)

#### 3.4.1 `POST /products/:id/variants`

Cuerpo: `{ sizeId: number; color?: string; stock: number }`. Crea la variante y, si `stock > 0`, su
movimiento `INITIAL_LOAD` (motivo "Alta de la variante"), en una transacción.

Si ya existe una variante **dada de baja** con el mismo talle y color, **se reactiva esa misma** (§8 #17): queda
`active = true` y recibe el `stock` del pedido (antes tenía 0, por la §8 #5), con su movimiento `INITIAL_LOAD`
(motivo "Reactivación de la variante") si `stock > 0`. Responde **201** `Variant`, igual que un alta.

| Caso | Status | `code` | Mensaje |
|---|---|---|---|
| Creada | 201 | — | `Variant` |
| Prenda inexistente | 404 | `PRODUCT_NOT_FOUND` | "No existe esa prenda" |
| Talle inexistente | 400 | `SIZE_NOT_FOUND` | "No existe ese talle" |
| Ya existe ese talle y color **activo** | 409 | `VARIANT_EXISTS` | "Esa prenda ya tiene ese talle y color" |
| Validación | 400 | `VALIDATION_ERROR` | `string[]` |

Una variante no cambia de talle ni de color (§8 #4), y su stock no se cambia acá: eso es HU-12
(§8 #3).

#### 3.4.2 `DELETE /products/:id/variants/:variantId`

Baja lógica. **204**.

| Caso | Status | `code` | Mensaje |
|---|---|---|---|
| No existe (o es de otra prenda) | 404 | `VARIANT_NOT_FOUND` | "No existe esa variante" |
| Tiene stock | 400 | `VARIANT_HAS_STOCK` | "Para dar de baja la variante, su stock tiene que estar en 0" (§8 #5) |

### 3.5 `GET /products/:id/price-history` (jefa; RNF-09)

**200** `PriceHistoryRow[]`, la más nueva primero. 404 `PRODUCT_NOT_FOUND`.

### 3.6 Configuración del local (jefa; RF-12, RF-17)

#### 3.6.1 `GET /settings`

**200** `StoreSettings`.

#### 3.6.2 `PATCH /settings`

| Campo | Tipo | Reglas |
|---|---|---|
| `defaultCardSurchargePct` | number | opcional, de 0 a 200 |
| `lowStockThreshold` | number | opcional, entero de 0 a 100 |

Cambiar el % por defecto **no** recalcula las prendas que ya existen: se usa en las próximas cargas (RF-17).
**200** `StoreSettings`.

---

## 4. Permisos (tabla 4.9 del plan)

| Endpoint | Jefa | Empleada |
|---|---|---|
| `GET /sizes`, `GET /categories`, `GET /products`, `GET /products/colors`, `GET /products/:id` | Sí | Sí, sin costo ni % y sin lo dado de baja |
| Todo lo demás de este contrato | Sí | No (403 `FORBIDDEN`) |

---

## 5. `code` nuevos del Sprint 2

Mismo formato que el Sprint 1 (§5 de su contrato).

| `code` | Status | Cuándo |
|---|---|---|
| `PRODUCT_NOT_FOUND` | 404 | La prenda del `:id` no existe (o la empleada pide una dada de baja) |
| `PRODUCT_CODE_TAKEN` | 409 | Ya hay una prenda con ese código |
| `CATEGORY_NOT_FOUND` | 400 | La categoría del cuerpo no existe o está dada de baja |
| `CATEGORY_NAME_TAKEN` | 409 | Ya hay una categoría con ese nombre |
| `SIZE_NOT_FOUND` | 400 | El talle del cuerpo no existe |
| `DUPLICATE_VARIANT` | 400 | El alta trae dos variantes con el mismo talle y color |
| `VARIANT_EXISTS` | 409 | La prenda ya tiene una variante **activa** con ese talle y color |
| `VARIANT_NOT_FOUND` | 404 | La variante del `:variantId` no existe o es de otra prenda |
| `VARIANT_HAS_STOCK` | 400 | Baja de una variante con stock (§8 #5) |

---

## 6. Cambios al esquema

HU-03 agrega una migración nueva (`cost_opcional`): `products.cost` y `product_price_history.cost` pasan a
aceptar `NULL` (§8 #7, aprobado el 12/12/2026). Va en HU-03 porque es la primera que la necesita (el alta
de prenda ya acepta el costo opcional); lo aprobó jazmin el 12/12/2026. Nada más cambia.

---

## 8. Decisiones del Sprint 2

Ninguna sale del plan: se definieron en este sprint. Mismo número que `HISTORIAS_SPRINT_2.md`, secciones 2 y 3.
Aprobadas por jazmin el 12/12/2026 (la #7 y la #9 por pedido propio; el resto, tal como se propusieron).

| # | Tema | Decisión | Por qué |
|---|---|---|---|
| 1 | Código | Sin espacios en los bordes, en mayúsculas, único sin importar mayúsculas | En la planilla conviven formatos (`CB-01-01`, `CB01-17`); así una mayúscula de más al tipear no crea otra prenda |
| 2 | Categorías | La jefa las crea desde el formulario. Editar o borrar, después | El plan no tiene un RF de categorías |
| 3 | Stock al crear | Solo al crear la variante; después, con ingresos y ajustes (HU-12) | Cada cambio de stock necesita motivo (RF-13) y eso es del Sprint 4 |
| 4 | Talle y color fijos | Se da de baja la variante y se crea otra | Si cambiara, el historial de movimientos quedaría con otro talle |
| 5 | Baja de variante | Solo con stock 0 | Si no, el stock desaparece sin movimiento |
| 6 | Color | Texto libre, opcional, hasta 30, sin importar mayúsculas | El plan no da una lista de colores |
| 7 | Costo | Opcional, con el campo siempre en el formulario | Si una prenda no tiene costo es porque no lo tiene |
| 8 | Precio tarjeta | Si falta: efectivo × (1 + % / 100), redondeado a $10. Si la jefa lo escribe, se respeta | La clienta dijo que edita el precio tarjeta; el redondeo a $10 es el del prototipo |
| 9 | Promo y tarjeta | El precio tarjeta sale del efectivo, nunca de la promo | Como en la planilla. El cálculo del prototipo (sobre la promo) no se toma |
| 10 | Promo | Opcional, mayor que 0; el monto lo decide la jefa, sin tope respecto del efectivo | Cambiado por jazmin el 12/12/2026: antes era "menor que el efectivo" |
| 11 | Montos | `number` en la API, hasta 2 decimales | Los precios son en pesos enteros; evita convertir strings en el front |
| 12 | Listado | 30 por página (hasta 100), por nombre, solo las variantes que cumplen el filtro | Son unas 660 prendas (RNF-02) |
| 13 | Búsqueda | Contiene, sin mayúsculas; los acentos cuentan | Ignorar acentos necesita la extensión `unaccent` en Neon |
| 14 | Dadas de baja | La empleada no las ve; la jefa con `includeInactive` | RF-09: no se venden |
| 15 | Poco stock | `0 < stock ≤ mínimo` | RF-12 dice "por debajo de un mínimo"; se decidió que el mínimo cuenta |
| 16 | Talle "Sin asignar" | **Fuera de este sprint**, depende de la clienta | Ver rama `feature/HU-25-importar-planilla` |
| 17 | Variante dada de baja que se vuelve a crear | Se reactiva la misma, con el stock nuevo como `INITIAL_LOAD` (§3.4.1) | Es más simple para la jefa y conserva el historial de esa variante |
| 18 | Vista previa del precio tarjeta | El front la calcula mientras la jefa escribe, con la misma cuenta del #8 (sobre el efectivo, redondeo a $10). Es solo una sugerencia: vale lo que guarda el backend | Aprobado por jazmin el 13/12/2026 (HU-04). No hay endpoint para pedir la cuenta y la jefa la necesita mientras carga |
| 19 | Filtro de color | Desplegable con los colores cargados, que da `GET /products/colors` (§3.3.7), y al final "Sin color", que filtra con `noColor=true` (§3.3.1) |
| 20 | Mínimo en el listado | `GET /products` devuelve `lowStockThreshold` junto con la página (§3.3.1) | Aprobado por jazmin el 14/12/2026 (HU-06). La leyenda de la pantalla dice el mínimo, y la empleada no puede leer `/settings` porque trae el % de recargo (RF-19) | Aprobado por jazmin el 14/12/2026 (HU-05). El color es texto libre (#6): sin el endpoint, la pantalla no sabe qué colores hay |
