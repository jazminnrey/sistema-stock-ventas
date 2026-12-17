# CLAUDE.md — Frontend

Este archivo completa al [`CLAUDE.md` de la raíz](../CLAUDE.md). Leé los dos. Si algo de acá choca con el
de la raíz, preguntá.

**Stack:**
- React 19 con Vite 8 y TypeScript.
- Tailwind CSS 4 y shadcn/ui (configuración en `components.json`; por ahora solo `dialog`).
- React Hook Form y Zod (con `@hookform/resolvers`) para formularios, desde HU-02.
- React Router 8.
- TanStack Query.
- Axios (una sola instancia, en `src/shared/api/client.ts`).
- Prettier (`.prettierrc`: comillas simples, sin `;`, 100 columnas), desde HU-03.

> **Estado:** en `main` están la base, la sesión, `RequireSession`, `AppLayout`, `apiErrorMessage` y las
> pantallas de ingreso y usuarias (HU-02, PR #1). `apiErrorCode`, el diálogo de shadcn y el formulario de
> contraseña con React Hook Form y Zod llegan con la rama `feature/HU-02-formulario-contrasena`.
>
> **Todavía no hay** MSW ni otros componentes de shadcn. Si una historia los necesita, se pregunta antes
> (sección 4, regla 10). Ojo: `npx shadcn add` puede instalar paquetes de más (al agregar `dialog` instaló
> uno llamado `cn` y apuntó a un `button` que no existe): revisá `package.json` y los imports después.

---

## 1. Dos fuentes de verdad, cada una para lo suyo

| Pregunta | Fuente |
|---|---|
| ¿A qué endpoint llamo? ¿Qué campos mando y cuáles llegan? ¿Qué error puede volver y qué muestro? ¿Qué rol ve esto? | **Contrato del sprint**, en `docs/sprint-N/API_CONTRACT_SPRINT_N.md` (y los de sprints anteriores para lo que ya existe) |
| ¿Cómo se ve? ¿Qué texto dice? ¿Qué campos tiene y en qué orden? ¿Qué pasa al apretar el botón? ¿Qué se muestra vacío? ¿Qué ve cada rol? | **Prototipo:** la demo que vio la clienta, en `docs/prototipo/demo.html`. Leé `docs/prototipo/LEEME.md` antes de la primera pantalla. La demo no tiene ingreso ni usuarias: para esas, lo que diga el pedido. **La pantalla de stock** no sigue la demo: sigue `docs/prototipo/STOCK_TABLA.md` y `docs/prototipo/stock-tabla.html` |

**Si no coinciden:**
- Datos, reglas, permisos y mensajes de error → **el contrato**.
- Disposición, estilos y textos que el contrato no cita → **el prototipo**.

Del prototipo **no** se toman sus datos (productos, clientas, totales), sus cálculos (precio tarjeta,
pago mixto, caja) ni su código (es HTML con JavaScript a mano). Buscá con grep el texto que aparece en
pantalla; la tabla de búsqueda está en el `LEEME.md`.

**Si una pantalla, un texto o un estado no está en ninguna de las dos fuentes, preguntá.** No lo diseñes vos.

---

## 2. Estructura

```text
frontend/src/
  app/
    main.tsx                 # QueryClient, SessionProvider, RouterProvider
    router.tsx               # rutas; las privadas van dentro de RequireSession
    layouts/AppLayout.tsx    # encabezado, salir y MENU según el rol
  features/<feature>/        # una carpeta por pantalla o grupo
    <Xxx>Page.tsx
    (componentes, hooks y llamadas a la API del feature)
  shared/
    api/client.ts            # axios: token en memoria, renovación ante 401, apiErrorMessage
    lib/utils.ts             # cn()
    components/ui/           # componentes de shadcn/ui, cuando se agreguen
  shared/assets/             # logo del local (logo.webp completo, logo-nombre.webp solo el nombre)
  styles/globals.css         # Tailwind, colores y fuente del local (@theme)
```

Features que existen: `auth`, `home`, `users` (HU-02), `products` (HU-03), `settings` (HU-04), `stock` (HU-05) y `sales` (HU-07).
Lo que comparten prendas y stock (tipos del catálogo, talles y categorías) está en `shared/api/catalog.ts`.

**Carpeta de un feature nuevo:** la dice la tabla de asignaciones de `HISTORIAS_SPRINT_N.md` (sección 0). Si
no está, preguntá antes de crearla.

---

## 3. Paso a paso de una historia de frontend

1. **Contrato.**
   - Anotá los endpoints de la historia.
   - Anotá la forma exacta de cada respuesta.
   - Anotá cada caso de error: status y mensaje.
2. **Cómo se ve.** Del prototipo (o del pedido, si la pantalla no está en la demo): textos, campos, botones por rol, estados
   vacíos y de error. Lo que falte va a las dudas del Plan previo.
3. **Tipos** del feature, **idénticos** al contrato §2: los mismos nombres, los nulos (`string | null`) y
   los enums como uniones de strings (`'OWNER' | 'EMPLOYEE'`).
4. **API:** llamadas con `api` de `@/shared/api/client` y hooks de TanStack Query (`useQuery`,
   `useMutation`). Después de una mutación, invalidá las consultas afectadas.
5. **Validación de formularios:** la de la pantalla **nunca puede ser más estricta que la del backend**
   (contrato §3). Los mensajes, los del contrato.
6. **Componentes y página.** Celular primero (RNF-03): se usa sobre todo desde el celu en el local.
7. **Ruta** en `app/router.tsx`, dentro de `RequireSession` con los `roles` que dice el contrato §4.1, y la
   entrada del `MENU` de `AppLayout` solo para esos roles.
8. **Recorrido manual** con el backend local, criterio por criterio de la historia (sección 5).
9. **Verificación** (sección 5).

---

## 4. Reglas del frontend que no se negocian

1. **No calcules lo que calcula el backend:** precio según el medio de pago, recargo, totales, stock
   disponible, si se puede vender. La pantalla muestra lo que llega. Si el contrato no dice que el front
   calcula algo, no lo calcula.
   - **Excepciones** (las únicas):
     - Contrato S2 §8 #18: la vista previa del precio tarjeta en el formulario de prenda
       (`features/products/card-price-preview.ts`). Es una sugerencia; vale lo que guarda el backend.
     - HU-09 (aprobada por jazmin): "Falta cobrar" en el pago mixto, total menos los montos escritos, en
       centavos exactos (`features/sales/money-input.ts`). Es una ayuda; si la venta cierra lo decide el
       backend (`PAYMENTS_TOTAL_MISMATCH`).
2. **Roles:**
   - Se tipan con `Role` (`'OWNER' | 'EMPLOYEE'`) de `@/shared/api/client`.
   - En pantalla se dice "Jefa" y "Empleada".
   - Que un botón no se vea no reemplaza al `403` del backend: hacen falta las dos cosas.
3. **Sesión:** el access token vive **solo en memoria** (nunca `localStorage`). La API se llama siempre por
   `/api` relativo (proxy de Vite en local, rewrite de Vercel en producción) para que la cookie de sesión sea
   del mismo sitio.
4. **Errores:** se decide por `code` (contrato §5) con `apiErrorCode(e)`, **nunca por el texto**. Para mostrar, el `message` que
   manda el backend, cerca de donde pasó (`apiErrorMessage`). `message` puede ser un arreglo.
5. **Fechas:** la API manda ISO UTC; la pantalla muestra `dd/mm/aaaa hh:mm` en hora de Argentina.
6. **Plata:** pesos argentinos con `$` y separador de miles. Formato de entrada:
   - prendas y configuración (HU-03, `shared/lib/amount.ts`): solo dígitos, decimales con coma o punto, sin
     puntos de miles;
   - montos al cobrar (HU-09, `features/sales/money-input.ts`): "12000" o "12.000", centavos solo con coma
     ("12.000,50"); el punto es siempre de miles.
7. **Colores y letra** solo con las variables de `styles/globals.css` (`bg-brand`, `text-brand-dark`,
   `text-brand-ink`, `text-muted`…), sacadas del logo (HU-15). Toda la app va en Lora; el nombre del local
   es la imagen `shared/assets/logo.webp` (o `logo-nombre.webp`), no una fuente. Sobre el dorado (`bg-brand`)
   el texto va en `text-brand-ink`, no blanco (no se lee).
8. **Mostrador primero:** botones grandes, pocos pasos. Registrar una venta en 3 pasos como máximo (RNF-01).
9. **Textos** en castellano con voseo: "Ingresá", "Buscá", "Guardá".
10. **No instales dependencias** sin permiso: ni React Hook Form, ni Zod, ni MSW, ni librerías de
    componentes, fechas o gráficos. Los componentes de shadcn/ui se agregan con `npx shadcn add <nombre>`,
    también con permiso, y quedan en `shared/components/ui/`.
11. **Imports:** alias `@/`. Un feature no importa archivos internos de otro: lo compartido va a `shared/`.
12. **Accesibilidad:** cada input con su `label`; los botones de solo ícono con `aria-label`; el color no es
    la única señal (un "sin stock" lleva texto, no solo rojo).
13. **No toques `backend/`.**

---

## 5. Verificar (desde `frontend/`)

```bash
npm run lint      # ESLint
npm run format    # Prettier sobre src/ (antes de commitear)
npm run build     # tsc -b + vite build: tiene que compilar sin errores
npm run dev       # con el backend local levantado, para el recorrido manual
```

**El frontend no tiene framework de tests.** Si hace falta uno, se pregunta. El CI corre `npm ci`, lint y
build en cada PR.

La verificación es un **recorrido manual** con el backend local. Por cada criterio de la historia:
1. qué hiciste;
2. con qué rol (la jefa del seed y la empleada de prueba de `SEED_DEMO_DATA`);
3. qué viste.

También probá:
- cada caso de error del contrato;
- cada rol que ve la pantalla, y que el otro rol no la ve;
- el estado vacío y el de carga;
- la pantalla en el ancho de un celular.
