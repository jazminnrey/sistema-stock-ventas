# Contrato de API — Sprint 3

**Versión:** v4 (17/12/2026). v4: `creditAmount` en el preview, para la cuota de un pago mixto (§8 #14).
v3 (17/12/2026): valor de cada cuota en el preview y en los pagos con crédito (§8 #14).
v2 (16/12/2026). Describe la API de HU-07 a HU-11 (ventas, medios de pago, pago mixto,
anulación y ventas de Córdoba). Las decisiones de la §8 están aprobadas por jazmin y las preguntas a la
clienta (§9) están contestadas. Cambios desde el borrador v1: sin vales ni gift cards; crédito en 1, 3 o 6
cuotas al precio tarjeta; crédito combinado con otro medio lleva toda la venta a precio tarjeta.

**Fuente de verdad del backend y del frontend** para todo lo de este sprint. Lo anterior sigue vigente y no
cambia:

- Sesión, usuarias y formato de error: [`../sprint-1/API_CONTRACT_SPRINT_1.md`](../sprint-1/API_CONTRACT_SPRINT_1.md).
- Prendas, variantes, precios y configuración: [`../sprint-2/API_CONTRACT_SPRINT_2.md`](../sprint-2/API_CONTRACT_SPRINT_2.md).

---

## 1. Endpoints

Todas las rutas llevan el prefijo `/api` y piden sesión.

| Método | Ruta | Quién | Historia | Sección |
|---|---|---|---|---|
| POST | `/sales/preview` | Todas | HU-07, HU-08 | §3.1 |
| POST | `/sales` | Todas | HU-07, HU-08, HU-09, HU-11 | §3.2 |
| GET | `/sales` | Todas | HU-07, HU-10 | §3.3 |
| GET | `/sales/:id` | Todas | HU-07, HU-10 | §3.4 |
| POST | `/sales/:id/void` | Jefa | HU-10 | §3.5 |

---

## 2. Tipos

```ts
type SaleChannel = 'STORE' | 'CORDOBA'                  // RF-26
type SaleStatus = 'COMPLETED' | 'VOIDED'                // RF-25
type PriceList = 'CASH' | 'CARD'                        // RF-18 (PROMO no se usa: §8 #4)
type PaymentMethod = 'CASH' | 'DEBIT' | 'CREDIT' | 'TRANSFER' | 'QR'   // RF-23 (sin vales: §8 #2)

// Lo que se pide al cargar el carrito
interface SaleItemInput {
  variantId: number
  quantity: number         // entero de 1 a 999
}

interface SalePaymentInput {
  method: PaymentMethod
  amount: number           // > 0, hasta 2 decimales
  installments?: 1 | 3 | 6 // obligatorio con CREDIT; prohibido con los demás (§9 P1)
  reference?: string       // hasta 60: número de comprobante, etc.
}

// Lo que devuelve la API
interface SaleItem {
  id: number
  variantId: number
  product: { id: number; code: string; name: string }
  size: { id: number; label: string }
  color: string            // "" = sin color
  quantity: number
  unitPrice: number        // precio cobrado en ese momento (RF-20)
  lineTotal: number        // unitPrice × quantity
}

interface SalePayment {
  id: number
  method: PaymentMethod
  amount: number
  installments: 1 | 3 | 6 | null
  installmentAmount: number | null  // con crédito: amount ÷ installments en pesos, solo para mostrar (§8 #14)
  reference: string | null
}

interface Sale {
  id: number               // sirve como número de venta
  channel: SaleChannel
  status: SaleStatus
  priceList: PriceList
  total: number            // suma de lineTotal = suma de los pagos
  notes: string | null
  seller: { id: number; name: string }
  createdAt: string        // ISO UTC
  items: SaleItem[]
  payments: SalePayment[]
  voidedAt: string | null
  voidedBy: { id: number; name: string } | null
  voidReason: string | null
}

// Fila del listado (§3.3)
interface SaleSummary {
  id: number
  channel: SaleChannel
  status: SaleStatus
  total: number
  seller: { id: number; name: string }
  createdAt: string
  itemCount: number        // suma de las cantidades
  methods: PaymentMethod[] // medios usados, sin repetir
}

interface SalePreview {
  priceList: PriceList
  items: (Omit<SaleItem, 'id'> & { available: number })[]   // available = stock actual de la variante
  total: number
  installmentAmount: number | null  // si se pidieron cuotas: (creditAmount o total) ÷ installments en pesos (§8 #14)
}
```

Ninguna respuesta de este contrato lleva costo ni % de recargo, para ninguna de las dos (RF-19).

---

## 3. Detalle

### 3.1 `POST /sales/preview` (RF-18, RF-22) — §8 #6

Calcula precios y total **sin guardar nada**, para que la pantalla muestre el total antes de cobrar. El
precio lo decide el backend: el front no hace la cuenta.

| Campo | Tipo | Reglas |
|---|---|---|
| `items` | `SaleItemInput[]` | obligatorio, de 1 a 50 líneas, sin repetir `variantId` |
| `priceList` | `PriceList` | obligatorio |
| `installments` | `1 \| 3 \| 6` | opcional, solo con `CARD`: devuelve `installmentAmount` (§8 #14). Con `CASH`: `VALIDATION_ERROR` |
| `creditAmount` | number | opcional, solo con `CARD`, > 0 y hasta 2 decimales: lo que se paga con crédito en un pago mixto. La cuota se calcula sobre este monto en vez del total. Con `CASH`: `VALIDATION_ERROR` |

**200** `SalePreview`. Errores: los mismos de §3.2 que tienen que ver con las líneas (`VARIANT_NOT_AVAILABLE`,
`DUPLICATE_ITEM`, `INSUFFICIENT_STOCK`, `VALIDATION_ERROR`).

### 3.2 `POST /sales` (RF-20 a RF-24, RF-26)

| Campo | Tipo | Reglas |
|---|---|---|
| `channel` | `SaleChannel` | opcional, por defecto `STORE`. `CORDOBA` para las ventas de Córdoba (RF-26) |
| `notes` | string | opcional, hasta 200, sin espacios en los bordes. Para Córdoba: clienta, envío, etc. |
| `items` | `SaleItemInput[]` | obligatorio, de 1 a 50 líneas, sin repetir `variantId` |
| `payments` | `SalePaymentInput[]` | obligatorio, de 1 a 4 pagos, sin repetir `method` (§8 #8) |

La usuaria, la fecha y la hora las pone el servidor (RF-21).

**Lista de precios** (RF-18, §8 #1): sale de los medios de pago.

| Medios de la venta | `priceList` | Precio de cada línea |
|---|---|---|
| Solo efectivo, débito, transferencia y/o QR | `CASH` | `promoPrice` si la prenda tiene promo; si no, `cashPrice` (§8 #3) |
| Hay un pago con crédito (solo o junto con otros medios) | `CARD` | `cardPrice` de cada prenda, aunque tenga promo (§8 #3 y #7). El mismo precio en 1, 3 o 6 cuotas (§9 P1) |

`cardPrice` es el de la prenda: su precio efectivo más el recargo que cargó la jefa (`cardSurchargePct`,
contrato S2). No se aplica otro recargo por cuotas.

**Reglas, en este orden:**

1. Cada `variantId` existe, está activa y su prenda está activa; si no, 400 `VARIANT_NOT_AVAILABLE`.
2. Dos líneas con la misma variante: 400 `DUPLICATE_ITEM`.
3. Se bloquean las variantes (en orden de `id`, para que dos ventas al mismo tiempo no se crucen) y se revisa
   el stock: si alguna no alcanza, 409 `INSUFFICIENT_STOCK` y no se guarda nada (RF-22).
4. `total` = suma de `unitPrice × quantity`. La suma de `payments.amount` tiene que dar **exactamente** el
   total; si no, 400 `PAYMENTS_TOTAL_MISMATCH` (RF-24). Si los precios cambiaron desde el preview, cae acá.
5. Todo en **una transacción** (RNF-08): la venta, sus líneas con el precio cobrado (RF-20), sus pagos, el
   descuento de stock y un `StockMovement` por línea: tipo `SALE`, `quantity` negativa, `stockAfter`,
   `saleId` y motivo "Venta #id" (o "Venta de Córdoba #id"). Si algo falla, no queda nada.

| Caso | Status | `code` | Mensaje |
|---|---|---|---|
| Creada | 201 | — | `Sale` |
| Variante inexistente, dada de baja o de una prenda dada de baja | 400 | `VARIANT_NOT_AVAILABLE` | "Esa prenda o talle ya no está disponible" |
| La misma variante en dos líneas | 400 | `DUPLICATE_ITEM` | "Esa prenda y talle ya están en la venta" |
| No alcanza el stock | 409 | `INSUFFICIENT_STOCK` | "No alcanza el stock de {prenda} talle {talle}{ color}: quedan {n}" |
| Los pagos no suman el total | 400 | `PAYMENTS_TOTAL_MISMATCH` | "Los pagos tienen que sumar {total}" |
| El mismo medio dos veces | 400 | `DUPLICATE_PAYMENT_METHOD` | "Ese medio de pago ya está en la venta" |
| Validación (incluye un medio que no está en la lista, cuotas que no son 1, 3 o 6, o cuotas en un medio que no es crédito) | 400 | `VALIDATION_ERROR` | `string[]` |

Los montos de los mensajes van en pesos como en pantalla (`$ 12.000`).

### 3.3 `GET /sales` (todas) — §8 #9

Listado mínimo para encontrar una venta (por ejemplo, para anularla). Los filtros por usuaria y medio de pago,
el resumen del día y la exportación son de HU-13 (Sprint 4).

| Parámetro | Tipo | Qué hace |
|---|---|---|
| `date` | `aaaa-mm-dd` | Ventas de ese día en hora de Argentina. Por defecto, hoy |
| `page` | number | Desde 1. Por defecto 1 |
| `pageSize` | number | De 1 a 100. Por defecto 30 |

Orden: la más nueva primero. Incluye las anuladas (con `status: 'VOIDED'`).

**200** `Page<SaleSummary>` (el `Page<T>` del contrato S2 §2).

### 3.4 `GET /sales/:id` (todas)

**200** `Sale`. 404 `SALE_NOT_FOUND`, "No existe esa venta".

### 3.5 `POST /sales/:id/void` (jefa; RF-25)

| Campo | Tipo | Reglas |
|---|---|---|
| `reason` | string | obligatorio, de 1 a 200, sin espacios en los bordes |

En **una transacción**: la venta pasa a `VOIDED` con `voidedAt`, `voidedBy` y `voidReason` (el CHECK de la
base pide los tres), y cada línea devuelve su cantidad al stock con un `StockMovement` tipo `SALE_VOID`,
`quantity` positiva, `saleId` y motivo "Anulación de la venta #id: {motivo}". Devuelve el stock aunque la
variante o la prenda estén dadas de baja hoy (§8 #10). La anulación es de la venta entera (§8 #11).

| Caso | Status | `code` | Mensaje |
|---|---|---|---|
| Anulada | 200 | — | `Sale` |
| No existe | 404 | `SALE_NOT_FOUND` | "No existe esa venta" |
| Ya estaba anulada | 409 | `SALE_ALREADY_VOIDED` | "Esa venta ya está anulada" |
| Validación | 400 | `VALIDATION_ERROR` | `string[]` |

---

## 4. Permisos (tabla 4.9 del plan)

| Endpoint | Jefa | Empleada |
|---|---|---|
| `POST /sales/preview`, `POST /sales` (local y Córdoba) | Sí | Sí |
| `GET /sales`, `GET /sales/:id` | Sí | Sí, las de todas (§8 #9) |
| `POST /sales/:id/void` | Sí | No (403 `FORBIDDEN`) |

---


## 5. `code` nuevos del Sprint 3

Mismo formato que el Sprint 1 (§5 de su contrato).

| `code` | Status | Cuándo |
|---|---|---|
| `VARIANT_NOT_AVAILABLE` | 400 | Una línea pide una variante inexistente, dada de baja o de una prenda dada de baja |
| `DUPLICATE_ITEM` | 400 | La misma variante en dos líneas |
| `INSUFFICIENT_STOCK` | 409 | Alguna variante no tiene stock suficiente (RF-22) |
| `PAYMENTS_TOTAL_MISMATCH` | 400 | La suma de los pagos no da el total (RF-24) |
| `DUPLICATE_PAYMENT_METHOD` | 400 | El mismo medio de pago dos veces |
| `SALE_NOT_FOUND` | 404 | La venta del `:id` no existe |
| `SALE_ALREADY_VOIDED` | 409 | Anular una venta ya anulada |

---

## 6. Cambios al esquema

Las tablas `sales`, `sale_items` y `sale_payments` y sus CHECK ya están en la migración inicial (HU-01):
montos positivos, cuotas solo con crédito, anulada con fecha, quién y motivo. Un solo cambio:

- **HU-08, migración nueva:** el CHECK `sale_payments_installments` pasa a aceptar 1, 3 o 6 cuotas con crédito
  (hoy acepta 1 o 3). Se reemplaza el CHECK en el `migration.sql` nuevo; la migración inicial no se edita.

Quedan sin usar, sin migración: el valor `PROMO` de `PriceList` (§8 #4) y el valor `VOUCHER` de
`PaymentMethod` (§8 #2). La API no los acepta ni los devuelve.

---

## 8. Decisiones del Sprint 3

Ninguna sale del plan: se tomaron para este sprint y **están aprobadas por jazmin** (16/12/2026). Mismo número
que `HISTORIAS_SPRINT_3.md`, sección 2.

| # | Tema | Decisión | Por qué |
|---|---|---|---|
| 1 | Lista de precios | La decide el backend según los medios de pago (tabla de §3.2). La pantalla no manda precios | RF-18; en la demo el precio lo calcula el navegador y CLAUDE.md dice que en la app lo hace el backend |
| 2 | Vale / gift card | **No hay vales ni gift cards**: no son un medio de pago de la app (§9 P4) | Lo decidió jazmin |
| 3 | Promo | Con lista `CASH`, si la prenda tiene promo se cobra la promo. Con `CARD`, el precio tarjeta normal, aunque tenga promo (§9 P3) | Respuesta de la clienta; RF-07 dice que no hay descuentos en el momento |
| 4 | `priceList` | Se guarda por venta (`CASH` o `CARD`). `PROMO` no se usa: una venta puede mezclar prendas con y sin promo, y el precio de cada línea ya queda en `unitPrice` | Evita cambiar el esquema |
| 5 | Línea | Se guarda `unitPrice` y `lineTotal` del momento (RF-20). Sin redondeos: los precios ya están en pesos | RF-20 |
| 6 | Preview | `POST /sales/preview` calcula precios y total sin guardar, para mostrar el total antes de cobrar | Que el precio salga siempre del backend, también en pantalla |
| 7 | Crédito con otro medio | Se permite. Si hay un pago con crédito, **toda la venta va a precio tarjeta** (`CARD`) y los pagos suman ese total. Ejemplo: prenda de $ 10.000 efectivo / $ 13.500 tarjeta, $ 5.000 en efectivo + $ 8.500 con crédito (§9 P2) | Respuesta de la clienta |
| 8 | Pagos | De 1 a 4 por venta, sin repetir medio. Crédito pide 1, 3 o 6 cuotas, todas al mismo precio tarjeta (§9 P1) | Alcanza para "mitad y mitad" y evita cargar dos veces lo mismo |
| 9 | Listado de ventas | `GET /sales` mínimo (por día, paginado) y `GET /sales/:id`, para todas. **La empleada ve las ventas del día de todas**, no solo las suyas | La jefa necesita encontrar la venta para anularla (HU-10). Lo decidió jazmin. El historial con filtros es HU-13 |
| 10 | Anular con variante dada de baja | Devuelve el stock igual | Si no, el stock se perdería sin movimiento |
| 11 | Anulación parcial | No hay: se anula la venta entera. Un cambio = anular y cargar una venta nueva | RF-25 habla de anular la venta |
| 12 | Concurrencia | Se bloquean las variantes en orden de `id` dentro de la transacción; el CHECK `stock >= 0` es la última defensa | RF-22 y RNF-08 con dos empleadas vendiendo a la vez |
| 13 | Venta de Córdoba | Misma pantalla y endpoint con `channel = CORDOBA` y `notes` opcional. El sistema no controla que la jefa haya avisado | RF-26: "cuando la jefa avisa" es un paso fuera de la app |
| 14 | Valor de cada cuota | Lo calcula el backend: monto del pago con crédito ÷ cuotas, redondeado a pesos (desde 50 centavos, hacia arriba). Va en el preview (`installmentAmount`, si se mandan `installments`; en un pago mixto, sobre `creditAmount`) y en cada `SalePayment` con crédito. Es solo para mostrar: no se guarda y la venta registra el total y las cuotas; lo que cobra cada cuota lo define el posnet | Lo pidió jazmin (17/12/2026), para que la pantalla diga "3 cuotas de $ …" sin hacer cuentas |

---

## 9. Respuestas de la clienta

Contestadas el 16/12/2026.

| # | Pregunta | Respuesta | Historia |
|---|---|---|---|
| P1 | ¿Las cuotas llevan otro recargo? (RF-18) | Crédito en 1, 3 o 6 cuotas, todas al precio tarjeta: efectivo + el recargo que cargó la jefa en la prenda. Sin recargo extra por cuotas | HU-08 |
| P2 | Parte en efectivo (o débito, transferencia, QR) y parte con crédito, ¿qué precio? (RF-18, RF-24) | Toda la venta a precio tarjeta (§8 #7) | HU-09 |
| P3 | Prenda con promo pagada con crédito, ¿qué precio? | Precio tarjeta normal | HU-08 |
| P4 | Vales y gift cards | No se tienen en cuenta: no hay vales en la app (§8 #2) | HU-08, HU-10 |
| P5 | ¿Aviso al vender cuando una prenda queda con poco stock o agotada? | No: alcanza con verlo en Stock (HU-06) | HU-07 |
