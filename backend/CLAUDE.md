# CLAUDE.md — Backend

Completa al [`CLAUDE.md` de la raíz](../CLAUDE.md). Leé los dos. Si algo de acá choca con el de la raíz,
preguntá.

**Stack:** NestJS 12 en TypeScript con ESM (`"type": "module"`), Prisma 7 con `@prisma/adapter-pg` y
PostgreSQL 16, `class-validator`, JWT (`@nestjs/jwt`), bcryptjs, Jest + Supertest, oxlint y Prettier.

> **Estado:** en `main` están `prisma/`, `health/` y el seed. `auth/`, `users/`, `common/decorators.ts` y
> `test/e2e-app.ts` llegan con HU-02 (PR #1, rama `HU-02-login-roles`).

---

## 1. Estructura

```text
backend/
  prisma/
    schema.prisma          # fuente de verdad del modelo
    migrations/            # una carpeta por migración; no se editan las ya commiteadas
    seed.ts                # talles, configuración, jefa inicial (+ datos de prueba)
  src/
    main.ts                # prefijo /api, ValidationPipe, CORS, cookies
    app.module.ts
    prisma/                # PrismaService global
    common/decorators.ts   # @Public, @Roles, @CurrentUser
    health/                # GET /api/health (público; lo usa Render)
    <modulo>/
      <modulo>.module.ts
      <modulo>.controller.ts
      <modulo>.service.ts
      dto/                 # un DTO por body o query, con class-validator
      *.spec.ts            # unitarias, al lado del archivo
  test/
    *.e2e-spec.ts          # Supertest contra la base de pruebas
    e2e-app.ts             # createTestApp, resetDatabase, createUser
```

Módulos previstos según el backlog: `auth` y `users` (HU-02), `catalog` o `products` (HU-03 a HU-06),
`stock` (HU-12), `sales` (HU-07 a HU-11, HU-13, HU-14). Antes de crear uno, preguntá el nombre si no
está en el pedido.

**Imports ESM:** los imports relativos llevan `.js` aunque el archivo sea `.ts`
(`import { X } from './x.service.js'`).

---

## 2. Paso a paso de una historia

1. Leé la historia y sus RF (`docs/historias.md`, `docs/requerimientos.md`).
2. **Esquema**, si la historia lo pide: cambiás `schema.prisma` y creás la migración
   (`npm run db:migrate -- --name ...`). CHECK y triggers a mano en el SQL nuevo. Actualizá
   `docs/modelo-de-datos.md`.
3. **Servicio** con la lógica. Lo que toca stock o ventas va en `prisma.$transaction`.
4. **DTO** con `class-validator` y mensajes en castellano.
5. **Controller**: `@Roles(UserRole.OWNER)` en lo que es solo de la jefa (tabla 4.9).
6. **Respuestas**: nunca devuelvas el modelo de Prisma entero. Armá el objeto de salida; sin
   `passwordHash`, y sin `cost` ni `cardSurchargePct` para empleadas.
7. **Pruebas e2e**: el caso feliz, cada error y cada rol (jefa y empleada).
8. Unitarias para la lógica con cuentas (precios, totales, pago mixto).
9. `npm run lint`, `npm test`, `npm run test:e2e`, `npm run build`.

---

## 3. Reglas del backend

1. **Transacciones.** Venta, anulación, ajuste o ingreso de stock: todo en una sola `$transaction`.
   Para descontar stock usá un update condicional (`where: { id, stock: { gte: cantidad } }`) o dejá que
   falle el CHECK; nunca leas y después escribas sin control (dos ventas a la vez).
2. **Movimiento por cada cambio de stock**, con `stockAfter` real.
3. **Plata con `Prisma.Decimal`.** No conviertas a `number` para sumar.
4. **Errores** con las excepciones de Nest (`BadRequestException`, `NotFoundException`,
   `ConflictException`, `ForbiddenException`) y mensaje en castellano para la pantalla.
5. **Validación global** con `whitelist` y `forbidNonWhitelisted`: un campo de más da 400.
6. **Sesiones:** access token de 15 min en `Authorization: Bearer`; refresh en cookie httpOnly
   `refresh_token` (path `/api/auth`), rotado en cada uso. El `JwtAuthGuard` global revisa que la sesión
   siga abierta. No lo saltees con `@Public()` salvo login, refresh y health.
7. **Variables nuevas** van a `.env.example` (con comentario) y, si hacen falta en producción, a `render.yaml`.

---

## 4. Pruebas

- **Unitarias** (`npm test`): `src/**/*.spec.ts`, sin base.
- **E2E** (`npm run test:e2e`): levantan la app entera contra `DATABASE_URL_TEST`, que tiene que ser local
  y tener "test" en el nombre (si no, se niegan a correr: borran todo). Cada test arranca con
  `resetDatabase` y crea sus usuarias con `createUser`.
- Crear la base de pruebas una vez: `docker exec stock_db createdb -U stock stock_test` y
  `DATABASE_URL=<la de test> npx prisma migrate deploy`.
- En CI corren las dos, con un PostgreSQL de servicio.

---

## 5. Verificar (desde `backend/`)

```bash
npm run lint
npm test
npm run test:e2e
npm run build
```
