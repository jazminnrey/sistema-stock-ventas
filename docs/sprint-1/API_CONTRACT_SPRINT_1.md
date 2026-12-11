# Contrato de API — Sprint 1

**Versión:** v3 (11/12/2026). Describe la API de HU-01 y de HU-02 (en `main` desde el PR #1; el `code` de
los errores, rama `feature/HU-02-codigos-de-error`). Las decisiones de la §8.3 las aprobó jazmin el
10/12/2026; las de la §5.1 sobre `NOT_FOUND`, el `:id` y el orden de `CANNOT_CHANGE_OWN_ROLE`, el 11/12/2026.

**Fuente de verdad del backend y del frontend** para todo lo de este sprint: rutas, cuerpos, respuestas,
errores y permisos. Si el código no coincide con este archivo, manda este archivo (o se corrige este archivo
en el mismo PR, con el OK de jazmin).

---

## 1. Endpoints

Todas las rutas llevan el prefijo `/api`.

| Método | Ruta | Quién | Historia | Sección |
|---|---|---|---|---|
| GET | `/health` | Público | HU-01 | §3.1 |
| POST | `/auth/login` | Público | HU-02 | §3.2.1 |
| POST | `/auth/refresh` | Público (con cookie) | HU-02 | §3.2.2 |
| POST | `/auth/logout` | Con sesión | HU-02 | §3.2.3 |
| GET | `/auth/me` | Con sesión | HU-02 | §3.2.4 |
| GET | `/users` | Jefa | HU-02 | §3.3.1 |
| POST | `/users` | Jefa | HU-02 | §3.3.2 |
| PATCH | `/users/:id` | Jefa | HU-02 | §3.3.3 |
| DELETE | `/users/:id` | Jefa | HU-02 | §3.3.4 |
| POST | `/users/:id/reactivate` | Jefa | HU-02 | §3.3.5 |

---

## 2. Tipos

```ts
type Role = 'OWNER' | 'EMPLOYEE'   // jefa | empleada

interface SessionUser {            // la usuaria de la sesión
  id: number
  name: string
  username: string
  role: Role
}

interface UserRow extends SessionUser {   // listado de usuarias (solo jefa)
  active: boolean
}

interface SessionResponse {
  accessToken: string              // JWT, va en Authorization: Bearer <token>
  user: SessionUser
}
```

Nunca se devuelve `passwordHash`.

---

## 3. Detalle

### 3.1 `GET /health`

Público. Lo usan Render (health check) y la tarea que lo mantiene despierto.

| Caso | Status | Cuerpo |
|---|---|---|
| Servidor y base responden | 200 | `{ "status": "ok", "database": "up" }` |
| La base no responde | 503 | `{ "status": "error", "database": "down" }` |

### 3.2 Sesión

**Cómo funciona:**
- `accessToken` en el cuerpo; el front lo guarda **solo en memoria** y lo manda en `Authorization: Bearer`.
- Token de renovación en la cookie `refresh_token`: `HttpOnly`, `SameSite=Lax`, `Path=/api/auth`, `Secure`
  en producción. Se guarda hasheado (tabla `sessions`) y **se rota en cada uso**: el anterior deja de valer.
- Cada request con token revisa que la sesión siga abierta y la usuaria activa. Si no, `401`.
- Duraciones: access token de **15 minutos**; sesión de **12 horas** como máximo desde el ingreso (§8.3 #1).

#### 3.2.1 `POST /auth/login` (RF-04)

Cuerpo:

| Campo | Tipo | Reglas |
|---|---|---|
| `username` | string | obligatorio, hasta 50. Se compara sin mayúsculas ni espacios en los bordes |
| `password` | string | obligatorio, hasta 72 |

| Caso | Status | `code` | Mensaje |
|---|---|---|---|
| Usuaria activa y contraseña correcta | 200 | — | `SessionResponse` + cookie `refresh_token` |
| Usuario inexistente, contraseña incorrecta o usuaria dada de baja | 401 | `INVALID_CREDENTIALS` | "Usuario o contraseña incorrectos" (el mismo en los tres casos) |
| Falta un campo o sobra uno | 400 | `VALIDATION_ERROR` | `string[]` |

#### 3.2.2 `POST /auth/refresh`

Sin cuerpo. Usa la cookie.

| Caso | Status | `code` | Mensaje |
|---|---|---|---|
| Cookie válida, sesión abierta y usuaria activa | 200 | — | `SessionResponse` + cookie nueva |
| Sin cookie, cookie ya usada, sesión vencida o revocada, usuaria dada de baja | 401 | `SESSION_EXPIRED` | "Sesión vencida" |

#### 3.2.3 `POST /auth/logout` (RF-05)

Con sesión. Revoca la sesión del token y borra la cookie. **204** sin cuerpo.

#### 3.2.4 `GET /auth/me`

Con sesión. **200** `SessionUser`.

### 3.3 Usuarias (RF-01 a RF-03) — solo jefa

Una empleada recibe **403** `FORBIDDEN`, "No tenés permiso para esta acción", en todas.

#### 3.3.1 `GET /users`

**200** `UserRow[]`, activas primero y después por nombre.

#### 3.3.2 `POST /users` (RF-01)

| Campo | Tipo | Reglas |
|---|---|---|
| `name` | string | obligatorio, hasta 80. Mensajes: "Ingresá el nombre" (vacío) y "El nombre puede tener hasta 80 caracteres" (aprobados el 11/12/2026) |
| `username` | string | `^[a-z0-9._]{3,30}$`: minúsculas, números, punto o guion bajo, de 3 a 30 (§8.3 #3). Mensaje: "El usuario va en minúsculas, de 3 a 30 letras, números, punto o guion bajo" |
| `password` | string | de 8 a 72 caracteres (§8.3 #2). Mensajes: "La contraseña tiene que tener al menos 8 caracteres" y "La contraseña puede tener hasta 72 caracteres" (este último, aprobado el 11/12/2026) |
| `role` | `Role` | obligatorio |

| Caso | Status | `code` | Mensaje |
|---|---|---|---|
| Creada | 201 | — | `UserRow` |
| Usuario repetido | 409 | `USERNAME_TAKEN` | "Ya existe un usuario con ese nombre de usuario" |
| Validación | 400 | `VALIDATION_ERROR` | `string[]` |

#### 3.3.3 `PATCH /users/:id` (RF-02)

Campos opcionales: `name`, `role`, `password` (mismas reglas que el alta).

| Caso | Status | `code` | Mensaje |
|---|---|---|---|
| Actualizada | 200 | — | `UserRow` |
| Cambió la contraseña o el rol (§8.3 #6) | 200 | — | `UserRow`; además se revocan todas sus sesiones |
| No existe | 404 | `USER_NOT_FOUND` | "No existe ese usuario" |
| Cambiar el propio rol | 400 | `CANNOT_CHANGE_OWN_ROLE` | "No podés cambiar tu propio rol" (§8.3 #4) |
| Dejar al local sin jefa activa | 400 | `LAST_OWNER` | "Tiene que quedar al menos una jefa activa" (§8.3 #4) |
| Validación | 400 | `VALIDATION_ERROR` | `string[]` |

#### 3.3.4 `DELETE /users/:id` (RF-03)

Baja lógica: `active = false` y se revocan sus sesiones. Sus ventas quedan. **204**.

| Caso | Status | `code` | Mensaje |
|---|---|---|---|
| Darse de baja a sí misma | 400 | `CANNOT_DEACTIVATE_SELF` | "No podés darte de baja a vos misma" (§8.3 #4) |
| Última jefa activa | 400 | `LAST_OWNER` | "Tiene que quedar al menos una jefa activa" (§8.3 #4) |
| No existe | 404 | `USER_NOT_FOUND` | "No existe ese usuario" |

#### 3.3.5 `POST /users/:id/reactivate`

Reactiva una usuaria dada de baja (§8.3 #5). **200** `UserRow`. **404** `USER_NOT_FOUND` si no existe.

---

## 4. Permisos y configuración

### 4.1 Matriz de este sprint (de la tabla 4.9 del plan)

| Endpoint | Jefa | Empleada |
|---|---|---|
| `/health`, `/auth/login`, `/auth/refresh` | Sí (público) | Sí (público) |
| `/auth/logout`, `/auth/me` | Sí | Sí |
| `/users/*` | Sí | No (403) |

Toda ruta pide sesión salvo las marcadas `@Public()`. Sin token: **401** `UNAUTHENTICATED`, "Falta iniciar
sesión". Token vencido o inválido, o sesión cerrada: **401** `SESSION_EXPIRED`, "Sesión vencida". Rol sin
permiso: **403** `FORBIDDEN`.

### 4.2 Variables de entorno (backend)

| Variable | Para qué |
|---|---|
| `DATABASE_URL` | Base (Neon en producción) |
| `DATABASE_URL_TEST` | Base de las pruebas e2e (local, con "test" en el nombre) |
| `PORT` | Puerto (Render lo define) |
| `CORS_ORIGIN` | Orígenes del front, separados por coma |
| `JWT_SECRET` | Firma de los tokens, mínimo 32 caracteres |
| `JWT_ACCESS_TTL_SECONDS`, `SESSION_TTL_SECONDS` | Duraciones: 900 y 43200 (§8.3 #1) |
| `BCRYPT_COST` | Costo de bcrypt |
| `SEED_OWNER_*`, `SEED_DEMO_*` | Seed. En producción, `SEED_OWNER_NAME=María` y `SEED_OWNER_USERNAME=maria` (§8.3 #8) |

---

## 5. Formato de error

Todo error de la API (salvo `GET /health`, §3.1) responde:

```json
{ "statusCode": 401, "code": "INVALID_CREDENTIALS", "message": "Usuario o contraseña incorrectos" }
```

- `code`: identificador fijo en inglés y mayúsculas. **El frontend decide por `code`, nunca por el texto.**
- `message`: texto en castellano con voseo para mostrar en pantalla. Es `string`, o `string[]` cuando
  `code` es `VALIDATION_ERROR`.
- Un error que no está en esta tabla (un bug) responde 500 `INTERNAL_ERROR`, "Algo salió mal. Probá de nuevo.",
  sin detalles internos.

### 5.1 Todos los `code` del Sprint 1

| `code` | Status | Cuándo |
|---|---|---|
| `VALIDATION_ERROR` | 400 | El cuerpo no cumple las reglas, falta un campo o sobra uno. También: el cuerpo no es JSON válido (`["El cuerpo del pedido no es válido"]`) o el `:id` no es un entero de 1 a 2147483647 (`["El id tiene que ser un número"]`) |
| `INVALID_CREDENTIALS` | 401 | Login con usuario inexistente, contraseña incorrecta o usuaria dada de baja |
| `UNAUTHENTICATED` | 401 | Ruta privada sin token |
| `SESSION_EXPIRED` | 401 | Token vencido o inválido, sesión cerrada o revocada, refresh sin cookie o ya usado |
| `FORBIDDEN` | 403 | El rol no tiene permiso |
| `NOT_FOUND` | 404 | La ruta no existe: "No existe esa ruta" |
| `USER_NOT_FOUND` | 404 | La usuaria del `:id` no existe |
| `USERNAME_TAKEN` | 409 | Ya hay una usuaria con ese usuario |
| `CANNOT_CHANGE_OWN_ROLE` | 400 | La jefa intenta cambiar su propio rol. Se revisa antes que `LAST_OWNER`: si se cumplen las dos, responde este |
| `CANNOT_DEACTIVATE_SELF` | 400 | La jefa intenta darse de baja a sí misma |
| `LAST_OWNER` | 400 | El cambio dejaría al local sin ninguna jefa activa |
| `INTERNAL_ERROR` | 500 | Error no previsto |

Cada sprint suma sus `code` en su propio contrato; los de este sprint no cambian de significado.

---

## 8. Decisiones

### 8.3 Decisiones del Sprint 1 (aprobadas por jazmin, 10/12/2026)

No salen del plan: se definieron en este sprint.

| # | Tema | Decisión |
|---|---|---|
| 1 | Duración | Access token de 15 min; sesión de 12 h como máximo |
| 2 | Contraseña | De 8 a 72 caracteres, sin otras reglas |
| 3 | Usuario | `^[a-z0-9._]{3,30}$` (por ejemplo `zoe`) |
| 4 | Jefa activa | Siempre queda al menos una jefa activa; nadie se da de baja ni cambia su propio rol |
| 5 | Reactivar | Una usuaria dada de baja se puede reactivar |
| 6 | Cambio de rol | Cierra las sesiones de esa usuaria, igual que el cambio de contraseña |
| 7 | Errores | Cada error lleva un `code` (§5) |
| 8 | Jefa inicial | En producción el seed crea a la jefa con nombre **María** y usuario **`maria`**. La contraseña la elige ella y no se escribe en el repo |
| 9 | Prototipo | La demo de la clienta queda en `docs/prototipo/demo.html` como prototipo del frontend |

### 8.4 Decisiones de HU-01 (ya en `main`)

Ver `docs/modelo-de-datos.md`: plata en `Decimal(12,2)`, color `""` en vez de `NULL`, CHECK de stock y cuotas,
historiales que no se editan ni se borran, recargo guardado por prenda.
