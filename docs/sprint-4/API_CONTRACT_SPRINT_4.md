# Contrato de API — Sprint 4

**Versión:** v1 BORRADOR (17/12/2026). Ampliado el 21/12/2026 con HU-29 (§3.10). Describe la API de HU-12 a HU-17: ingresos y ajustes de stock con su
historial, historial de ventas con filtros, resumen del día, exportar, ventas por mes, importación de la
planilla y la planilla vieja.

> **Borrador.** Todo lo que el plan no define está en la §8 como *propuesta*: **no está aprobado** hasta que
> jazmin lo apruebe. Lo que depende de la clienta está en la §9. Una regla
> *propuesta* no se programa sin preguntar. **Excepción:** están aprobadas por jazmin desde el
> 21/12/2026 HU-29 (§3.10, §3.11 y decisiones #23 a #33) y HU-16 (§3.7, §3.8 y decisiones #14 a #21 y #34 a #40), y desde el
> 22/12/2026, HU-17 (§3.9 y decisión #22).

**Fuente de verdad del backend y del frontend** para todo lo de este sprint. Lo anterior sigue vigente:

- Sesión, usuarias y formato de error: [`../sprint-1/API_CONTRACT_SPRINT_1.md`](../sprint-1/API_CONTRACT_SPRINT_1.md).
- Prendas, variantes, precios y configuración: [`../sprint-2/API_CONTRACT_SPRINT_2.md`](../sprint-2/API_CONTRACT_SPRINT_2.md).
- Ventas, medios de pago y anulación: [`../sprint-3/API_CONTRACT_SPRINT_3.md`](../sprint-3/API_CONTRACT_SPRINT_3.md).
  Este contrato **amplía** su `GET /sales` (§3.3 de abajo); el resto no cambia.

---

## 1. Endpoints

Todas las rutas llevan el prefijo `/api` y piden sesión.

| Método | Ruta | Quién | Historia | Sección |
|---|---|---|---|---|
| POST | `/stock-movements` | Jefa | HU-12 | §3.1 |
| GET | `/stock-movements` | Todas | HU-12 | §3.2 |
| GET | `/sales` (amplía el del Sprint 3) | Todas | HU-13 | §3.3 |
| GET | `/sales/summary` | Todas | HU-13 | §3.4 |
| GET | `/sales/monthly` | Jefa | HU-14 | §3.5 |
| GET | `/exports/products.xlsx` | Jefa | HU-13 | §3.6 |
| GET | `/exports/sales.xlsx` | Jefa | HU-13 | §3.6 |
| GET | `/legacy-stock` | Jefa | HU-17 | §3.9 |
| GET | `/sizes` (cambia: suma "Sin talle") | Todas | HU-16 | §3.7 |
| POST | `/products/:id/variants` (cambia: no acepta "Sin talle") | Jefa | HU-16 | §3.7 |
| GET | `/suppliers` | Todas | HU-29 | §3.10.1 |
| POST | `/suppliers` | Jefa | HU-29 | §3.10.1 |
| GET, POST, PATCH | `/products`, `/products/:id` (cambian: proveedor y "solo contado") | Como en S2 | HU-29 | §3.10.2 |
| GET | `/products/:id/price-history` (cambia: precio tarjeta y % pueden ser `null`) | Jefa | HU-29 | §3.10.2 |
| POST | `/sales/preview`, `/sales` (cambian: "solo contado" no acepta crédito) | Todas | HU-29 | §3.10.3 |
| GET | `/exports/products.xlsx` (cambia: celdas vacías en "solo contado") | Jefa | HU-29 | §3.10.4 |

HU-16 no tiene endpoint: es un script que se corre una vez (§3.8). HU-17 también se carga con un script (§3.9).
HU-15 no tiene API.

---

## 2. Tipos

Se reusan `Page<T>`, `Size` y `Category` (S2 §2) y `SaleChannel`, `SaleStatus`, `PaymentMethod` y
`SaleSummary` (S3 §2).

```ts
type StockMovementType = 'INITIAL_LOAD' | 'RESTOCK' | 'ADJUSTMENT' | 'SALE' | 'SALE_VOID'   // los del esquema
type SizeKind = 'LETTER' | 'NUMBER' | 'ONE_SIZE' | 'UNASSIGNED'                          // UNASSIGNED: HU-16 (§8 #14)

// Lo que se pide para cargar un ingreso o un ajuste (§3.1)
interface StockMovementInput {
  type: 'RESTOCK' | 'ADJUSTMENT' | 'OWNER_WITHDRAWAL'
  reason: string
  items: { variantId: number; quantity: number }[]
}

// Una fila del historial (§3.2)
interface StockMovement {
  id: number
  type: StockMovementType
  quantity: number         // con signo: + entra, − sale
  stockAfter: number       // stock que quedó en la variante
  reason: string | null
  user: { id: number; name: string }
  product: { id: number; code: string; name: string }
  variant: { id: number; size: { id: number; label: string }; color: string }   // "" = sin color
  sale: { id: number; channel: SaleChannel } | null    // solo en SALE y SALE_VOID
  createdAt: string        // ISO UTC
}

// Resumen del día (§3.4)
interface DaySummary {
  date: string             // aaaa-mm-dd, hora de Argentina
  total: number            // suma de los pagos de las ventas no anuladas
  salesCount: number       // ventas no anuladas
  byMethod: { method: PaymentMethod; amount: number; count: number }[]   // los 5 medios, también en 0
  byChannel: { channel: SaleChannel; amount: number; count: number }[]   // STORE y CORDOBA
  voided: { count: number; amount: number }  // anuladas de ese día, aparte
}

// Ventas por mes (§3.5)
interface MonthSummary {
  month: string            // aaaa-mm
  total: number
  salesCount: number
  averageTicket: number | null   // total ÷ salesCount, redondeado a pesos; null sin ventas
  changePct: number | null       // contra el mes anterior, entero; null si el anterior es 0
  byMethod: { method: PaymentMethod; amount: number }[]
  cordoba: { count: number; amount: number }
}

// Proveedor (§3.10, HU-29)
interface Supplier {
  id: number
  name: string
}

// Cambios a los tipos de S2 §2 (§3.10.2, HU-29)
interface ProductPublic {
  // ...lo de S2, más:
  supplier: Supplier | null    // null = sin proveedor (las prendas de antes de la app)
  cashOnly: boolean            // "solo contado"
  cardPrice: number | null     // null solo si cashOnly
}
interface ProductOwner extends ProductPublic {
  // ...lo de S2, con:
  cardSurchargePct: number | null   // null solo si cashOnly
}
interface PriceHistoryRow {
  // ...lo de S2, con:
  cardPrice: number | null
  cardSurchargePct: number | null
}
```

Ninguna respuesta de este contrato lleva costo ni % de recargo, salvo la exportación (§3.6), que es solo de
la jefa (RF-19).

---

## 3. Detalle

### 3.1 `POST /stock-movements` (jefa; RF-13, RF-14) — §8 #1 a #5

| Campo | Tipo | Reglas |
|---|---|---|
| `type` | `'RESTOCK' \| 'ADJUSTMENT' \| 'OWNER_WITHDRAWAL'` | obligatorio. `RESTOCK` = ingreso de mercadería; `ADJUSTMENT` = ajuste por conteo o falla; `OWNER_WITHDRAWAL` = la jefa se la lleva sin pagar (24/12/2026): baja el stock, no es venta ni pasa por la caja |
| `reason` | string | obligatorio, de 1 a 200, sin espacios en los bordes (RF-13, §8 #2) |
| `items` | `{ variantId; quantity }[]` | obligatorio, de 1 a 50 líneas, sin repetir `variantId` |
| `items[].quantity` | number | entero. Con `RESTOCK`, de 1 a 999. Con `ADJUSTMENT`, de −999 a 999 y distinto de 0 (§8 #3). Con `OWNER_WITHDRAWAL`, de −999 a −1 |

**Reglas, en este orden:**

1. Cada `variantId` existe, está activa y su prenda está activa; si no, 400 `VARIANT_NOT_AVAILABLE` (§8 #4).
2. Dos líneas con la misma variante: 400 `DUPLICATE_ITEM`.
3. Se bloquean las variantes en orden de `id` (como en S3 §8 #12) y se calcula el stock nuevo. Si alguna
   quedaría negativa, 409 `INSUFFICIENT_STOCK` y no se guarda nada.
4. Todo en **una transacción** (RNF-08): el stock de cada variante y un `StockMovement` por línea con `type`,
   `quantity` con signo, `stockAfter`, `reason` y la usuaria.

| Caso | Status | `code` | Mensaje |
|---|---|---|---|
| Guardado | 201 | — | `StockMovement[]` (uno por línea, en el orden del pedido) |
| Variante inexistente, dada de baja o de una prenda dada de baja | 400 | `VARIANT_NOT_AVAILABLE` | "Esa prenda o talle ya no está disponible" |
| La misma variante en dos líneas | 400 | `DUPLICATE_ITEM` | "Esa prenda y talle ya están en la lista" |
| El ajuste deja el stock negativo | 409 | `INSUFFICIENT_STOCK` | "No alcanza el stock de {prenda} talle {talle}{ color}: quedan {n}" |
| Validación | 400 | `VALIDATION_ERROR` | `string[]` |

Un talle o color que la prenda todavía no tiene no entra por acá: se crea la variante con su stock (S2
§3.4.1, movimiento `INITIAL_LOAD`).

### 3.2 `GET /stock-movements` (todas; RF-14) — §8 #6, #7

| Parámetro | Tipo | Qué hace |
|---|---|---|
| `productId` | number | Solo los de esa prenda |
| `variantId` | number | Solo los de esa variante |
| `type` | `StockMovementType` | Solo ese tipo |
| `channel` | `SaleChannel` | Solo movimientos de ventas (y anulaciones) de ese canal. Excluye ingresos, ajustes y cargas |
| `from`, `to` | `aaaa-mm-dd` | Desde y hasta ese día inclusive, en hora de Argentina |
| `page` | number | Desde 1. Por defecto 1 |
| `pageSize` | number | De 1 a 100. Por defecto 50 |

Orden: el más nuevo primero (`createdAt` y después `id`, descendente). Incluye los movimientos de prendas y
variantes dadas de baja (§8 #6).

**200** `Page<StockMovement>`. `from` posterior a `to`: 400 `VALIDATION_ERROR`.

### 3.3 `GET /sales` (todas; RF-27) — amplía S3 §3.3 — §8 #8, #9

Mismo endpoint y misma respuesta (`Page<SaleSummary>`) que en el Sprint 3. Suma filtros:

| Parámetro | Tipo | Qué hace |
|---|---|---|
| `date` | `aaaa-mm-dd` | Como en el Sprint 3: ventas de ese día. No se combina con `from`/`to` |
| `from`, `to` | `aaaa-mm-dd` | Rango de días en hora de Argentina, inclusive. Si viene uno solo, el otro es el mismo día. Hasta 366 días |
| `sellerId` | number | Solo las de esa vendedora |
| `method` | `PaymentMethod` | Solo las que tienen al menos un pago con ese medio |
| `channel` | `SaleChannel` | Solo las del local o solo las de Córdoba |
| `status` | `SaleStatus` | Solo completadas o solo anuladas |
| `page`, `pageSize` | number | Como en el Sprint 3 |

Sin `date` ni `from`/`to`: hoy, como en el Sprint 3. Una vendedora que no existe trae la página vacía.

Errores, todos 400 `VALIDATION_ERROR` (mensajes aprobados por jazmin en HU-13):

| Caso | Mensaje |
|---|---|
| `date`, `from` o `to` mal escritos | "La fecha tiene que tener el formato aaaa-mm-dd" |
| `date` junto con `from` o `to` | "Elegí un día o un rango, no los dos" |
| `from` posterior a `to` | "La fecha desde no puede ser posterior a la fecha hasta" |
| Más de 366 días | "El rango puede ser de hasta 366 días" |
| `sellerId` que no es un entero desde 1 | "Elegí una vendedora válida" |
| `method` | "El medio de pago tiene que ser efectivo, débito, crédito, transferencia o QR" |
| `channel` | "El lugar de venta tiene que ser el local o Córdoba" |
| `status` | "El estado tiene que ser completada o anulada" |

### 3.4 `GET /sales/summary` (todas; RF-39) — §8 #10

| Parámetro | Tipo | Qué hace |
|---|---|---|
| `date` | `aaaa-mm-dd` | Día en hora de Argentina. Por defecto, hoy |

Cuenta las ventas **creadas** ese día. Las que están anuladas (hoy, aunque se hayan anulado otro día) no
suman en `total`, `byMethod` ni `byChannel`: van en `voided`. `byMethod` suma el `amount` de cada pago, así
que un pago mixto reparte la venta entre sus medios; `count` es la cantidad de ventas con ese medio.

**200** `DaySummary`.

### 3.5 `GET /sales/monthly` (jefa; RF-40) — §8 #11, #12

| Parámetro | Tipo | Qué hace |
|---|---|---|
| `year` | number | Año, de 2026 en adelante. Por defecto, el actual (hora de Argentina) |

Devuelve los 12 meses del año, de enero a diciembre, también los que no tienen ventas (en 0). Mes en hora de
Argentina. Sin las anuladas. `changePct` de enero compara con diciembre del año anterior.

**200** `{ year: number; months: MonthSummary[] }`. Empleada: 403 `FORBIDDEN`.

Detalle (aprobado por jazmin en HU-14):

- `year` va de 2026 hasta el año actual (hora de Argentina). Si no, 400 `VALIDATION_ERROR` "Elegí un año desde
  2026 hasta el actual".
- `total` suma los pagos del mes e incluye las ventas de Córdoba, que además van aparte en `cordoba` (suma
  del total de esas ventas).
- `byMethod` trae siempre los 5 medios, en el orden efectivo, débito, crédito, transferencia, QR, también en 0.
  Un pago mixto reparte la venta entre sus medios.
- `averageTicket` se redondea al peso más cercano (,5 hacia arriba). `changePct`, al entero más cercano (,5
  lejos del cero: +2,5 → +3, −2,5 → −3).
- Un mes que todavía no empezó tiene `changePct: null` (no se compara contra el anterior).
- Solo cuenta lo vendido desde la app (§9 P1, opción A, elegida por jazmin): lo anterior queda en la planilla.

### 3.6 Exportar (jefa; RF-41, RNF-10) — §8 #13

Responden un archivo Excel (`.xlsx`, que también abre Google Sheets), hecho con la librería
`write-excel-file`. `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` y
`Content-Disposition: attachment; filename="..."`. Cada archivo tiene una sola hoja ("Prendas y stock" o
"Ventas") con el encabezado en negrita y fijo arriba. Montos, stock, cantidades, % recargo y N° de venta van
como **número** (los montos con formato `#,##0.00`), para poder sumarlos; la fecha, como **fecha de Excel** en
hora de Argentina con formato `dd/mm/aaaa hh:mm`; lo demás, como texto. Una celda sin dato (sin color, sin
costo, sin promo, sin nota) queda vacía.

| Ruta | Archivo | Una fila por | Columnas |
|---|---|---|---|
| `GET /exports/products.xlsx` | `prendas-y-stock-aaaa-mm-dd.xlsx` | variante (y una fila sin talle para cada prenda sin variantes) | Código; Prenda; Categoría; Talle; Color; Stock; Costo; Precio efectivo; Precio tarjeta; Precio promo; % recargo; Prenda activa (Sí/No); Talle activo (Sí/No) |
| `GET /exports/sales.xlsx?from=&to=` | `ventas-aaaa-mm-dd-al-aaaa-mm-dd.xlsx` | línea de venta | Venta N°; Fecha; Vendedora; Dónde (Local/Córdoba); Estado (Completada/Anulada); Código; Prenda; Talle; Color; Cantidad; Precio; Total línea; Total venta; Pagos (por ejemplo "Efectivo $ 5.000 + Crédito 3 cuotas $ 8.500"); Nota; Motivo de anulación |

`from` y `to` de ventas: obligatorios, mismas reglas y mensajes que §3.3 (hasta 366 días); si falta alguno,
400 `VALIDATION_ERROR` "Elegí las fechas desde y hasta". Incluye las anuladas, marcadas. Empleada: 403
`FORBIDDEN`.

Orden y textos (aprobados por jazmin en HU-13):

- Prendas: por código, después por talle (en el orden de los talles) y después por color. Una prenda sin
  variantes va en una fila sin talle ni color, con stock 0 y "Talle activo" vacío.
- Ventas: de la más vieja a la más nueva, y dentro de cada venta sus líneas en orden.
- Pagos: los medios como en pantalla (Efectivo, Débito, Crédito, Transferencia, QR), unidos con " + ". El
  crédito lleva sus cuotas ("Crédito 1 cuota", "Crédito 3 cuotas"). Montos en pesos con centavos solo si los
  tienen ("$ 5.000", "$ 5.000,50").

### 3.7 Talle "Sin talle" (HU-16) — §8 #14, #15

- Las migraciones de HU-16 (§6) suman `UNASSIGNED` a `SizeKind` y crean el talle `"Sin talle"` (kind `UNASSIGNED`,
  `sortOrder` 1000, al final). También el seed.
- `GET /sizes` lo devuelve como los demás, para que el filtro de Stock lo encuentre.
- `POST /products/:id/variants` y `POST /products` con ese talle: 400 `UNASSIGNED_SIZE_NOT_ALLOWED`, "El talle
  Sin talle es solo para el stock que vino de la planilla". El formulario de prendas no lo ofrece.
- Una variante "Sin talle" se vende, se ajusta, se anula y se da de baja (con stock 0) como cualquier otra.

### 3.8 Importar la planilla (HU-16; RF-15) — §8 #15 a #21 y #34 a #40

No es un endpoint: es un script del backend que se corre **una vez**, desde la PC de jazmin contra la base de
Neon, igual que el seed de María (`docs/PUBLICAR.md`).

```text
npm run db:import -- --file <CSV de la planilla> --categories <CSV de categorías> --user <usuario> [--skip <código>]... [--cash-only <código>]... [--apply]
```

- Sin `--apply` no guarda nada: muestra qué haría. Con `--apply` guarda **todo en una transacción**: o entra todo
  o nada. Un código que ya existe se saltea, así que se puede volver a correr.
- `--user` (obligatorio): usuario de la jefa que queda en los movimientos y el historial de precios. Si no existe,
  está dada de baja o no es `OWNER`, termina con error y no guarda nada. En producción, `maria`; en local, el del
  seed (§8 #37).
- `--skip` (opcional, se puede repetir): saltea ese código y lo lista (§8 #34).
- `--cash-only` (opcional, se puede repetir): para cada código indicado sin precio tarjeta, importa la prenda
  como solo contado, sin calcular recargo. Se compara en mayúsculas y sin espacios en los bordes, respetando
  los guiones. Conserva el precio efectivo y la promo. Si la planilla ya tiene precio tarjeta, se respeta.
  Se mantienen las exclusiones (incluido `--skip`) y la regla del grupo 104 (§8 #36). El informe lista los
  códigos que entran como solo contado. La jefa puede habilitar crédito después (§3.10.2).
- **Los dos archivos tienen datos reales: quedan fuera del repo.** Ni se commitean ni van a las pruebas; las
  pruebas usan un CSV ficticio.

**Leer el CSV** (§8 #39):

- UTF-8, con o sin BOM. Separador `,` (el que usa Google Sheets) o `;` (si pasó por Excel): se detecta en la fila
  de encabezados. Se lee con `csv-parse` (dependencia nueva de desarrollo: MIT, sin dependencias), porque hay
  celdas con comas y con saltos de línea adentro.
- Los encabezados están en la fila 3: se busca la fila que empieza con `CODIGO` y se controla que las 10 columnas
  (A a J) sean CODIGO, CODIGO_BARRA, CATEGORIA, DESCRIPCION, PROVEEDOR, PRECIO COSTO, PRECIO PROMO, PRECIO EFECTIVO,
  PRECIO TARJETA y CANTIDAD, sin contar los espacios de los bordes ("PROVEEDOR " trae uno). Si no, termina con
  error. De la K en adelante se ignora. CODIGO_BARRA está vacía. Las filas sin código se ignoran.
- **Montos:** se sacan `$` y espacios. Tiene que entender `12150`, `12.150`, `$ 12.150`, `$9600`, `$12.150,00` y
  `$12,150.00`. Con los dos signos, el último es el decimal. Con uno solo, son miles si después de cada uno hay
  exactamente 3 cifras, y decimal si hay 1 o 2. Cualquier otra cosa: la fila se saltea y se lista, nunca se
  adivina.
- CANTIDAD: entero ≥ 0; vacía = 0.

**CSV de categorías** (§8 #38): dos columnas, `grupo;categoría`, con esa fila de encabezado. El grupo se compara
como número (`01` = `1`). `NO IMPORTAR` como categoría saltea el grupo (el 12). Una categoría que no existe en la
app se crea en la misma transacción; si existe, sin importar mayúsculas, se usa esa.

**Filas que se saltean**, siempre con número de fila, código y motivo: `--skip`; grupo `NO IMPORTAR`; grupo sin
equivalencia; stock 0; sin precio efectivo; monto o cantidad que no se entiende; código repetido en la planilla o ya
cargado en la app.

**Avisos** (la fila entra igual): sin precio tarjeta cuando corresponde calcular el 35% (§8 #20); promo mayor o igual al efectivo; costo
mayor que el efectivo o menor al 5%; recargo menor a 10% o mayor a 60%; proveedor que es solo un número (entra sin
proveedor). Un recargo fuera de 0 a 200 saltea la fila, porque la base no lo acepta.

**Al final** muestra prendas y unidades que entran, categorías nuevas y la lista de proveedores con cuántas prendas
tiene cada uno, para corregir en la planilla los repetidos mal escritos antes de usar `--apply`.

Qué hace con cada dato: §8 #16 a #21 y #34 a #40. Con la copia de la planilla del 10/12 entran 431 prendas y
1.146 unidades; 224 no entran por stock 0, 5 por no tener precio (16 unidades) y 1 por ser del grupo 12. Los números
van a cambiar con la planilla del día.

### 3.9 Planilla vieja "ROPA STOCK" (HU-17; RF-16) — §8 #22

Opción B, elegida y aprobada por jazmin (22/12/2026): la planilla se carga una vez a una tabla propia y la jefa la
consulta en la app. Es de solo lectura y no se mezcla con prendas ni stock.

#### 3.9.1 `GET /legacy-stock` (jefa)

Query, todo opcional:

| Campo | Regla | Mensaje (400 `VALIDATION_ERROR`) |
|---|---|---|
| `q` | Contiene el texto en el artículo, sin importar mayúsculas ni espacios (`cb1-7` encuentra "CB1 -7"). Vacío: no filtra | — |
| `season` | `SHEET_2023_2026` o `SUMMER_2022_2023` | "Elegí una temporada válida" |
| `page` | Entero desde 1; por defecto 1 | "La página tiene que ser un entero desde 1" |
| `pageSize` | Entero de 1 a 100; por defecto 50 | "El tamaño de página tiene que ser un entero de 1 a 100" |

Respuesta 200: `Page<LegacyStock>`, en el orden de la planilla (primero `SHEET_2023_2026`, después
`SUMMER_2022_2023`).

```ts
interface LegacyStock {
  id: number;
  season: 'SHEET_2023_2026' | 'SUMMER_2022_2023';
  article: string;          // como está escrito en la planilla, con los espacios de a uno
  received: number | null;  // Ingresaron
  sold: number | null;      // Vendidas
  price: number | null;
  remaining: number | null; // Quedaron
}
```

Los números van como están en la planilla: "quedaron" puede no coincidir con ingresaron menos vendidas, o ser
negativo. `null` = la celda está vacía. Errores: 401 sin sesión y 403 `FORBIDDEN` para la empleada. No hay alta,
edición ni borrado.

#### 3.9.2 Carga: `npm run db:import-legacy`

```bash
npm run db:import-legacy -- --file <CSV de la hoja> --season <temporada> [--apply]
```

- Se corre una vez por hoja: "Hoja1" es `SHEET_2023_2026` y "Copia de Hoja1", `SUMMER_2022_2023`. Si los
  encabezados no son los de esa hoja, corta.
- Sin `--apply` no guarda nada. Con `--apply` entra todo o nada, y se niega si esa temporada ya está cargada.
- Entran las filas con código CB y algún dato (ingresaron, vendidas o precio). Las demás se listan por número de
  fila. Un código repetido entra las veces que aparece.
- El precio se lee como en §3.8. Un número que no se entiende queda vacío y se avisa.
- Solo lee artículo, cantidades y precio. Los nombres de clientas no se guardan ni aparecen en la salida (RNF-13).
- Los CSV reales no van al repo.

### 3.10 Proveedor y prendas "solo contado" (HU-29; RF-07, RF-11, RF-18) — §8 #23 a #31

> **Aprobado por jazmin el 21/12/2026** (§8 #23 a #31, J7): tabla `suppliers` en un módulo propio, precio
> tarjeta y % opcionales también en `product_price_history`. **Hecho en el PR #35**, que solo bloquea el
> crédito y no trae los precios por cantidad: lo que falta está en §3.11.

#### 3.10.1 Proveedores

`GET /suppliers` (todas): los proveedores activos, por nombre sin importar mayúsculas. Es para el filtro de
Stock (CA-29.2) y el desplegable del alta de prenda. **200** `Supplier[]`.

`POST /suppliers` (jefa): crea un proveedor (§8 #24).

| Campo | Tipo | Reglas |
|---|---|---|
| `name` | string | obligatorio, de 1 a 60. Se guarda sin espacios en los bordes y con los espacios del medio de a uno; único sin importar mayúsculas (§8 #25) |

| Caso | Status | `code` | Mensaje |
|---|---|---|---|
| Creado | 201 | — | `Supplier` |
| Ya existe ese nombre | 409 | `SUPPLIER_NAME_TAKEN` | "Ya existe ese proveedor" |
| Validación | 400 | `VALIDATION_ERROR` | `string[]` |

No hay editar ni dar de baja proveedores en esta historia (§8 #26).

#### 3.10.2 Prendas (cambia S2 §3.3)

**`GET /products`** suma dos filtros (CA-29.2), para las dos usuarias:

| Parámetro | Tipo | Qué hace |
|---|---|---|
| `supplierId` | number | Solo prendas de ese proveedor |
| `noSupplier` | boolean | `true`: solo prendas sin proveedor. Junto con `supplierId`, no encuentra nada (igual que `noColor`, S2 §8 #19) |

**`POST /products`** suma dos campos y cambia dos:

| Campo | Tipo | Reglas |
|---|---|---|
| `supplierId` | number \| null | opcional (CA-29.1). Proveedor activo. Si falta o es `null`, sin proveedor |
| `cashOnly` | boolean | opcional, por defecto `false` (CA-29.3) |
| `cardSurchargePct`, `cardPrice` | | Como en S2 si `cashOnly` es `false`. Con `cashOnly: true` **no se mandan**: la prenda queda sin precio tarjeta ni % (§8 #27) |

**`PATCH /products/:id`**: los mismos campos, opcionales. `supplierId: null` le saca el proveedor.

- Pasar a `cashOnly: true`: el precio tarjeta y el % quedan en `null`. En el mismo cuerpo no se pueden mandar
  `cardPrice` ni `cardSurchargePct`.
- Pasar a `cashOnly: false`: el precio tarjeta se calcula como en el alta (S2 §3.3.3): con el `cardPrice`
  que venga, o sobre `cashPrice` con el `cardSurchargePct` que venga o, si no viene, con
  `defaultCardSurchargePct` (§8 #28).
- Cambiar `cashOnly` agrega una fila a `product_price_history`, como cualquier cambio de precio (RNF-09).
  Cambiar solo el proveedor no.
- Una prenda `cashOnly` que recibe `cashPrice` nuevo no recalcula nada: sigue sin precio tarjeta.

Errores nuevos de `POST` y `PATCH`, además de los de S2:

| Caso | Status | `code` | Mensaje |
|---|---|---|---|
| Proveedor inexistente o dado de baja | 400 | `SUPPLIER_NOT_FOUND` | "No existe ese proveedor" |
| `cashOnly: true` con `cardPrice` o `cardSurchargePct` (o una prenda que ya es `cashOnly` y recibe alguno de los dos sin `cashOnly: false`) | 400 | `VALIDATION_ERROR` | `["Una prenda solo contado no lleva precio tarjeta ni recargo"]` |

Las respuestas (`ProductPublic`, `ProductOwner`, `PriceHistoryRow`) cambian como dice §2. La empleada sigue sin
recibir `cost` ni `cardSurchargePct` (RF-19); sí recibe `supplier` y `cashOnly`.

#### 3.10.3 Ventas (cambia S3 §3.1 y §3.2)

- **`POST /sales`**: nueva regla entre la 2 (`DUPLICATE_ITEM`) y la 3 (stock) de S3 §3.2. Si algún pago es
  `CREDIT` y alguna línea es de una prenda `cashOnly`: 400 `CASH_ONLY_ITEM` y no se guarda nada (CA-29.4).
- **`POST /sales/preview`**: con `priceList: 'CARD'` y alguna línea `cashOnly`, el mismo 400 `CASH_ONLY_ITEM`
  (§8 #29). Con `CASH` funciona igual que hoy.
- Débito y transferencia se aceptan con prendas `cashOnly` (§3.11.1, §8 #41). La venta a cuenta es de la etapa 2.
- El precio promo de una prenda `cashOnly` se cobra igual que en las demás: con `CASH`, `promoPrice` si tiene;
  si no, `cashPrice` (S3 §8 #3; CA-29.5).

| Caso | Status | `code` | Mensaje |
|---|---|---|---|
| Crédito con una prenda "solo contado" | 400 | `CASH_ONLY_ITEM` | "{prenda} es solo contado: no va con crédito, seña, a cuenta ni a prueba" (la primera, en el orden de las líneas) |

#### 3.10.4 Exportar prendas (cambia §3.6)

En `prendas-y-stock-aaaa-mm-dd.xlsx`, las celdas "Precio tarjeta" y "% recargo" de una prenda `cashOnly`
quedan vacías. Las columnas "Proveedor" y "Solo contado" **no** se agregan en esta historia (§8 #30).

### 3.11 HU-29, segunda parte: medios de pago y precios por cantidad (pendiente) — §8 #32 y #33

Aprobado por jazmin el 21/12/2026. No entró en el PR #35. **Va antes de la importación real** (§3.8), porque
CB104-01 lo necesita. Backend y frontend juntos.

#### 3.11.1 Todos los medios menos crédito (§8 #41, reemplaza la #32)

- `POST /sales`: si alguna línea es `cashOnly`, los pagos pueden ser `CASH`, `QR`, `DEBIT` o `TRANSFER`, solos o
  combinados. Con `CREDIT`, aunque sea en una parte, 400 `CASH_ONLY_ITEM` y no se guarda nada.
- `POST /sales/preview`: sigue como en §3.10.3 (no recibe los medios).
- Mensaje, en los dos: "{prenda} es solo contado: no va con crédito, seña, a cuenta ni a prueba".
- La pantalla deshabilita Crédito, Seña, A cuenta y A prueba si hay una prenda solo contado.

#### 3.11.2 Precios por cantidad (RF-07, CA-29.5 a CA-29.7)

```ts
interface QuantityPrice { quantity: number; totalPrice: number }   // "llevando 2, $7.000 en total"
// ProductPublic y PriceHistoryRow suman:
//   quantityPrices: QuantityPrice[]   // de menor a mayor; [] si no tiene
```

`POST /products` y `PATCH /products/:id` suman `quantityPrices`, opcional, hasta 10: `quantity` entero de 2 a 99,
sin repetir; `totalPrice` > 0, hasta 2 decimales. En el `PATCH` **reemplaza la lista entera**: `[]` los quita; si
no viene, no cambian. Un cambio agrega una fila a `product_price_history` (RNF-09). Una cantidad repetida: 400
`DUPLICATE_QUANTITY_PRICE`, "Hay dos precios para la misma cantidad".

**Al vender**, solo con lista `CASH` (con `CARD` va el precio tarjeta y no se miran):

1. Se suman las unidades de la misma **prenda** en toda la venta, sin importar talle ni color.
2. Precio suelto = `promoPrice` si tiene; si no, `cashPrice`.
3. Si esa cantidad exacta está cargada, se cobra su `totalPrice`. Si no, la combinación más barata entre las
   cantidades cargadas (se pueden repetir) y unidades sueltas.
4. Ese total se reparte entre las líneas de la prenda, en el orden del pedido y según su cantidad, redondeando
   hacia abajo a pesos; la última línea lleva lo que falta. `unitPrice` = `lineTotal` ÷ `quantity`, con 2
   decimales. El `total` de la venta es la suma de los `lineTotal`.

Ejemplo, CB104-01 (efectivo $4.000, 2 por $7.000, sin promo): 1, $4.000; 2 de talles distintos, $7.000; 3,
$11.000, salvo que la jefa cargue un precio para 3; 4, $14.000.

---

## 4. Permisos (tabla 4.9 del plan)

| Endpoint | Jefa | Empleada |
|---|---|---|
| `GET /suppliers` | Sí | Sí (RF-11: filtrar el stock por proveedor) |
| `POST /suppliers` | Sí | No (403 `FORBIDDEN`; RF-07: el alta de prenda es de la jefa) |
| `POST /stock-movements` | Sí | No (403 `FORBIDDEN`) |
| `GET /stock-movements` | Sí | Sí (4.9: "Ver historial de movimientos de stock") |
| `GET /sales` con filtros | Sí | Sí (§8 #9, **a confirmar**: §9 J3) |
| `GET /sales/summary` | Sí | Sí (4.9: "Ver resumen del día") |
| `GET /sales/monthly` | Sí | No (4.9: "Ver ventas por mes") |
| `GET /exports/*` | Sí | No (4.9: "Gestionar usuarias y exportar datos") |
| `GET /legacy-stock` (HU-17) | Sí | No (403 `FORBIDDEN`; RF-16: "a la jefa") |
| `GET /suppliers` y filtros por proveedor | Sí | Sí (CA-29.2) |
| `POST /suppliers` | Sí | No (403 `FORBIDDEN`) |

---

## 5. `code` nuevos del Sprint 4

Mismo formato que el Sprint 1 (§5 de su contrato). Se reusan `VARIANT_NOT_AVAILABLE`, `DUPLICATE_ITEM` e
`INSUFFICIENT_STOCK` del Sprint 3, con el mismo significado.

| `code` | Status | Cuándo |
|---|---|---|
| `UNASSIGNED_SIZE_NOT_ALLOWED` | 400 | Alta de prenda o variante con el talle "Sin talle" (§3.7) |
| `SUPPLIER_NAME_TAKEN` | 409 | Alta de un proveedor con un nombre que ya existe (§3.10.1) |
| `SUPPLIER_NOT_FOUND` | 400 | Prenda con un proveedor inexistente o dado de baja (§3.10.2) |
| `CASH_ONLY_ITEM` | 400 | Venta o preview con crédito que lleva una prenda "solo contado" (§3.10.3 y §3.11.1), o con seña, a cuenta o a prueba (S7) |
| `DUPLICATE_QUANTITY_PRICE` | 400 | Dos precios para la misma cantidad (§3.11.2) |

---

## 6. Cambios al esquema

- **HU-16, dos migraciones nuevas:** `size_kind_unassigned`, con `ALTER TYPE "SizeKind" ADD VALUE 'UNASSIGNED'`, y
  después `talle_sin_talle`, con el `INSERT` del talle "Sin talle". Van separadas porque PostgreSQL no deja usar un
  valor nuevo de un enum en la misma transacción que lo agrega.
- La rama `feature/HU-25-importar-planilla` tiene una migración vieja (`20261210170000_import_planilla`) que
  además hacía opcionales los precios efectivo y tarjeta. **No se usa** (§8 #19): su fecha es anterior a
  `cost_opcional` y el costo ya es opcional.
- HU-12, HU-13 y HU-14 no cambian el esquema: `stock_movements` y `sales` ya tienen lo que hace falta. Si al
  programar los filtros hace falta un índice, va en una migración nueva de esa historia y se avisa.
- **HU-29, segunda parte, migración nueva** (`precios_por_cantidad`): tabla `product_quantity_prices` y
  `product_price_history.quantity_prices jsonb not null default '[]'`. Ver `docs/modelo-de-datos.md`.
- **HU-17, migración nueva** (`planilla_vieja`): enum `LegacySeason` y tabla `legacy_stock` (`id`, `season`,
  `sheet_row`, `article`, `received`, `sold`, `price`, `remaining`), única por temporada y fila.
- **HU-29, migración nueva** (`proveedor_y_solo_contado`), como `docs/modelo-de-datos.md` "Propuesto el
  21/12" (aprobado por jazmin el 21/12):
  - tabla `suppliers` (`id`, `name`, `active` por defecto `true`, `created_at`) con índice único en
    `lower(name)`, a mano en el `migration.sql`;
  - `products.supplier_id` opcional, con FK a `suppliers` e índice;
  - `products.cash_only boolean not null default false`;
  - `products.card_price` y `products.card_surcharge_pct` pasan a opcionales, con
    `CHECK (cash_only = (card_price IS NULL))` y `CHECK ((card_price IS NULL) = (card_surcharge_pct IS NULL))`;
  - `product_price_history.card_price` y `card_surcharge_pct` pasan a opcionales, con el mismo
    `CHECK ((card_price IS NULL) = (card_surcharge_pct IS NULL))`;
  - la FK `products.supplier_id` es `ON DELETE RESTRICT`: los proveedores no se borran.

  Las prendas que ya existen quedan `cash_only = false`, sin proveedor y con sus precios: no se toca ningún dato.

---

## 8. Decisiones del Sprint 4 (propuestas)

Ninguna sale del plan: las propone este borrador. **Ninguna está aprobada** hasta que jazmin lo diga. Mismo
número que `HISTORIAS_SPRINT_4.md`, sección 2. **Excepción:** las #23 a #31, de HU-29, están
**aprobadas por jazmin (21/12/2026)**, igual que las #32 y #33. También las #14 a #21 y
#34 a #40, de HU-16 (§9 J8).

| # | Tema | Propuesta | Por qué |
|---|---|---|---|
| 1 | Ingresos y ajustes | Un endpoint `POST /stock-movements` con `type` (`RESTOCK` o `ADJUSTMENT`), un motivo y de 1 a 50 variantes, en una transacción | Cuando llega mercadería entran varios talles juntos con el mismo motivo |
| 2 | Motivo | Obligatorio en los dos tipos, de 1 a 200. La pantalla propone "Compra a proveedor" en el ingreso, como la demo | RF-13: "indicando el motivo" |
| 3 | Ajuste | Con signo: puede sumar o restar. No puede dejar el stock negativo (409 `INSUFFICIENT_STOCK`) | La demo solo resta, pero un conteo también puede dar de más. RNF-08 |
| 4 | Dadas de baja | No se cargan ingresos ni ajustes a variantes o prendas dadas de baja (400 `VARIANT_NOT_AVAILABLE`). Para volver a usar un talle, se reactiva con el alta de variante (S2 #17) | Igual que vender (S3 CA-07.7) |
| 5 | Devolución de clienta | No es un tipo de movimiento: una devolución o un cambio se hace anulando la venta (S3 #11). La opción "Devolución de clienta" de la demo no se toma. Sin vales | RF-25 dice que la anulación se usa para cambios; P4 del Sprint 3 |
| 6 | Historial | Todas ven todos los movimientos, también los de prendas dadas de baja. 50 por página (hasta 100), el más nuevo primero | Es historial (RNF-09); la tabla 4.9 se lo da a todas |
| 7 | Filtros del historial | Prenda, variante, tipo, canal (local o Córdoba, como el filtro "Origen" de la demo) y rango de fechas | Los de la demo, más fechas para que no traiga todo |
| 8 | Historial de ventas | Se amplía `GET /sales` del Sprint 3 con `from`/`to`, vendedora, medio, canal y estado. Rango de hasta 366 días | RF-27. No hace falta otro endpoint |
| 9 | Quién ve el historial de ventas | Todas, como ya pasa con `GET /sales?date=` (S3 #9). **A confirmar por jazmin** (§9 J3) | La historia dice "como jefa", pero la empleada ya puede pedir cualquier día |
| 10 | Resumen del día | `GET /sales/summary`, para todas: total, cantidad, por medio y por canal; anuladas aparte. Cuenta por la fecha de la venta | RF-39 y tabla 4.9 |
| 11 | Ventas por mes | **Aprobada por jazmin en HU-14.** `GET /sales/monthly?year=`, solo jefa: total, cantidad, ticket promedio, contra el mes anterior, por medio y Córdoba aparte, como la demo. Sin anuladas | RF-40. El ticket y la variación los calcula el backend |
| 12 | Medios en el mes | **Aprobada por jazmin en HU-14.** Cada medio por separado (efectivo, débito, crédito, transferencia, QR). La demo junta débito y crédito como "tarjeta": no se toma | Débito va a precio efectivo y crédito a precio tarjeta: juntarlos confunde |
| 13 | Exportar | **Excel (`.xlsx`)**, con la dependencia `write-excel-file` (aprobada por jazmin en HU-13). Dos archivos: prendas y stock, y ventas de un rango. Con costo y recargo: es solo de la jefa | RF-41. Montos y fechas como número y fecha, para poder sumarlos y ordenarlos en Excel. `write-excel-file` (MIT, 2 dependencias) en vez de `exceljs` (más pesada) o `xlsx` de npm (vieja y con fallas conocidas) |
| 14 | Talle de la planilla | Talle "Sin talle" (kind `UNASSIGNED`), al final de la lista. Solo lo usa la importación: el alta de prendas no lo acepta | Plan v0.5, RF-15 y glosario ("variante sin talle"). Reemplaza al "Sin asignar" de la rama vieja (S2 #16) |
| 15 | Cómo se importa | Script `npm run db:import`, con prueba sin guardar y `--apply`, todo en una transacción, desde la PC de jazmin. Si el código ya existe en la base, la fila se saltea (no pisa nada) | Es una sola vez; Render free no tiene consola. Correrlo dos veces no duplica |
| 16 | Código | Tal cual la planilla, sin espacios en los bordes y en mayúsculas (S2 #1). No se unifican `CB-01-01` y `CB01-01`. Si dos filas quedan con el mismo código, se saltea la segunda y se avisa | Unificar cambia el código que está pegado en la prenda |
| 17 | Categoría | Sale del **grupo del código** (`CB01-…` y `CB-01-…` → grupo 01), con un CSV de equivalencias grupo → categoría que arma jazmin con la jefa (§9 P2). La columna CATEGORIA de la planilla va al nombre, no a la categoría | La columna CATEGORIA tiene 446 valores distintos ("REMERA", "REME MORLEY EMI"…): es más un nombre corto que una categoría. Hay unos 46 grupos |
| 18 | Nombre | CATEGORIA + " " + DESCRIPCION, sin espacios dobles, como está escrito (hasta 120). Si falta la descripción, solo CATEGORIA | Las dos columnas juntas describen la prenda ("JEAN WID LEG NEGRO…") |
| 19 | Sin precio | Las prendas sin precio efectivo ni tarjeta (23, 5 con stock) **no se importan**: la prueba las lista para que la jefa complete la planilla o las cargue a mano. Los precios siguen obligatorios | Hacerlos opcionales (como la rama vieja) obliga a cambiar ventas, stock y precios |
| 20 | Precios | Salvo solo contado (#36). Efectivo y tarjeta tal cual. `cardSurchargePct` = (tarjeta ÷ efectivo − 1) × 100, con 2 decimales. Sin precio tarjeta: efectivo × 1,35 redondeado a $10, con 35% (S2 #8). Promo vacía o 0: sin promo. Costo vacío o 0: sin costo (S2 #7). Avisa las promos mayores o iguales al efectivo | En la planilla el % varía (35, 33,3, 28…); así cada prenda guarda su recargo |
| 21 | Stock | CANTIDAD vacía = 0. Con stock > 0: una variante "Sin talle", sin color, con ese stock y su movimiento `INITIAL_LOAD` ("Importado de la planilla"). Con stock 0 o vacío: la prenda no se importa y se lista (§9 P3, respondida por la clienta) | RF-15. Cuando vuelva a entrar una de esas prendas, la jefa la da de alta con sus talles |
| 22 | Planilla vieja | **Opción B, elegida por jazmin (22/12/2026):** se importan temporada, artículo, cantidades y precio a una tabla y se muestran con búsqueda, como la demo (§3.9). Los números van como están; entran solo las filas con código CB y algún dato. La opción A (enlace de solo lectura en Google Drive) quedó descartada | RF-16 pide solo lectura; los nombres de clientas de la planilla no se copian (RNF-13). Aprobada |
| 23 | Proveedor como tabla | **Aprobada por jazmin (21/12).** Tabla `suppliers` y `products.supplier_id` opcional | Para que el filtro no se parta por cómo se escribió el nombre. "Fuera de alcance" sigue igual: del proveedor solo se guarda el nombre (sin pedidos, pagos ni cuentas) |
| 24 | Alta de proveedores | **Aprobada por jazmin (21/12).** `POST /suppliers` aparte, solo jefa. La pantalla de la prenda ofrece los que existen y deja crear uno nuevo | `docs/modelo-de-datos.md`: "La pantalla ofrece los que ya existen y deja crear uno nuevo". Un endpoint aparte evita que un error en la prenda deje un proveedor creado a medias |
| 25 | Nombre del proveedor | **Aprobada por jazmin (21/12).** De 1 a 60, sin espacios en los bordes y con los del medio de a uno, único sin importar mayúsculas. Se guarda como se escribió la primera vez | Así "Mayorista X" y "mayorista  x " son el mismo |
| 26 | Editar o dar de baja proveedores | **Aprobada por jazmin (21/12).** Fuera de esta historia. `active` queda en el esquema, siempre `true` | CA-29.1 y CA-29.2 no lo piden; se suma si la jefa lo necesita |
| 27 | "Solo contado" sin precio tarjeta | **Aprobada por jazmin (21/12).** Con `cashOnly`, `cardPrice` y `cardSurchargePct` en `null`; si se mandan, 400. El CHECK lo asegura en la base | RF-07: "no tienen precio tarjeta". CA-29.3 |
| 28 | Volver a prenda común | **Aprobada por jazmin (21/12).** Se calcula el precio tarjeta como en un alta (S2 §8 #8), con el % que venga o el de `store_settings` | No queda guardado el % viejo; sin precio tarjeta la prenda rompería el CHECK |
| 29 | Preview con crédito | **Aprobada por jazmin (21/12).** `POST /sales/preview` con `CARD` y una prenda "solo contado" da `CASH_ONLY_ITEM`, igual que la venta | La pantalla se entera antes de cobrar |
| 30 | Exportar | **Aprobada por jazmin (21/12).** Precio tarjeta y % vacíos en "solo contado". Sin columnas nuevas | Las columnas de HU-13 están aprobadas; sumar "Proveedor" se decide aparte (§9 J7) |
| 31 | Medios permitidos con "solo contado" | **Reemplazada por la #32.** Era provisoria: solo se bloqueaba `CREDIT` hasta que la clienta contestara P5 | Es lo que hace hoy el PR #35 |
| 32 | HU-29: medios con "solo contado" | **Reemplazada por la #41 (23/12).** Era: solo `CASH` y `QR`, solos o combinados | Respuesta de la clienta a P5 (21/12) |
| 33 | HU-29: precios por cantidad | **Aprobada por jazmin (21/12).** La jefa carga el total por cantidad (§3.11.2) | CB104-01: una sale $4.000 y 2 salen $7.000. Con la promo de hoy, una sola se cobraría $3.500 |
| 34 | HU-16: 105-05 | Sin caso especial en el código. La clienta lo corrige en la planilla y entra como cualquier fila. Si el día de la carga no lo corrigió, se corre con `--skip CB105-05` y se carga después volviendo a correr el script | La planilla dice 10 unidades y la nota de al lado, 7 pantalones y 7 sacos: no hay que adivinar |
| 35 | HU-16: PROVEEDOR | Nombre normalizado como la #25. Si existe, sin importar mayúsculas, se usa ese; si no, se crea en la misma transacción. Vacío o solo un número = sin proveedor. No se unifican nombres parecidos: se listan al final | Hay 138 nombres distintos, varios repetidos mal escritos ("FREDOM", "FREDON", "FREDPM"). La app todavía no edita proveedores: conviene corregirlos antes en la planilla |
| 36 | HU-16: "solo contado" | El **grupo 104** (ofertas) entra siempre como `cashOnly` y **sin promo**. El 2 por $7.000 lo carga la jefa en la app (§3.11). También entran como `cashOnly` los códigos indicados con `--cash-only` que no tengan precio tarjeta, conservando su promo. En ambos casos, precio tarjeta y recargo quedan en `null`. Las demás filas sin precio tarjeta siguen la #20 (35%) | Decisión de jazmin: la jefa completará los precios de tarjeta de las ocho prendas seleccionadas desde la app. Los códigos reales quedan fuera del repo |
| 37 | HU-16: usuaria | `--user` obligatorio, tiene que ser una `OWNER` activa | Elegir "la primera jefa" podría firmar con otra persona |
| 38 | HU-16: categorías | Grupo sin equivalencia: la fila se saltea y se lista. Categoría que no está en la app: se crea. `NO IMPORTAR` para el grupo 12 | Los nombres ya los confirmó la clienta. Un grupo olvidado se ve en la prueba y se agrega al archivo |
| 39 | HU-16: formato del CSV | Separador y montos como dice §3.8, con `csv-parse` | En la planilla hay formatos de moneda distintos y 2 precios escritos como texto ("$9600") |
| 40 | HU-16: rama y orden | Rama nueva desde `main`: HU-29 ya está (PR #35). Orden: programar HU-16 → §3.11 → carga real | El script no depende de los precios por cantidad; la oferta en el local, sí |
| 41 | HU-29: medios con "solo contado" | **Pedida por jazmin (23/12).** `CASH`, `QR`, `DEBIT` y `TRANSFER`, solos o combinados, al mismo precio (§3.11.1). Crédito, seña, a cuenta y a prueba no se aceptan; las señas y pruebas ya cargadas se cobran, se devuelven o se cancelan igual. Reemplaza la #32 | En el local las ofertas también se pagan con transferencia y débito |

---

## 9. Preguntas abiertas

### 9.1 Para jazmin

| # | Pregunta | Propuesta |
|---|---|---|
| J1 | ¿Aprobás las decisiones #1 a #21? | — |
| J2 | Fechas del sprint: el Sprint 3 terminó el 17/12, antes de tiempo. ¿El Sprint 4 arranca ya o el 25/12? | Arrancar ya |
| J3 | ¿La empleada ve el historial de ventas con filtros, o solo el día como hoy? (#9) | Todas, como hoy |
| J4 | Planilla vieja: ¿opción A (enlace de solo lectura) o B (tabla en la app)? (#22) | A. **Respondida por jazmin (22/12/2026): B, tabla en la app** |
| J5 | El menú pasa a 8 pestañas. En el celular, ¿se deja la barra que se desliza o va un menú desplegable? (HU-15) | Dejar la barra. **Respondida por jazmin (20/12/2026): se deja la barra que se desliza** |
| J6 | ¿Se borra la rama `feature/HU-25-importar-planilla`? (§6) | Sí, al terminar HU-16 |
| J7 | ¿Aprobás las decisiones #24 a #30 de HU-29? ¿El Excel de prendas suma la columna "Proveedor"? (#30) | Aprobarlas; la columna, después. **Respondida por jazmin (21/12/2026): aprobadas, sin columna nueva** |
| J8 | HU-16: ¿aprobás las decisiones #14 a #21 y #34 a #40? **Respondida (21/12):** aprobadas. Primero HU-16, después §3.11 | — |

### 9.2 Para la clienta

| # | Pregunta | Historia |
|---|---|---|
| P1 | En "Ventas por mes", ¿quiere ver los meses de la planilla? **Respondida:** sí. HU-14 queda con lo vendido desde la app y lo anterior va en HU-31 | HU-14, HU-31 |
| P2 | Nombre de la categoría de cada grupo de código. **Respondida:** lista confirmada en [`../PREGUNTAS_CLIENTA.md`](../PREGUNTAS_CLIENTA.md); el grupo 12 no se importa y el 18 es "Pantalones engomados"; el 105-05 lo corrige la clienta en la planilla (pantalón y saco) y avisa cómo quedó | HU-16 |
| P3 | Las 208 prendas con stock 0 de la planilla. **Respondida:** no se importan (#21) | HU-16 |
| P4 | 23 prendas no tienen precio (5 con stock): ¿los completa en la planilla antes de importar? | HU-16 |
| P5 | Ofertas "solo contado": ¿además de efectivo y QR, también débito o transferencia? **Respondida (21/12):** no, solo efectivo o QR (#32). **Cambió el 23/12:** sí, los dos (#41) | HU-29 |
