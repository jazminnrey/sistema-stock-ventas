# Contrato de API — Sprint 5 · HU-10 y HU-26

**Versión:** v1, **aprobada por jazmin el 22/12/2026** (la parte 1). Reemplaza al borrador v0.1. Las decisiones de la §8 salen de las respuestas de la clienta
([`../PREGUNTAS_CLIENTA.md`](../PREGUNTAS_CLIENTA.md)) y de las de jazmin del 22/12; lo marcado *propuesta* en la
§8 se aprobó junto con el contrato. La §7 (parte 2) se detalló el 24/12/2026, a pedido de jazmin.

Sigue vigente lo de los sprints 1 a 4 que acá no se cambia. Para cambios y devoluciones, este contrato reemplaza la
decisión 11 del Sprint 3 y la 5 del Sprint 4 ("anular y volver a vender"). La anulación queda para ventas mal cargadas.

**HU-26 va en partes, cada una con su PR:**

| Parte | Qué incluye | Estado |
|---|---|---|
| 1 | Feriados, cambios y devoluciones, stock, cobro de la diferencia, emisión del saldo, reportes | Este contrato |
| 2 | Usar el saldo a favor en una venta | §7 |
| 3 | Corregir o anular un cambio | No se hace (§8 #6) |

## 1. Endpoints (parte 1)

Prefijo `/api`, todos con sesión.

| Método | Ruta | Quién | Sección |
|---|---|---|---|
| GET | `/closed-days?year=` | Jefa | §3.1 |
| POST | `/closed-days` | Jefa | §3.1 |
| DELETE | `/closed-days/:date` | Jefa | §3.1 |
| GET | `/exchanges/candidates?q=&date=` | Todas | §3.2 |
| POST | `/exchanges/preview` | Todas | §3.3 |
| POST | `/exchanges` | Todas | §3.4 |
| GET | `/exchanges/:id` | Todas | §3.5 |
| GET | `/exchanges?unlinked=` | Jefa | §3.5 |
| GET | `/store-credits?q=`, `/store-credits/:id` | Todas (el teléfono, solo la jefa) | §3.6 |
| POST | `/sales` (cambia: guarda cómo se cobró cada línea) | Todas | §3.7 |
| POST | `/sales/:id/void` (cambia: no anula una venta con cambios) | Jefa | §3.7 |
| GET | `/sales/:id`, `/sales/summary`, `/sales/monthly`, `/stock-movements` (cambian) | Como hoy | §3.7 |

La empleada recibe 403 `FORBIDDEN` en lo que es solo de la jefa. Ninguna respuesta lleva costo ni % de recargo.

## 2. Tipos

`SalePaymentInput`, `SalePayment`, `PriceList` y `Page<T>` son los del Sprint 3 (§2) y Sprint 2 (§2).

```ts
interface ClosedDay { date: string; name: string }            // date: aaaa-mm-dd

/** Cómo se cobró una línea de venta. null = venta anterior a esta historia: no se sabe. */
type PriceKind = 'REGULAR' | 'PROMO' | 'QUANTITY' | 'CASH_ONLY';

type CandidateStatus =
  | 'ELIGIBLE'    // se puede cambiar
  | 'UNKNOWN'     // no se sabe si fue promoción: decide la empleada
  | 'EXCLUDED'    // promoción, precio por cantidad u oferta "solo contado"
  | 'EXPIRED'     // pasó el plazo
  | 'EXCHANGED';  // ya se cambiaron todas las unidades

interface Candidate {
  saleId: number; saleItemId: number; createdAt: string;
  customerName: string | null; // solo en compras a cuenta o con seña
  variant: ExchangeVariant;
  quantity: number;            // vendidas
  remainingQuantity: number;   // las que todavía se pueden cambiar
  unitPrice: number;           // lo que se pagó por cada una
  priceKind: PriceKind | null;
  lastDay: string;             // último día para cambiar, aaaa-mm-dd
  status: CandidateStatus;
}

interface ExchangeVariant {
  id: number;
  product: { id: number; code: string; name: string };
  size: { id: number; label: string };
  color: string;
}

type ExchangeInput = {
  /** Con venta: las líneas de esa venta. Sin venta (null): variante e importe reconocido. */
  saleId: number | null;
  returns:
    | { saleItemId: number; quantity: number }[]
    | { variantId: number; quantity: number; recognizedUnitPrice: number }[];
  deliveries: { variantId: number; quantity: number }[];      // vacío = devolución sin reemplazo
  priceList: 'CASH' | 'CARD' | null;                          // null solo sin entregas
}

type CreateExchangeInput = ExchangeInput & {
  requestId: string;           // UUID, uno por cada vez que se aprieta "Confirmar" (§3.4)
  reason: string;
  amountDue: number;           // los dos importes que mostró la cotización
  creditToIssue: number;
  payments: SalePaymentInput[];
  holder?: { name: string; phone: string };                   // solo si queda saldo
}

interface ExchangeLine { variant: ExchangeVariant; quantity: number; unitPrice: number; lineTotal: number }

interface ExchangePreview {
  saleId: number | null;
  priceList: 'CASH' | 'CARD' | null;   // la que se aplicó: puede no ser la pedida (§4.3)
  returns: (ExchangeLine & { saleItemId: number | null })[];
  deliveries: (ExchangeLine & { available: number })[];
  returnedTotal: number; deliveredTotal: number;
  amountDue: number; creditToIssue: number;                   // nunca los dos mayores que 0
}

interface Exchange {
  id: number; saleId: number | null; reason: string;
  user: { id: number; name: string }; createdAt: string;
  priceList: 'CASH' | 'CARD' | null;
  returns: (ExchangeLine & { saleItemId: number | null })[];
  deliveries: ExchangeLine[];
  returnedTotal: number; deliveredTotal: number;
  amountDue: number; creditIssued: number;
  payments: SalePayment[];
  storeCredit: { id: number; originalAmount: number; expiresOn: string } | null;
}

interface StoreCredit {
  id: number;                  // el número que va en el papel
  exchangeId: number;
  holderName: string;
  holderPhone?: string;        // solo para la jefa
  originalAmount: number; availableAmount: number;
  issuedAt: string; issuedBy: { id: number; name: string };
  expiresOn: string;           // aaaa-mm-dd, inclusive
  status: 'AVAILABLE' | 'EXPIRED' | 'USED';
  uses: { saleId: number; amount: number; createdAt: string; seller: { id: number; name: string } }[]; // §7
}
```

## 3. Detalle

### 3.1 Feriados con el local cerrado (jefa) — §8 #7

- `GET /closed-days?year=2026`: **200** `ClosedDay[]`, por fecha. `year` por defecto es el actual; fuera de 2026 a 2100,
  400 "Elegí un año válido".
- `POST /closed-days` `{ date, name }`: **201** `ClosedDay`.
- `DELETE /closed-days/:date`: **204**. Es para corregir una fecha mal cargada.

| Campo | Regla | Mensaje |
|---|---|---|
| `date` | `aaaa-mm-dd` que exista, de 2026 a 2100 | "La fecha tiene que tener el formato aaaa-mm-dd" / "Elegí un año válido" |
| `name` | Texto de 1 a 60, sin espacios en los bordes | "Escribí el nombre del feriado" / "El nombre puede tener hasta 60 caracteres" |

Errores: 409 `CLOSED_DAY_EXISTS` y 404 `CLOSED_DAY_NOT_FOUND` (§5). Cambiar los feriados mueve el plazo para cambiar de las
ventas ya hechas; los saldos ya emitidos conservan el vencimiento que dice el papel.

### 3.2 `GET /exchanges/candidates` (todas)

`q` opcional, hasta 80 caracteres: cada palabra tiene que estar en la prenda (nombre, color o código) o en el nombre de la
clienta, sin importar mayúsculas (en la clienta, tampoco tildes). `date` opcional (aaaa-mm-dd): el día de la compra. Sin
ninguno, las últimas compras. Una venta común no guarda clienta: solo la tienen las que salieron de una cuenta o una seña. `page` desde 1,
`pageSize` de 1 a 100 (por defecto 20), con los mensajes del Sprint 4.

**200** `Page<Candidate>`: las líneas de ventas del local, no anuladas, que cumplen la búsqueda; la más nueva primero. Trae
también las que no se pueden cambiar, con su `status`, para poder explicarle a la clienta por qué. Si varios motivos se
cumplen, gana el primero de: `EXCHANGED`, `EXCLUDED`, `EXPIRED`, `UNKNOWN`. Sin resultados, página vacía.

### 3.3 `POST /exchanges/preview` (todas)

Cuerpo `ExchangeInput`. **200** `ExchangePreview`. No guarda nada ni reserva stock.

| Campo | Regla | Mensaje (400 `VALIDATION_ERROR`) |
|---|---|---|
| `returns` | De 1 a 50 líneas | "Elegí qué devuelve" / "El cambio puede tener hasta 50 líneas" |
| `deliveries` | De 0 a 50 líneas | "El cambio puede tener hasta 50 líneas" |
| `quantity` | Entero de 1 a 999 | "La cantidad tiene que ser un entero de 1 a 999" |
| `recognizedUnitPrice` | Mayor que 0, hasta 2 decimales. Solo sin venta | "Escribí cuánto se pagó por la prenda" |
| `priceList` | `CASH` o `CARD` con entregas; `null` sin entregas | "Elegí la lista de precios" |

Controles, en este orden:

1. La misma línea o variante dos veces en una lista: 400 `DUPLICATE_ITEM`. La misma variante en las dos listas: 400
   `SAME_VARIANT`.
2. **Con venta:** existe (404 `SALE_NOT_FOUND`), no está anulada (409 `SALE_ALREADY_VOIDED`), es del local y las líneas son de
   esa venta (400 `EXCHANGE_NOT_ALLOWED`).
3. Ninguna línea es promoción, precio por cantidad ni "solo contado" (400 `EXCHANGE_NOT_ALLOWED`). Con `priceKind` `null` se
   acepta.
4. Está dentro del plazo de §4.1 (409 `EXCHANGE_EXPIRED`).
5. La cantidad no supera las unidades que quedan por cambiar (409 `RETURN_QUANTITY_EXCEEDED`).
6. **Sin venta:** la variante existe (400 `VARIANT_NOT_AVAILABLE`) y la prenda hoy no es "solo contado" (400
   `EXCHANGE_NOT_ALLOWED`). El plazo, la promoción y un cambio anterior no se pueden controlar: responde la empleada y lo
   revisa la jefa (§3.5).
7. Las entregas, como una venta: disponibles (`VARIANT_NOT_AVAILABLE`), "solo contado" (`CASH_ONLY_ITEM`, §4.3) y con stock
   (`INSUFFICIENT_STOCK`).

### 3.4 `POST /exchanges` (todas)

Cuerpo `CreateExchangeInput`. **201** `Exchange`. Repite los controles de §3.3 y suma:

| Campo | Regla | Mensaje |
|---|---|---|
| `requestId` | UUID | "Falta el identificador del pedido" |
| `reason` | Texto de 1 a 200, sin espacios en los bordes | "Escribí el motivo" / "El motivo puede tener hasta 200 caracteres" |
| `payments` | De 1 a 4 si hay diferencia para cobrar; vacío si no. Mismas reglas que la venta (S3 §3.2) | Los de la venta |
| `holder.name` | De 1 a 80. Obligatorio si queda saldo | "Escribí el nombre de la clienta" / "El nombre puede tener hasta 80 caracteres" |
| `holder.phone` | De 6 a 20 cifras, espacios, `+`, `-` o paréntesis. Obligatorio si queda saldo | "Escribí un teléfono válido" |

- Si `amountDue` o `creditToIssue` no coinciden con lo que calcula el servidor (cambió un precio, por ejemplo): 409
  `EXCHANGE_QUOTE_CHANGED`. La pantalla vuelve a cotizar.
- Los pagos tienen que sumar exacto la diferencia (`PAYMENTS_TOTAL_MISMATCH`), no repetir medio (`DUPLICATE_PAYMENT_METHOD`) y ser
  coherentes con la lista: con `CARD`, al menos uno con crédito; con `CASH`, ninguno. Si no, 400 `VALIDATION_ERROR` "Los pagos no
  coinciden con la lista de precios".
- `holder` se ignora si no queda saldo: no se guardan datos que no hacen falta (RNF-13).
- **Todo en una transacción:** el cambio, sus líneas, los pagos o el saldo, el stock y los movimientos. Si algo falla, no queda
  nada. Bloquea primero la venta y después las variantes en orden de id, como la venta y la anulación.
- **Reintentos:** el mismo `requestId`, de la misma usuaria y con el mismo cuerpo, devuelve 201 con el cambio ya hecho, sin
  repetirlo. Con otro cuerpo u otra usuaria, 409 `REQUEST_ID_REUSED`.
- **Stock:** lo devuelto entra con `EXCHANGE_RETURN` (aunque la variante esté dada de baja, como en la anulación) y lo
  entregado sale con `EXCHANGE_DELIVERY`. Motivo: "Cambio #12: {motivo}".

### 3.5 Consultar cambios

- `GET /exchanges/:id` (todas): **200** `Exchange` o 404 `EXCHANGE_NOT_FOUND`. No lleva nombre ni teléfono de la clienta.
- `GET /exchanges?unlinked=true` (jefa): **200** `Page<Exchange>`, los cambios sin venta identificada, el más nuevo primero, para que
  los revise. `unlinked` es opcional; sin él trae todos. `page` y `pageSize` como en §3.2.

### 3.6 Saldos a favor (todas)

- `GET /store-credits?q=`: **200** `Page<StoreCredit>`, los que tienen todas las palabras de `q` en el nombre de la clienta, sin
  importar mayúsculas ni tildes; el más nuevo primero. `q` obligatorio: 400 "Escribí el nombre de la clienta".
- `GET /store-credits/:id`: **200** `StoreCredit` o 404 `STORE_CREDIT_NOT_FOUND`. Lo usa el enlace del detalle de un cambio.

`availableAmount` es 0 si venció. El teléfono le llega solo a la jefa.

### 3.7 Lo que cambia en lo que ya existe

- **`POST /sales`** guarda en cada línea su `PriceKind`. El cuerpo y la respuesta no cambian. "Solo contado" es `CASH_ONLY`; si un
  precio por cantidad bajó el total de la prenda, todas sus líneas son `QUANTITY`; si se cobró la promo, `PROMO`; el resto,
  `REGULAR` (también una prenda en promo pagada a precio tarjeta normal).
- **`POST /sales/:id/void`**: si la venta tiene un cambio, 409 `SALE_HAS_EXCHANGE`. Lo demás no cambia.
- **`GET /sales/:id`** suma `exchanges: { id: number; createdAt: string }[]`.
- **`GET /stock-movements`** suma los dos tipos nuevos (también en el filtro `type`) y `exchange: { id: number } | null`. `sale` va en
  `null`. `POST /stock-movements` no acepta los tipos nuevos.
- **`GET /sales/summary`** suma `exchanges: { count: number; collected: number }`: los cambios hechos ese día y la diferencia que
  se cobró. Lo cobrado también se suma en `total` y en el `amount` de su medio. `salesCount`, los `count` y `byChannel` siguen siendo
  solo de ventas.
- **`GET /sales/monthly`** suma lo mismo en cada mes. `averageTicket` sigue siendo solo de ventas.
- El saldo emitido no es plata cobrada: no aparece en los reportes. Los Excel no cambian por ahora (§8 #10).

## 4. Reglas de cuenta

### 4.1 Plazo — §8 #4

Diez días hábiles: de lunes a sábado, sin los feriados cargados en §3.1, en hora de Argentina. El día de la compra es el
día 1; si el local estaba cerrado, el día 1 es el primer día hábil siguiente. Se puede cambiar hasta el final del día 10.

Compra del lunes 01/06/2026: hasta el jueves 11/06. Con feriado el miércoles 03/06: hasta el viernes 12/06. Compra del domingo
31/05: igual que la del lunes 01/06.

El saldo a favor vence con la misma cuenta, desde el día en que se emite. La fecha se guarda al emitirlo.

### 4.2 Cuánto se reconoce y a qué precio va lo nuevo

- **Lo devuelto:** lo que se pagó por cada unidad en esa venta. Sin venta, el importe que declara la empleada.
- **La misma prenda en otro talle o color** va **al precio que se pagó**, aunque hoy valga más o menos (§8 #2). Se empareja
  unidad por unidad: si devuelve 1 y lleva 2, la segunda va al precio de hoy.
- **Otra prenda:** al precio de hoy según la lista, con promo y precios por cantidad como en una venta.

### 4.3 Qué lista se usa — §8 #1

1. Primero se calcula con la **lista de la venta original** (sin venta identificada, `CASH`).
2. **Si no queda nada para cobrar**, vale esa cuenta: la resta es el saldo a favor.
3. **Si hay diferencia**, la lista la define cómo se paga: con algo de crédito, `CARD`; si no, `CASH`. Si con esa lista la
   diferencia desaparece, no se cobra nada y **tampoco queda saldo**: elegir el medio de pago no genera plata a favor.

Una entrega "solo contado" va siempre a su precio efectivo y no acepta `CARD`: la diferencia se paga
con cualquier medio menos crédito (S4 §8 #41).

| Caso | Devuelve | Lleva (efectivo / tarjeta) | Resultado |
|---|---|---|---|
| Otro talle, pagado con crédito | $ 27.000 | la misma prenda | No se cobra ni queda saldo |
| Otro talle, la prenda aumentó | $ 20.000 | la misma prenda, hoy $ 25.000 | No se cobra ni queda saldo |
| Más cara, paga en efectivo | $ 20.000 | $ 30.000 / $ 40.500 | Paga $ 10.000 |
| Más cara, paga algo con crédito | $ 20.000 | $ 30.000 / $ 40.500 | Paga $ 20.500 |
| Más barata, pagada en efectivo | $ 20.000 | $ 12.000 / $ 16.200 | Saldo de $ 8.000 |
| Más barata, pagada con crédito | $ 27.000 | $ 12.000 / $ 16.200 | Saldo de $ 10.800 |
| Pagó con crédito y la diferencia va en efectivo | $ 27.000 | $ 25.000 / $ 33.750 | No se cobra ni queda saldo |
| Sin reemplazo | $ 20.000 | — | Saldo de $ 20.000 |

## 5. `code` nuevos

| Status | `code` | `message` |
|---|---|---|
| 409 | `CLOSED_DAY_EXISTS` | "Ese día ya está cargado" |
| 404 | `CLOSED_DAY_NOT_FOUND` | "Ese día no está cargado" |
| 400 | `EXCHANGE_NOT_ALLOWED` | "Esa prenda no tiene cambio" |
| 400 | `SAME_VARIANT` | "Devuelve y lleva la misma prenda y talle" |
| 409 | `EXCHANGE_EXPIRED` | "El plazo para cambiar venció el {dd/mm/aaaa}" |
| 409 | `RETURN_QUANTITY_EXCEEDED` | "Esa prenda ya se cambió o la cantidad es mayor a la comprada" |
| 409 | `EXCHANGE_QUOTE_CHANGED` | "Cambiaron los importes. Revisalos y volvé a confirmar" |
| 409 | `REQUEST_ID_REUSED` | "Ese pedido ya se usó con otros datos" |
| 404 | `EXCHANGE_NOT_FOUND` | "No existe ese cambio" |
| 404 | `STORE_CREDIT_NOT_FOUND` | "No existe ese saldo a favor" |
| 409 | `SALE_HAS_EXCHANGE` | "Esa venta tiene un cambio y no se puede anular" |

Otros textos (aprobados por jazmin el 22/12):

- Repetidos en un cambio, con los `code` de la venta: `DUPLICATE_ITEM` "Esa prenda y talle ya están en el cambio" y
  `DUPLICATE_PAYMENT_METHOD` "Ese medio de pago ya está en el cambio".
- 400 `VALIDATION_ERROR`: "Escribí el código de la prenda" (§3.2), "Elegí qué se lleva" y "Elegí una venta válida" (§3.3) y "El
  filtro sin venta tiene que ser true o false" (§3.5).

## 6. Cambios al esquema (parte 1)

Dos migraciones, porque PostgreSQL no deja usar un valor nuevo de un enum en la transacción que lo agrega:

1. `tipos_de_cambio`: `StockMovementType` suma `EXCHANGE_RETURN` y `EXCHANGE_DELIVERY`.
2. `cambios_y_saldos`:
   - `closed_days`: `date` (clave), `name`;
   - `exchanges`: `sale_id` opcional, `user_id`, `reason`, `price_list` opcional, `returned_total`, `delivered_total`, `request_id` único,
     `request_hash`, `created_at`;
   - `exchange_returns`: `exchange_id`, `sale_item_id` opcional, `variant_id`, `quantity`, `unit_price`, `line_total`;
   - `exchange_deliveries`: `exchange_id`, `variant_id`, `quantity`, `unit_price`, `line_total`;
   - `exchange_payments`: como `sale_payments`, con `exchange_id`;
   - `store_credits`: `exchange_id` único, `holder_name`, `holder_phone`, `original_amount`, `expires_on`, `issued_by_id`, `issued_at`;
   - `sale_items.price_kind` y `stock_movements.exchange_id`, opcionales.

CHECK a mano: cantidades e importes positivos, cuotas como en `sale_payments`, signo y `exchange_id` de los movimientos nuevos. Los
cambios y los saldos no se editan ni se borran (trigger, como los movimientos). Las ventas anteriores quedan con
`price_kind` en `NULL`: no se inventa el dato.

## 7. Parte 2: usar el saldo en una venta

Detallada el 24/12/2026. Un saldo por venta, con uso parcial en distintos días y el resto con cualquier medio.

### 7.1 Endpoints

- **`POST /sales/preview`** suma `storeCreditId?`. `priceList` es la de cómo se paga lo que falte. La respuesta suma `amountDue` (lo
  que falta cobrar; sin saldo, el total) y `storeCredit: { id, holderName, expiresOn, available, covered, used, remaining } | null`. Con
  cuotas, `installmentAmount` es sobre `amountDue`. No guarda ni aparta nada.
- **`POST /sales`** suma `storeCredit?: { id, amount }`, donde `amount` es el `used` del preview. Si ya no da lo mismo: 409
  `STORE_CREDIT_CHANGED`. `payments` tiene que sumar `amountDue` y puede ir vacío solo si el saldo cubre todo. Con saldo, `requestId` es
  obligatorio: un reintento devuelve la misma venta. En una venta de Córdoba no se acepta (400), igual que los cambios.
- **`GET /sales/:id`** suma `storeCredit: { id, holderName, covered, used } | null`. **`GET /sales`** suma `usesStoreCredit` en cada venta.
- **`GET /store-credits?q=&usable=true`**: solo los que se pueden usar hoy. `StoreCredit` suma `uses` y el estado `USED`.

Errores nuevos: 409 `STORE_CREDIT_EXPIRED` "Ese saldo a favor venció el {dd/mm/aaaa}", 409 `STORE_CREDIT_USED` "Ese saldo a favor ya se
usó" y 409 `STORE_CREDIT_CHANGED` "Cambió el saldo a favor o el total. Revisalos y volvé a confirmar".

### 7.2 A qué precio va (§8 #13)

Igual que en un cambio (§4.3), con el saldo en lugar de lo devuelto:

1. Se calcula con la **lista de origen del saldo**: la de la venta que se cambió (sin venta, `CASH`), `CASH` si era una seña y `CARD` si
   era una cuenta (`CASH` en las fichas con precio efectivo). Si alcanza, no se cobra nada y queda lo que sobra.
2. Si no alcanza, la lista la define cómo se paga el resto: con algo de crédito, `CARD`; si no, `CASH`.
3. Si con esa lista la diferencia desaparece, no se cobra nada y el saldo **se gasta entero** (`used` mayor que `covered`).

Las prendas "solo contado" van siempre a su precio efectivo. Con saldo, solo se rechazan si lo que falta se paga con crédito.

| Saldo | Lleva (efectivo / tarjeta) | Paga el resto con | Resultado |
|---|---|---|---|
| $ 20.000, de una compra en efectivo | $ 12.000 / $ 16.200 | — | Le quedan $ 8.000 |
| $ 27.000, de una compra con crédito | $ 20.000 / $ 27.000 | — | Usa todo |
| $ 20.000 | $ 30.000 / $ 40.500 | Efectivo | Paga $ 10.000 |
| $ 20.000 | $ 30.000 / $ 40.500 | Crédito | Paga $ 20.500 |
| $ 27.000, de una compra con crédito | $ 24.000 / $ 32.400 | Efectivo | No paga nada y usa todo |

### 7.3 Reportes

Lo cubierto con saldo ya se cobró antes: no suma en el total del día ni del mes, en ningún medio, en `byChannel` ni en la caja. La venta sí
cuenta en `salesCount`. `GET /sales/summary` lo muestra aparte en `storeCredit: { count, amount }`. En el Excel, la columna Pagos lo nombra.

### 7.4 Anular

Al anular una venta pagada con saldo, el saldo vuelve solo, con el **mismo vencimiento** (D5). Si ya venció, no se puede usar.

### 7.5 Esquema

Migración `usos_del_saldo`: `store_credit_uses` (`store_credit_id`, `sale_id` único, `amount` mayor que 0), sin edición ni borrado (trigger). Lo
disponible es el importe original menos los usos de ventas sin anular. Al vender se bloquea el saldo, y dos ventas a la vez no gastan lo mismo.

## 8. Decisiones

Respondidas por jazmin el 22/12/2026:

| # | Tema | Decisión |
|---|---|---|
| 1 | Sin diferencia para cobrar | Se usa la lista de precios de la venta original |
| 2 | Misma prenda en otro talle, con aumento | No se cobra la diferencia. *Propuesta: si bajó, tampoco queda saldo* |
| 3 | Ofertas "solo contado" y precio por cantidad | No tienen cambio, igual que las promociones |
| 4 | Compra en día cerrado | El día 1 es el primer día hábil siguiente |
| 5 | Saldo | El día de emisión es el día 1; usar una parte no lo extiende; se busca por el nombre de la clienta. *Reemplaza "por el número del papel" (pedido de jazmin, 24/12)* |
| 6 | Anular o corregir un cambio | "No va a pasar": no se programa y una venta con cambios no se anula. *Reemplaza C12 y CA-26.11* |
| 7 | Feriados | Los carga la jefa en Configuración |
| 8 | Promociones | Se guarda desde ahora cómo se cobró cada línea. En ventas anteriores se avisa que no se sabe y decide la empleada |
| 9 | Cambio sin venta | Se acepta con motivo e importe; la jefa lo ve en una lista |
| 10 | Reportes | La diferencia suma en el día, el mes y su medio, y va también aparte. El Excel, después |
| 11 | La jefa registra cambios | Sí |
| 12 | Entrega | En partes, cada una con su PR |
| 13 | Precio si el saldo cubre todo (24/12) | Igual que en un cambio: la lista de la compra original |

Propuestas técnicas que se aprueban con este contrato: `requestId` para los reintentos, largo de nombre y teléfono, teléfono visible
solo para la jefa y todos los mensajes nuevos.

**Lo que la app no puede controlar:** el estado de la prenda devuelta y si una prenda ya vino de otro cambio cuando no hay venta
identificada. Lo mira la empleada.
