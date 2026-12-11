# CLAUDE.md — Backend

Este archivo completa al [`CLAUDE.md` de la raíz](../CLAUDE.md). Leé los dos. Si algo de acá choca con el
de la raíz, preguntá.

**Stack:**
- NestJS 12 en TypeScript con módulos ESM (`"type": "module"`).
- Prisma 7 con `@prisma/adapter-pg` y PostgreSQL 16 (Neon en producción).
- `class-validator` y `class-transformer`.
- JWT con `@nestjs/jwt`, `bcryptjs` y `cookie-parser` (llegan con HU-02).
- Jest para unitarias y Supertest para e2e.
- oxlint y Prettier.

> **Estado:** en `main` están `prisma/`, `health/`, el seed, `auth/`, `users/`, `common/decorators.ts` y
> `test/e2e-app.ts` (HU-02, PR #1). El formato de error (`common/api-exception.ts`,
> `common/http-exception.filter.ts`, `common/validation.ts`) llega con la rama `feature/HU-02-codigos-de-error`.

---

## 1. Fuente de verdad del backend: el contrato

**`docs/sprint-N/API_CONTRACT_SPRINT_N.md` del sprint en curso es lo único que define qué se construye.**
En particular:

- **Rutas y métodos** (§1).
- **Tipos, cuerpos y respuestas** (§2 y §3), con los nombres exactos de los campos y los nulos.
- **Validaciones** y **mensajes** en castellano (§3).
- **Errores:** status y mensaje de cada caso (§3 y §5).
- **Permisos por endpoint** (§4.1), que bajan la tabla 4.9 del plan.
- **Variables de entorno** (§4.2).
- **Decisiones** (§8): lo marcado *propuesta* no está aprobado.

Los contratos de sprints anteriores siguen valiendo para lo que ya existe.

**Si el contrato no dice algo, no lo decidís vos:** preguntá. `docs/requerimientos.md` dice *qué* hace el
sistema; el contrato dice *cómo* lo expone la API. Si un RF pide algo que el contrato no baja a detalle,
preguntá antes de diseñar el endpoint.

**El modelo de datos** es `prisma/schema.prisma`, explicado en `docs/modelo-de-datos.md`. Lo que ya existe
no se toca salvo que la historia lo pida en su contrato.

---

## 2. Lectura obligatoria antes de la primera tarea

| Documento | Para qué |
|---|---|
| `docs/modelo-de-datos.md` | Tablas, restricciones de la base y el porqué de cada decisión |
| `prisma/schema.prisma` | Modelos, enums y relaciones |
| `prisma/migrations/*/migration.sql` | Los CHECK y triggers que Prisma no muestra |
| `docs/sprint-N/API_CONTRACT_SPRINT_N.md` | El contrato del sprint |
| `src/auth/` (HU-02) | Cómo funcionan la sesión, `@Public()` y `@Roles()` |

---

## 3. Estructura de un módulo

Copiá la de un módulo que ya exista (`src/users/`, con HU-02). **No** se usa arquitectura hexagonal:
módulos de Nest simples.

```text
src/<modulo>/
  <modulo>.module.ts
  <modulo>.controller.ts       # rutas, @Roles, DTOs; sin lógica
  <modulo>.service.ts          # lógica y acceso a Prisma
  <modulo>.service.spec.ts     # unitarias de la lógica con cuentas
  dto/
    create-<cosa>.dto.ts       # un DTO por cuerpo o query, con class-validator
```

Compartido:

| Ruta | Qué hay |
|---|---|
| `src/prisma/` | `PrismaService` global |
| `src/common/decorators.ts` | `@Public()`, `@Roles()`, `@CurrentUser()` |
| `src/health/` | `GET /api/health` |
| `test/e2e-app.ts` | `createTestApp`, `resetDatabase`, `createUser` para los e2e |

**Nombre de un módulo nuevo:** si no está en la historia o el contrato, preguntá.

**Imports ESM:** los imports relativos llevan `.js` aunque el archivo sea `.ts`
(`import { UsersService } from './users.service.js'`).

---

## 4. Paso a paso de una historia de backend

1. **Contrato.** Anotá los endpoints de la historia, la forma de cada respuesta y cada fila de errores.
2. **Esquema y migración** (solo si el contrato de la historia lo pide):
   - cambiás `prisma/schema.prisma`;
   - `npm run db:migrate -- --name <descripcion>`;
   - CHECK y triggers a mano en el `migration.sql` nuevo;
   - actualizás `docs/modelo-de-datos.md`.
3. **Servicio** con la lógica. Todo lo que toca stock, precios o ventas va en `prisma.$transaction`.
4. **DTO** con las reglas exactas del contrato y sus mensajes.
5. **Controller** con `@Roles(UserRole.OWNER)` donde la matriz del contrato dice "solo jefa".
6. **Respuesta** armada según el contrato: nunca el modelo de Prisma entero.
7. **Tests e2e:** el caso feliz, **cada error** del contrato y **cada rol** (jefa y empleada).
8. **Unitarias** para la lógica con cuentas (precios, recargo, totales, pago mixto).
9. **Lint, tests y build** (sección 7).

Al final de cada paso, revisá que no te desviaste del contrato.

---

## 5. Reglas del backend que no se negocian

1. **Transacciones.** Una venta, una anulación, un ingreso o un ajuste de stock se guardan enteros o no se
   guardan (RNF-08): todo en una sola `$transaction`.
2. **Stock sin carreras.** Para descontar, update condicional (`where: { id, stock: { gte: cantidad } }`) y
   revisar cuántas filas cambió, o dejar que falle el CHECK. Nunca leer el stock y escribir después sin
   control: dos ventas a la vez lo dejarían mal.
3. **Un `StockMovement` por cada cambio de stock**, en la misma transacción, con `stockAfter` real
   (RF-14). Los movimientos no se editan ni se borran: lo impide un trigger.
4. **Plata con `Prisma.Decimal`.** No conviertas a `number` para sumar ni comparar.
5. **Lo que la empleada no ve no sale en la respuesta** (RF-19): costo y % de recargo se filtran en el
   backend según el rol.
6. **Nunca devuelvas `passwordHash`.**
7. **Permisos en el servidor** (RNF-07): todo endpoint pide sesión salvo `@Public()`. Un endpoint de la jefa
   lleva `@Roles(UserRole.OWNER)`. `@Public()` solo en lo que el contrato marca como público.
8. **Errores** con el formato del contrato §5: `{ statusCode, code, message }`, con el `code` y el mensaje
   exactos de la tabla del endpoint. Un `code` que no está en el contrato no se inventa: se pregunta.
   En el código: `throw new ApiException(HttpStatus.X, 'CODE', 'Mensaje')` (`src/common/api-exception.ts`);
   el tipo `ErrorCode` lista los `code` del contrato. Un `:id` se lee con `ParseIdPipe`
   (`src/common/validation.ts`). El filtro global (`src/common/http-exception.filter.ts`) arma la respuesta y
   convierte cualquier otro error en 500 `INTERNAL_ERROR`.
9. **Validación global** con `whitelist` y `forbidNonWhitelisted`: un campo de más da 400.
10. **Baja lógica**, nunca `delete` de usuarias, prendas ni variantes.
11. **Variables nuevas** (si el contrato las pide) en `.env.example`, con comentario, y en `render.yaml` si
    hacen falta en producción.
12. **No toques `frontend/`.**

---

## 6. Tests

- **Unitarias** (`npm test`): `src/**/*.spec.ts`, sin base, con `jest.fn()` para Prisma.
- **E2E** (`npm run test:e2e`): `test/*.e2e-spec.ts`. Levantan la app entera contra `DATABASE_URL_TEST`.
  - Tiene que ser local y tener "test" en el nombre: si no, no corren (borran todo).
  - Cada test arranca con `resetDatabase` y crea sus usuarias con `createUser`.
  - Base de pruebas, una vez: `docker exec stock_db createdb -U stock stock_test` y
    `DATABASE_URL=<la de test> npx prisma migrate deploy`.
- **CI** (GitHub Actions): en cada PR a `main` corre lint, unitarias, e2e (con un PostgreSQL de servicio) y build.
- **Nunca** saltees ni desactives un test para que pase el CI.

---

## 7. Verificar (desde `backend/`)

```bash
npm run lint       # oxlint
npm test           # unitarias
npm run test:e2e   # e2e con Supertest
npm run build      # nest build
```

---

## 8. Documentación del repo

Si tu historia cambia algo de esto, actualizalo en el mismo PR:

| Cambio | Archivo |
|---|---|
| Tablas, columnas, CHECK o triggers | `docs/modelo-de-datos.md` |
| Variables de entorno | `.env.example`, `render.yaml` y el contrato del sprint (§4.2) |
| Comandos o pasos para levantar el proyecto | `README.md` |
