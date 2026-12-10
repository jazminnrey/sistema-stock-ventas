# CLAUDE.md — Sistema de Ventas y Stock

App web de stock y ventas para un local de ropa. Trabajo freelance de una sola desarrolladora
(jazmin rey), con Scrum adaptado: sprints de una semana, historias HU-XX, requerimientos RF-XX.
Es un monorepo con:

- `backend/`: API en NestJS 12 (ESM) con Prisma 7 y PostgreSQL. Módulos Nest simples, sin capas hexagonales.
- `frontend/`: React 19 con Vite, Tailwind 4, shadcn/ui, TanStack Query y React Router.
- `docs/`: requerimientos, historias, modelo de datos.

Además de este archivo, hay un `CLAUDE.md` en cada capa con sus reglas:

- [`backend/CLAUDE.md`](backend/CLAUDE.md)
- [`frontend/CLAUDE.md`](frontend/CLAUDE.md)

Cuando trabajes en una capa, leé los dos: este y el de esa capa.

---

## 0. La regla que está por encima de todas: no asumas nada

Esta app la usa un local de verdad con plata de verdad. Si inventás algo, puede terminar en un precio
mal cobrado o en stock que no existe. Entonces:

- **Si algo no está escrito en una fuente de verdad (sección 1), no lo decidís vos: frenás y preguntás.**
- **No completes huecos con "lo que suele hacerse"**, ni con lo que hacía otro proyecto.
- **Ante la duda entre dos lecturas, preguntá.** No elijas la más cómoda.

Cosas que **nunca decidís sola/solo**:

| Tipo | Ejemplos |
|---|---|
| Datos | Nombre de un campo, tipo, si es obligatorio, si puede ser `null`, largo máximo |
| Plata | Qué precio se cobra con cada medio de pago, redondeos, recargos, cuotas |
| Stock | Cuándo se descuenta o se devuelve, qué pasa si no alcanza |
| Permisos | Qué puede hacer la jefa y qué la empleada (tabla 4.9) |
| Pantalla | Textos, botones, orden de los campos, a dónde navega un botón |
| Estructura | Endpoints, tablas o columnas nuevas, carpetas nuevas, dependencias nuevas |

**Cómo preguntar.** Una lista numerada; en cada punto: dónde buscaste, qué encontraste (o que nada) y las
opciones que ves. No escribas código hasta tener la respuesta.

Si te contestan "decidí vos", proponé una opción y anotala en el resumen final como
**"Decisión tomada a pedido de jazmin: …"**, para pasarla al plan.

---

## 1. Fuentes de verdad

| Qué necesitás saber | Fuente | Dónde |
|---|---|---|
| Qué hace el sistema, permisos por rol, reglas de precios y stock, glosario | **Plan de proyecto v0.4** (copia de trabajo) | `docs/requerimientos.md` |
| Qué hay que hacer en cada historia y en qué sprint | **Seguimiento de proyecto** (copia de trabajo) | `docs/historias.md` |
| Tablas, columnas, restricciones y por qué | **Modelo de datos** | `backend/prisma/schema.prisma` y `docs/modelo-de-datos.md` |
| Cómo se ve una pantalla | La demo que vio la clienta y lo que diga jazmin en el pedido | (fuera del repo: pedila si no está en el pedido) |
| Cómo se escribe el código | Este archivo y el de la capa | `CLAUDE.md`, `backend/CLAUDE.md`, `frontend/CLAUDE.md` |

Los originales del plan y del seguimiento están en el Google Drive del proyecto. Si una copia de `docs/`
no coincide con lo que te dicen en el pedido, **manda lo que dice jazmin en el pedido** y avisá que
`docs/` quedó desactualizado.

### 1.1 Lo que NO es fuente de verdad

- Los datos de prueba del seed (`SEED_DEMO_DATA`) ni los de la demo: son de ejemplo.
- El código o la estructura de Vitto Club u otro proyecto. Se toman las convenciones de este repo.
- Lo que recuerdes de otras conversaciones.
- Los datos reales del local (planillas del Drive, nombres y teléfonos de clientas): **no se cargan
  en el repo ni en pruebas**. Para probar se usan datos ficticios.

---

## 2. Se trabaja por historia

1. Cada pedido dice la **historia** (HU-XX) y la **capa** (backend, frontend o las dos). Si falta, preguntá.
2. Buscá la historia en `docs/historias.md` y sus RF en `docs/requerimientos.md`.
3. **Hacé solo esa historia.** Si encontrás algo de otra que falta o está mal, anotalo para el resumen.
4. Si tu historia necesita algo de otra que no está hecha, frená y preguntá.

---

## 3. Antes de escribir código: Plan previo

Mandá esto y **esperá el OK**:

```text
PLAN PREVIO — HU-XX (backend | frontend) 

1. Lo que leí (citá el dato concreto: "RF-22: no se puede vender una variante sin stock")
   - Requerimientos: RF-…
   - Historia: HU-XX
   - Modelo de datos: tablas …
   - Código existente que voy a tocar o reutilizar: …
2. Lo que va a quedar funcionando (criterios verificables)
3. Archivos que voy a crear o modificar (rutas completas)
4. Pruebas que voy a escribir o correr
5. Lo que NO voy a hacer (fuera de alcance o de otra historia)
6. Dudas. Si hay alguna, no avanzo hasta tener la respuesta
```

---

## 4. Reglas que no se negocian

1. **No inventes** endpoints, campos, enums, textos ni roles. Si no está, preguntá.
2. **Nada fuera de alcance** (`docs/requerimientos.md`, sección "Fuera de alcance"): facturación ARCA,
   tienda online, posnet o Mercado Pago, tickets, varias sucursales, etc. Si parece hacer falta, se pregunta.
3. **No instales dependencias** sin permiso. Si te autorizan una, avisá en el resumen.
4. **No cambies configuración compartida** sin preguntar: `tsconfig`, ESLint, oxlint, Vite, Jest,
   Docker, `render.yaml`, `vercel.json`, `.github/workflows/`.
5. **Migraciones:** nunca edites una migración ya commiteada. Para cambiar el esquema, nueva migración con
   `npm run db:migrate -- --name descripcion`. Las restricciones que Prisma no sabe (CHECK, triggers) van a
   mano en el `migration.sql` nuevo.
6. **Idioma:**
   - Código en inglés: variables, funciones, archivos, modelos (`Product`, `ProductVariant`, `Sale`).
   - En castellano rioplatense: comentarios, mensajes de error de la API y textos de pantalla, con voseo
     ("Ingresá", "Buscá").
7. **Nada de secretos** en el código, en los tests ni en `.env.example`. No escribas valores reales en `.env`.
8. **Git:** no hagas `commit`, `push`, `merge` ni ramas salvo que te lo pidan. Si te piden un commit:
   - Conventional Commits con la historia: `feat(backend): HU-07 registrar venta`;
   - sin `Co-Authored-By` ni firmas.
9. **Ramas:** `feature/HU-XX-descripcion-corta` (por ejemplo `feature/HU-07-registrar-venta`), con PR a `main`.
   El CI tiene que pasar antes de mergear.

---

## 5. Reglas del negocio que más se olvidan

Si dudás, manda `docs/requerimientos.md`.

**Roles (RF-06, tabla 4.9)**
- Dos roles: `OWNER` (la jefa) y `EMPLOYEE` (empleadas: hoy Zoe y Angy).
- Solo la jefa: editar prendas, stock, precios y recargo; ver costos y recargo; anular ventas; ventas por
  mes; gestionar usuarias; exportar.
- Todas: ver stock e historial de movimientos, cargar ventas (incluidas las de Córdoba), resumen del día;
  en la etapa 2, ventas a cuenta, señas, pagos y caja.
- **El permiso lo valida el backend.** Ocultar un botón en el front no alcanza (RNF-07).
- **Las empleadas nunca reciben el costo ni el % de recargo** en ninguna respuesta (RF-19): no alcanza
  con no mostrarlo.

**Precios (RF-07, RF-17, RF-18)**
- Cada prenda tiene precio **efectivo**, **tarjeta** y **promo** (opcional), más el costo.
- **Precio efectivo:** efectivo, débito, transferencia y QR.
- **Precio tarjeta:** crédito (1 o 3 cuotas) y, en la etapa 2, venta a cuenta (fiado).
- El precio tarjeta sale de efectivo + recargo. El recargo es **35% por defecto** (`store_settings`) pero la
  jefa lo cambia por carga (la última fue 28%): por eso cada prenda guarda su `cardSurchargePct`.
- El **precio promo** lo fija la jefa. **No hay descuentos en el momento** de la venta.
- **Pendiente:** precio en pago mixto con crédito y si 3 cuotas lleva otro recargo. No lo decidas.

**Stock (RF-10 a RF-14, RNF-08)**
- El stock es por **variante** = prenda + talle + color. Talles: letras, números hasta el 60, talle único.
- **Nunca negativo** (CHECK en la base). No se puede vender lo que no hay (RF-22).
- **Todo cambio de stock** crea un `StockMovement` en la **misma transacción** (tipo, cantidad con signo,
  stock resultante, usuaria, motivo). Los movimientos no se editan ni se borran (trigger).
- Córdoba **descuenta del mismo stock**; la venta se marca con `channel = CORDOBA` (RF-26).

**Ventas (RF-20 a RF-25)**
- Una venta se guarda **entera o no se guarda**: detalle, pagos y descuento de stock en una transacción.
- La línea guarda el **precio cobrado**; cambiar precios después no altera ventas viejas (RF-20).
- **Pago mixto:** varios `SalePayment`; la suma tiene que dar el total exacto (RF-24).
- **Anular** es solo de la jefa, con motivo; devuelve el stock con movimientos `SALE_VOID` (RF-25).

**Nada se borra (RF-03, RF-09, RNF-09)**
- Usuarias, prendas y variantes se dan de baja con `active = false`. Las ventas quedan.
- Los cambios de precio quedan en `product_price_history`.

**Convenciones técnicas**
- Plata en `Decimal(12,2)`, nunca `float`. En el front se muestra en pesos (`$ 12.000`).
- Fechas: la API responde ISO UTC; la pantalla muestra `dd/mm/aaaa hh:mm` en hora de Argentina.
- Errores de la API: `{ statusCode, message, error }`; `message` puede ser `string` o `string[]`.
- Todo endpoint pide sesión salvo los marcados `@Public()`. Los de la jefa llevan `@Roles(UserRole.OWNER)`.

---

## 6. Verificar y contar qué quedó

Corré lo que corresponda a tu capa (comandos en su `CLAUDE.md`). Si algo falla y no es por tu cambio, no lo
arregles: informalo. Terminá **siempre** con:

```text
RESUMEN — HU-XX (backend | frontend)

Hecho:
- …
Criterios:
- … ✔ (cómo se verificó) / ✘ (por qué no)
Pruebas ejecutadas:
- comando → resultado (pasaron N, fallaron M)
Archivos creados / modificados:
- …
No hice (y por qué):
- …
Docs que quedaron desactualizados:
- …
Decisiones tomadas a pedido de jazmin:
- …
Preguntas abiertas (para la clienta o para jazmin):
- …
```

---

## 7. Cómo pedirle algo a Claude

Con el comando `/historia` (en `.claude/commands/historia.md`):

```text
/historia HU-03 backend
```

O a mano: ver `como-usar-claude.md`.
