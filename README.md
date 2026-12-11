# Sistema de stock y ventas

App web para un local de ropa: stock por talle y color, ventas que descuentan stock solas,
pagos con varios medios (mixto incluido) y permisos por rol (jefa y empleadas).

El plan de proyecto y el seguimiento Scrum (historias HU-XX, requerimientos RF-XX) están en el
Drive del proyecto. Cada commit menciona su historia, por ejemplo `HU-01: esquema inicial`.

## Trabajar con Claude

Las reglas para Claude Code están en `CLAUDE.md` (raíz, `backend/` y `frontend/`). Para arrancar una
historia: `/historia HU-XX backend`. Más en `como-usar-claude.md`.

## Estructura

| Carpeta | Qué hay | Se publica en |
|---|---|---|
| `backend/` | API NestJS + Prisma (PostgreSQL) | Render (`render.yaml`) |
| `frontend/` | React + Vite + Tailwind (shadcn/ui) | Vercel (`frontend/vercel.json`) |
| `docs/` | Requerimientos, backlog, modelo de datos y una carpeta por sprint (historias y contrato de API) | — |

La base de producción está en Neon (no en Render: la base gratis de Render vence a los 30 días).

## Levantar todo en local

Requisitos: Node 22 (ver `.nvmrc`) y Docker.

```bash
# 1. Base de datos
docker compose up -d

# 2. Backend (http://localhost:3000/api)
cd backend
cp .env.example .env        # completar JWT_SECRET y SEED_OWNER_* (y SEED_DEMO_* para datos de prueba)
npm install
npm run db:migrate          # crea las tablas
npm run db:seed             # talles, configuración, usuaria jefa (y datos de prueba)
npm run start:dev

# 3. Frontend (http://localhost:5173), en otra terminal
cd frontend
npm install
npm run dev
```

Entrá con la usuaria jefa del seed. La pantalla de inicio muestra si el servidor y la base responden.

## Comandos útiles

| Dónde | Comando | Para qué |
|---|---|---|
| backend | `npm test` | Pruebas unitarias (Jest) |
| backend | `npm run test:e2e` | Pruebas e2e con Supertest contra `DATABASE_URL_TEST` (crear antes `stock_test`) |
| backend | `npm run lint` | Linter (oxlint) |
| backend | `npm run db:migrate -- --name algo` | Nueva migración después de cambiar `schema.prisma` |
| backend | `npx prisma studio` | Ver y editar la base en el navegador |
| frontend | `npm run lint` / `npm run build` | Linter y build |

GitHub Actions corre lint, pruebas y build en cada Pull Request a `main`.

## Sesiones y permisos

- `POST /api/auth/login` devuelve un access token de 15 minutos; el front lo guarda solo en memoria.
- El token de renovación va en una cookie httpOnly (`/api/auth`), se rota en cada uso y dura
  hasta 12 horas. Por eso el front llama a la API por `/api` relativo (proxy de Vite o rewrite de
  Vercel): así la cookie es del mismo sitio.
- Toda ruta pide sesión salvo las marcadas `@Public()`. Las de la jefa llevan `@Roles(UserRole.OWNER)`.
- Dar de baja, cambiar contraseña o rol cierra las sesiones de esa usuaria al instante.

## Publicar (Sprint 1, HU-01)

1. **Neon**: crear el proyecto y copiar la connection string (con `?sslmode=require`).
2. **Render**: New > Blueprint, elegir este repo (lee `render.yaml`). Cargar `DATABASE_URL`
   (la de Neon) y `CORS_ORIGIN` (la URL de Vercel). `JWT_SECRET` lo genera Render solo. El build aplica las migraciones solo.
   Después, una vez, correr el seed desde la Shell de Render con las variables `SEED_OWNER_*`.
3. **Vercel**: importar el repo con Root Directory `frontend`. Antes, reemplazar en
   `frontend/vercel.json` el host `CAMBIAR-POR-EL-SERVICIO.onrender.com` por el de Render.
4. Abrir la URL de Vercel en la compu y en el celular: tiene que decir "Servidor funcionando".

Las cuentas van a nombre del local (RNF-12).
