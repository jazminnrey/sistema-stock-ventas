# Contrato de API — Sprint 3

**Versión:** v1 BORRADOR (17/12/2026). Describe la API de HU-07 a HU-11 (ventas, medios de pago, pago mixto,
anulación y ventas de Córdoba). **Las decisiones de la §8 están marcadas *propuesta*: no están aprobadas.**
Hasta que jazmin las apruebe (y la clienta conteste los pendientes de la §9), no se programa lo que dependa de
ellas.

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
type PaymentMethod = 'CASH' | 'DEBIT' | 'CREDIT' | 'TRANSFER' | 'QR' | 'VOUCHER'   // RF-23

// Lo que se pide al cargar el carrito
interface SaleItemInput {
  variantId: number
  quantity: number         // entero de 1 a 999
}

interface SalePaymentInput {
  method: PaymentMethod
  amount: number           // > 0, hasta 2 decimales
  installments?: 1 | 3     // obligatorio con CREDIT; prohibido con los demás
  reference?: string       // hasta 60: número de vale, comprobante, etc.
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
  installments: 1 | 3 | null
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
}
```

Ninguna respuesta de este contrato lleva costo ni % de recargo, para ninguna de las dos (RF-19).

---

## 3. Detalle

### 3.1 `POST /sales/preview` (RF-18, RF-22) — *propuesta §8 #6*

Calcula precios y total **sin guardar nada**, para que la pantalla muestre el total antes de cobrar. El
precio lo decide el backend: el front no hace la cuenta.

| Campo | Tipo | Reglas |
|---|---|---|
| `items` | `SaleItemInput[]` | obligatorio, de 1 a 50 líneas, sin repetir `variantId` |
| `priceList` | `PriceList` | obligatorio |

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

**Lista de precios** (RF-18, §8 #1 y #2): sale de los medios de pago.

| Medios de la venta | `priceList` | Precio de cada línea |
|---|---|---|
| Solo efectivo, débito, transferencia, QR y/o vale | `CASH` | `promoPrice` si la prenda tiene promo; si no, `cashPrice` (§8 #3) |
| Solo crédito | `CARD` | `cardPrice` (con 1 o 3 cuotas, §9 P1) |
| Crédito junto con otro medio | — | **Pendiente con la clienta (§9 P2).** Mientras tanto: 400 `CREDIT_MIX_NOT_ALLOWED` (§8 #7) |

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
| Crédito con otro medio (provisorio) | 400 | `CREDIT_MIX_NOT_ALLOWED` | "Por ahora el crédito no se puede combinar con otro medio de pago" |
| Validación (incluye cuotas que no son 1 o 3, o cuotas en un medio que no es crédito) | 400 | `VALIDATION_ERROR` | `string[]` |

Los montos de los mensajes van en pesos como en pantalla (`$ 12.000`).

### 3.3 `GET /sales` (todas) — *propuesta §8 #9*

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
| `GET /sales`, `GET /sales/:id` | Sí | Sí (§8 #9, *propuesta*) |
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
| `CREDIT_MIX_NOT_ALLOWED` | 400 | Crédito con otro medio, hasta que la clienta conteste (§9 P2). Provisorio |
| `SALE_NOT_FOUND` | 404 | La venta del `:id` no existe |
| `SALE_ALREADY_VOIDED` | 409 | Anular una venta ya anulada |

---

## 6. Cambios al esquema

**Ninguno** (*propuesta*). Las tablas `sales`, `sale_items` y `sale_payments` y sus CHECK ya están en la
migración inicial (HU-01): montos positivos, cuotas 1 o 3 solo con crédito, anulada con fecha, quién y motivo.
El valor `PROMO` de `PriceList` queda sin usar (§8 #4). Si la respuesta de la clienta sobre P1 o P2 pide
guardar algo más (por ejemplo, un recargo por cuotas), va en una migración nueva de la historia que lo
necesite, después de sumarlo a este contrato.

---

## 8. Decisiones del Sprint 3

Ninguna sale del plan: se proponen para este sprint. **Todas son *propuesta* hasta que jazmin las apruebe.**
Mismo número que `HISTORIAS_SPRINT_3.md`, sección 2.

| # | Tema | Propuesta | Por qué |
|---|---|---|---|
| 1 | Lista de precios | La decide el backend según los medios de pago (tabla de §3.2). La pantalla no manda precios | RF-18; en la demo el precio lo calcula el navegador y CLAUDE.md dice que en la app lo hace el backend |
| 2 | Vale / gift card | Va a precio efectivo, como en la demo. El vale es solo un medio de pago con su número en `reference`: no se controla saldo ni vencimiento | RF-18 no dice a qué precio va el vale (§9 P4). Un control de vales sería un módulo nuevo que el plan no tiene |
| 3 | Promo | Con lista `CASH`, si la prenda tiene promo se cobra la promo. Con `CARD`, el precio tarjeta (§9 P3) | Así lo hace la demo; RF-07 dice que la promo la fija la jefa y no hay descuentos en el momento |
| 4 | `priceList` | Se guarda por venta (`CASH` o `CARD`). `PROMO` no se usa: una venta puede mezclar prendas con y sin promo, y el precio de cada línea ya queda en `unitPrice` | Evita cambiar el esquema |
| 5 | Línea | Se guarda `unitPrice` y `lineTotal` del momento (RF-20). Sin redondeos: los precios ya están en pesos | RF-20 |
| 6 | Preview | `POST /sales/preview` calcula precios y total sin guardar, para mostrar el total antes de cobrar | Que el precio salga siempre del backend, también en pantalla |
| 7 | Crédito con otro medio | Hasta que la clienta conteste (§9 P2), no se permite: 400 `CREDIT_MIX_NOT_ALLOWED`. Sí se permite mezclar medios a precio efectivo (efectivo + transferencia, etc.) | No inventar un precio; lo demás de RF-24 se puede usar ya |
| 8 | Pagos | De 1 a 4 por venta, sin repetir medio. Crédito pide 1 o 3 cuotas | Alcanza para "mitad y mitad" y evita cargar dos veces lo mismo |
| 9 | Listado de ventas | `GET /sales` mínimo (por día, paginado) para todas, y `GET /sales/:id` para todas | La jefa necesita encontrar la venta para anularla (HU-10) y la empleada ver la que cargó. El historial con filtros es HU-13 |
| 10 | Anular con variante dada de baja | Devuelve el stock igual | Si no, el stock se perdería sin movimiento |
| 11 | Anulación parcial | No hay: se anula la venta entera. Un cambio = anular y cargar una venta nueva | RF-25 habla de anular la venta. La devolución con vale queda para preguntar (§9 P4) |
| 12 | Concurrencia | Se bloquean las variantes en orden de `id` dentro de la transacción; el CHECK `stock >= 0` es la última defensa | RF-22 y RNF-08 con dos empleadas vendiendo a la vez |
| 13 | Venta de Córdoba | Misma pantalla y endpoint con `channel = CORDOBA` y `notes` opcional. El sistema no controla que la jefa haya avisado | RF-26: "cuando la jefa avisa" es un paso fuera de la app |

---

## 9. Pendientes con la clienta

Mientras no contesten, lo que depende de cada punto no se programa (o se programa con la regla provisoria
que dice la tabla, si jazmin la aprueba).

| # | Pregunta | Regla provisoria propuesta | Historia |
|---|---|---|---|
| P1 | ¿3 cuotas cuesta lo mismo que el precio tarjeta o lleva otro recargo? (RF-18) | 1 y 3 cuotas al precio tarjeta | HU-08 |
| P2 | Si pagan parte en efectivo (o débito, transferencia, QR) y parte con crédito, ¿qué precio se cobra? (RF-18, RF-24) | No se permite: `CREDIT_MIX_NOT_ALLOWED` | HU-09 |
| P3 | Si una prenda tiene promo y la pagan con crédito, ¿va a promo, a precio tarjeta o a promo con recargo? | Precio tarjeta | HU-08 |
| P4 | ¿A qué precio va el vale / gift card? ¿Hay que llevar el saldo de los vales o alcanza con anotar el número? ¿Una devolución genera un vale en la app? | Precio efectivo; solo el número; la devolución no genera vale | HU-08, HU-10 |
| P5 | ¿Quieren un aviso al vender cuando una prenda queda con poco stock o agotada? | No hay aviso en la venta (se ve en Stock, HU-06) | HU-07 |
