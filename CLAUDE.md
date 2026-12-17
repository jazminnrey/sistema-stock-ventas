# CLAUDE.md — Sistema de Ventas y Stock

App web de stock y ventas para un local de ropa. Trabajo freelance de una sola desarrolladora
(jazmin rey), con Scrum adaptado: sprints de una semana, historias HU-XX, requerimientos RF-XX.
Es un monorepo con:

- `backend/`: API en NestJS 12 (ESM) con Prisma 7 y PostgreSQL. Módulos Nest simples, sin capas hexagonales.
- `frontend/`: React 19 con Vite, Tailwind 4, shadcn/ui, TanStack Query y React Router.
- `docs/`: requerimientos, backlog, modelo de datos y una carpeta por sprint.

**Sprint en curso: 4** (historiales, diseño del local y carga del stock real). Las historias del sprint
están en [`docs/sprint-4/HISTORIAS_SPRINT_4.md`](docs/sprint-4/HISTORIAS_SPRINT_4.md) y la API en
[`docs/sprint-4/API_CONTRACT_SPRINT_4.md`](docs/sprint-4/API_CONTRACT_SPRINT_4.md). Lo del Sprint 1 (sesión,
usuarias, formato de error) sigue en [`docs/sprint-1/`](docs/sprint-1/), lo del Sprint 2 (prendas, variantes,
precios, configuración) en [`docs/sprint-2/`](docs/sprint-2/) y lo del Sprint 3 (ventas, medios de pago,
anulación) en [`docs/sprint-3/`](docs/sprint-3/).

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
| **Backend y frontend:** endpoints, cuerpos, respuestas, tipos, validaciones, mensajes de error, permisos por endpoint | **Contrato de API del sprint en curso** | `docs/sprint-N/API_CONTRACT_SPRINT_N.md` (hoy `docs/sprint-4/`) |
| **Las dos capas:** lo que ya existe de sprints anteriores | Contrato de ese sprint | `docs/sprint-<anterior>/API_CONTRACT_SPRINT_<anterior>.md` |
| **Las dos capas:** qué hay que hacer en cada historia, criterios de aceptación (CA-XX.n), rama, carpeta y estado | **Historias del sprint** | `docs/sprint-N/HISTORIAS_SPRINT_N.md` |
| **Las dos capas:** qué hace el sistema, permisos por rol (tabla 4.9), reglas de precios y stock, glosario | **Plan v0.5** (copia de trabajo) | `docs/requerimientos.md` |
| Qué historias hay y en qué sprint van | **Product Backlog** (copia del Seguimiento) | `docs/backlog.md` |
| Tablas, columnas, restricciones y por qué | **Modelo de datos** | `backend/prisma/schema.prisma` y `docs/modelo-de-datos.md` |
| **Frontend:** cómo se ve una pantalla, textos, qué ve cada rol | **Prototipo** (la demo que vio la clienta) | `docs/prototipo/demo.html` y su `LEEME.md` |
| Cómo se escribe el código | Este archivo y el de la capa | `CLAUDE.md`, `backend/CLAUDE.md`, `frontend/CLAUDE.md` |

Los originales del plan y del seguimiento están en el Google Drive del proyecto. Cuando cambian, se
actualizan las copias de `docs/` en el mismo PR que el código que lo usa.

### 1.1 Qué hacer cuando dos fuentes no coinciden

| Choque | Qué manda |
|---|---|
| Contrato vs. prototipo, en datos, reglas, permisos o mensajes de error | **El contrato** |
| Contrato vs. prototipo, en disposición, estilo o textos que el contrato no cita | **El prototipo** |
| Contrato vs. requerimientos (RF) | **El contrato**, porque baja el RF a detalle. Si lo contradice (no solo lo detalla), frená y preguntá |
| Criterio de `HISTORIAS_SPRINT_N.md` vs. contrato | **El contrato.** Avisá del choque en el resumen |
| Contrato del sprint actual vs. uno anterior | **El del sprint actual**, en lo que cambia |
| Código que ya existe vs. contrato | Hacé lo que pide tu historia según el contrato. Si hay que cambiar código de otra historia, frená y preguntá |
| Una regla marcada *propuesta* o en "Pendientes" | **No está aprobada.** No la extiendas ni la uses en otra historia sin preguntar |
| Algo que no está en ninguna fuente | **Preguntá** (sección 0) |

### 1.2 Lo que NO es fuente de verdad

- Los datos de prueba del seed (`SEED_DEMO_DATA`) y los datos de la demo (`docs/prototipo/`).
- Los cálculos de la demo: precios, totales, pago mixto, caja. En la app los hace el backend.
- El código o la estructura de Vitto Club u otro proyecto. Se toman las convenciones de este repo.
- Lo que recuerdes de otras conversaciones.
- Los datos reales del local (planillas del Drive, nombres y teléfonos de clientas): **no se suben al
  repo ni se usan en pruebas**. Para probar se usan datos ficticios. (La demo trae algunos productos y
  totales reales como ejemplo: no se copian al seed ni a los tests.)

### 1.3 Si falta un archivo

Si no encontrás el contrato o las historias del sprint en la ruta indicada, **no sigas**. Avisá qué falta.
No lo reconstruyas de memoria ni de otro documento.

---

## 2. Se trabaja por historia

1. **Cada pedido dice dos cosas:** la **historia** (HU-XX) y la **capa** (backend o frontend). Si falta
   alguna, preguntá antes de leer código.
2. Buscá la historia en `docs/sprint-N/HISTORIAS_SPRINT_N.md`. Frená y preguntá si:
   - no está en el sprint en curso;
   - un criterio depende de un punto de la sección "Pendientes";
   - falta un dato que necesitás (rama, carpeta).
3. **Hacé solo esa historia y solo esa capa.** Si encontrás algo de otra que falta o está mal, anotalo para el
   resumen. No lo programes.
4. **Si tu historia necesita algo de otra que no está hecha,** frená y preguntá.
5. **Esquema compartido:** una tabla o columna nueva la agrega la historia que la necesita primero, y tiene
   que estar en el contrato de su sprint. Si no está, preguntá.

---

## 3. Antes de escribir código: Plan previo

Mandá esto y **esperá el OK**:

```text
PLAN PREVIO — HU-XX (backend | frontend)

1. Lo que leí
   - Contrato: secciones …
   - Historias: HU-XX, criterios CA-XX.1 a CA-XX.n
   - Requerimientos: RF-…
   - Modelo de datos: tablas …
   - Código existente que voy a tocar o reutilizar: …
2. Criterios que voy a cumplir: CA-XX.1 …, CA-XX.2 …
3. Archivos que voy a crear o modificar (rutas completas)
4. Pruebas que voy a escribir o correr
5. Lo que NO voy a hacer (fuera de alcance o de otra historia)
6. Dudas. Si hay alguna, no avanzo hasta tener la respuesta
```

**Tiene que ser verificable.** Si citás una sección del contrato, poné el dato concreto. Por ejemplo:
"§3.2.1: usuario inexistente, contraseña mala o usuaria dada de baja responden 401 con el mismo mensaje".
No alcanza con "leí el contrato".

---

## 4. Reglas que no se negocian

1. **No inventes** endpoints, campos, enums, textos ni roles. Si no está en el contrato, preguntá.
2. **No modifiques las fuentes de verdad** (`docs/sprint-*/`, `docs/requerimientos.md`, `docs/backlog.md`)
   salvo que te lo pidan. Si te parece que algo está mal, decilo.
3. **No toques la otra capa.** Una tarea de backend no modifica `frontend/`, y al revés.
4. **Nada fuera de alcance** (`docs/requerimientos.md`, sección "Fuera de alcance"): facturación ARCA,
   tienda online, posnet o Mercado Pago, tickets, varias sucursales, etc. Si parece hacer falta, se pregunta.
5. **No instales dependencias** sin permiso. Si te autorizan una, avisá en el resumen.
6. **No cambies configuración compartida** sin preguntar: `tsconfig`, ESLint, oxlint, Vite, Jest,
   Docker, `render.yaml`, `vercel.json`, `.github/workflows/`.
7. **Migraciones:** nunca edites una migración ya commiteada. Para cambiar el esquema, nueva migración con
   `npm run db:migrate -- --name descripcion`. Las restricciones que Prisma no sabe (CHECK, triggers) van a
   mano en el `migration.sql` nuevo.
8. **Idioma:**
   - Código en inglés: variables, funciones, archivos, modelos (`Product`, `ProductVariant`, `Sale`).
   - En castellano rioplatense: comentarios, mensajes de error de la API y textos de pantalla, con voseo
     ("Ingresá", "Buscá").
9. **Nada de secretos** en el código, en los tests ni en `.env.example`. No escribas valores reales en `.env`.
10. **Git:** no hagas `commit`, `push`, `merge` ni ramas salvo que te lo pidan. Si te piden un commit:
   - Conventional Commits con la historia: `feat(backend): HU-07 registrar venta`;
   - sin `Co-Authored-By` ni firmas.
11. **Ramas:** `feature/HU-XX-descripcion-corta` (por ejemplo `feature/HU-07-registrar-venta`), con PR a `main`.
   El CI tiene que pasar antes de mergear.

---

## 5. Reglas del negocio que más se olvidan

Si dudás, manda el contrato del sprint y, para lo que el contrato todavía no cubre, `docs/requerimientos.md`.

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
- **Precio tarjeta:** crédito (1, 3 o 6 cuotas, todas al mismo precio, sin recargo extra por cuotas) y, en la
  etapa 2, venta a cuenta (fiado).
- El precio tarjeta sale de efectivo + recargo. El recargo es **35% por defecto** (`store_settings`) pero la
  jefa lo cambia por carga (la última fue 28%): por eso cada prenda guarda su `cardSurchargePct`.
- El **precio promo** lo fija la jefa. **No hay descuentos en el momento** de la venta.
- Con promo: los medios a precio efectivo cobran la promo; el crédito cobra el precio tarjeta normal.
- **No hay vales ni gift cards** como medio de pago.

**Stock (RF-10 a RF-14, RNF-08)**
- El stock es por **variante** = prenda + talle + color. Talles: letras, números hasta el 60, talle único.
- **Nunca negativo** (CHECK en la base). No se puede vender lo que no hay (RF-22).
- **Todo cambio de stock** crea un `StockMovement` en la **misma transacción** (tipo, cantidad con signo,
  stock resultante, usuaria, motivo). Los movimientos no se editan ni se borran (trigger).
- Córdoba **descuenta del mismo stock**; la venta se marca con `channel = CORDOBA` (RF-26).

**Ventas (RF-20 a RF-25)**
- Una venta se guarda **entera o no se guarda**: detalle, pagos y descuento de stock en una transacción.
- La línea guarda el **precio cobrado**; cambiar precios después no altera ventas viejas (RF-20).
- **Pago mixto:** varios `SalePayment`; la suma tiene que dar el total exacto (RF-24). Si uno de los pagos es
  con crédito, **toda la venta va a precio tarjeta**.
- **Anular** es solo de la jefa, con motivo; devuelve el stock con movimientos `SALE_VOID` (RF-25).

**Nada se borra (RF-03, RF-09, RNF-09)**
- Usuarias, prendas y variantes se dan de baja con `active = false`. Las ventas quedan.
- Los cambios de precio quedan en `product_price_history`.

**Convenciones técnicas**
- Plata en `Decimal(12,2)`, nunca `float`. En el front se muestra en pesos (`$ 12.000`).
- Fechas: la API responde ISO UTC; la pantalla muestra `dd/mm/aaaa hh:mm` en hora de Argentina.
- Errores de la API: `{ statusCode, code, message }` (contrato S1 §5). El front decide por `code`, nunca por
  el texto. `message` es `string`, o `string[]` con `VALIDATION_ERROR`. Un `code` nuevo va al contrato del sprint.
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
/historia HU-02 backend
```

O a mano: ver `como-usar-claude.md`.
