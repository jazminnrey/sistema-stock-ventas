# CLAUDE.md — Frontend

Completa al [`CLAUDE.md` de la raíz](../CLAUDE.md). Leé los dos. Si algo de acá choca con el de la raíz,
preguntá.

**Stack:** React 19, Vite 8, TypeScript, Tailwind 4, shadcn/ui (config en `components.json`),
TanStack Query, React Router 8, axios.

> **Estado:** en `main` está la base (inicio y estado del servidor). La sesión, `RequireSession`,
> `AppLayout` y `apiErrorMessage` llegan con HU-02 (PR #1, rama `HU-02-login-roles`).

---

## 1. Estructura

```text
frontend/src/
  app/
    main.tsx               # providers (Query, sesión, router)
    router.tsx             # rutas; las privadas van dentro de RequireSession
    layouts/AppLayout.tsx  # encabezado y menú según el rol
  features/<feature>/      # una carpeta por pantalla o grupo: auth, users, products, sales...
    XxxPage.tsx
    componentes, hooks y llamadas a la API del feature
  shared/
    api/client.ts          # axios con token, renovación de sesión y apiErrorMessage
    lib/utils.ts           # cn()
    components/ui/         # componentes de shadcn/ui (se agregan con `npx shadcn add ...`)
  styles/globals.css       # Tailwind y colores del local (@theme)
```

Un feature no importa archivos internos de otro: si hace falta compartir, va a `shared/`.

---

## 2. Paso a paso de una pantalla

1. Leé la historia, sus RF y lo que diga el pedido sobre cómo se ve (la demo de la clienta).
2. Tipos del feature iguales a lo que devuelve el backend (mirá el controller y el servicio).
3. Llamadas con `api` de `@/shared/api/client` y hooks de TanStack Query (`useQuery`, `useMutation`;
   `invalidateQueries` después de guardar).
4. Componentes y página. Primero el celular: se usa sobre todo desde el celu en el local (RNF-03).
5. Ruta en `app/router.tsx`, con `RequireSession roles={['OWNER']}` si es solo de la jefa, y el ítem en
   el `MENU` de `AppLayout` con sus roles.
6. Probá a mano con el backend local (`npm run dev` en las dos capas), con una usuaria de cada rol.
7. `npm run lint` y `npm run build`.

---

## 3. Reglas del frontend

1. **El front no decide permisos ni precios.** Oculta lo que el rol no usa, pero el control real es del
   backend. Los totales y el precio por medio de pago los calcula el backend; el front solo los muestra.
2. **El access token vive en memoria**, nunca en `localStorage`. La API se llama siempre por `/api`
   relativo (proxy de Vite en local, rewrite de Vercel en producción) para que la cookie sea del mismo sitio.
3. **Errores:** mostrá `apiErrorMessage(error)` cerca de donde pasó.
4. **Mostrar plata** como pesos argentinos: `new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' })`.
5. **Fechas** en `dd/mm/aaaa hh:mm`, hora de Argentina.
6. **Colores** solo con las variables de `globals.css` (`bg-brand`, `text-brand-ink`, `text-muted`...).
   Cuando llegue el logo se cambian ahí (HU-15).
7. **Mostrador primero:** botones grandes, pocos pasos. Registrar una venta en 3 pasos como máximo (RNF-01).
8. **Textos** en castellano con voseo: "Ingresá", "Buscá", "Guardá".
9. **Componentes de shadcn/ui:** se agregan con `npx shadcn add <componente>` (pedí permiso: es una
   dependencia nueva) y quedan en `shared/components/ui/`.

---

## 4. Verificar (desde `frontend/`)

```bash
npm run lint
npm run build
```
