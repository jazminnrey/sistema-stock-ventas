# Contrato de API — Sprint 1

**Versión:** v1 (borrador, 10/12/2026). Describe la API de HU-01 (en `main`) y de HU-02 (rama
`HU-02-login-roles`, PR #1). **No está aprobado:** las reglas marcadas como *propuesta* en la §8.3 esperan
el OK de jazmin. Cuando se aprueben, se saca la marca y se sube a v2.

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
- Duraciones: *propuesta* §8.3 #1.

#### 3.2.1 `POST /auth/login` (RF-04)

Cuerpo:

| Campo | Tipo | Reglas |
|---|---|---|
| `username` | string | obligatorio, hasta 50. Se compara sin mayúsculas ni espacios en los bordes |
| `password` | string | obligatorio, hasta 72 |

| Caso | Status | Respuesta |
|---|---|---|
| Usuaria activa y contraseña correcta | 200 | `SessionResponse` + cookie `refresh_token` |
| Usuario inexistente, contraseña incorrecta o usuaria dada de baja | 401 | `message: "Usuario o contraseña incorrectos"` (el mismo en los tres casos) |
| Falta un campo o sobra uno | 400 | `message: string[]` |

#### 3.2.2 `POST /auth/refresh`

Sin cuerpo. Usa la cookie.

| Caso | Status | Respuesta |
|---|---|---|
| Cookie válida, sesión abierta y usuaria activa | 200 | `SessionResponse` + cookie nueva |
| Sin cookie, cookie ya usada, sesión vencida o revocada, usuaria dada de baja | 401 | `message: "Sesión vencida"` |

#### 3.2.3 `POST /auth/logout` (RF-05)

Con sesión. Revoca la sesión del token y borra la cookie. **204** sin cuerpo.

#### 3.2.4 `GET /auth/me`

Con sesión. **200** `SessionUser`.

### 3.3 Usuarias (RF-01 a RF-03) — solo jefa

Una empleada recibe **403** `message: "No tenés permiso para esta acción"` en todas.

#### 3.3.1 `GET /users`

**200** `UserRow[]`, activas primero y después por nombre.

#### 3.3.2 `POST /users` (RF-01)

| Campo | Tipo | Reglas |
|---|---|---|
| `name` | string | obligatorio, hasta 80 |
| `username` | string | *propuesta* §8.3 #3 |
| `password` | string | *propuesta* §8.3 #2 |
| `role` | `Role` | obligatorio |

| Caso | Status | Respuesta |
|---|---|---|
| Creada | 201 | `UserRow` |
| Usuario repetido | 409 | `message: "Ya existe una usuaria con ese usuario"` |
| Validación | 400 | `message: string[]` |

#### 3.3.3 `PATCH /users/:id` (RF-02)

Campos opcionales: `name`, `role`, `password` (mismas reglas que el alta).

| Caso | Status | Respuesta |
|---|---|---|
| Actualizada | 200 | `UserRow` |
| Cambió la contraseña (o el rol, *propuesta* §8.3 #6) | 200 | Además se revocan todas sus sesiones |
| No existe | 404 | `message: "No existe esa usuaria"` |
| Cambiar el propio rol | 400 | `message: "No podés cambiar tu propio rol"` (*propuesta* §8.3 #4) |
| Dejar al local sin jefa activa | 400 | `message: "Tiene que quedar al menos una jefa activa"` (*propuesta* §8.3 #4) |

#### 3.3.4 `DELETE /users/:id` (RF-03)

Baja lógica: `active = false` y se revocan sus sesiones. Sus ventas quedan. **204**.

| Caso | Status | Respuesta |
|---|---|---|
| Darse de baja a sí misma | 400 | `message: "No podés darte de baja a vos misma"` (*propuesta*) |
| Última jefa activa | 400 | `message: "Tiene que quedar al menos una jefa activa"` (*propuesta*) |
| No existe | 404 | `message: "No existe esa usuaria"` |

#### 3.3.5 `POST /users/:id/reactivate`

*Propuesta* §8.3 #5. **200** `UserRow`. **404** si no existe.

---

## 4. Permisos y configuración

### 4.1 Matriz de este sprint (de la tabla 4.9 del plan)

| Endpoint | Jefa | Empleada |
|---|---|---|
| `/health`, `/auth/login`, `/auth/refresh` | Sí (público) | Sí (público) |
| `/auth/logout`, `/auth/me` | Sí | Sí |
| `/users/*` | Sí | No (403) |

Toda ruta pide sesión salvo las marcadas `@Public()`. Sin token o con token inválido: **401**
`message: "Falta iniciar sesión"` o `"Sesión vencida"`.

### 4.2 Variables de entorno (backend)

| Variable | Para qué |
|---|---|
| `DATABASE_URL` | Base (Neon en producción) |
| `DATABASE_URL_TEST` | Base de las pruebas e2e (local, con "test" en el nombre) |
| `PORT` | Puerto (Render lo define) |
| `CORS_ORIGIN` | Orígenes del front, separados por coma |
| `JWT_SECRET` | Firma de los tokens, mínimo 32 caracteres |
| `JWT_ACCESS_TTL_SECONDS`, `SESSION_TTL_SECONDS` | Duraciones (§8.3 #1) |
| `BCRYPT_COST` | Costo de bcrypt |
| `SEED_OWNER_*`, `SEED_DEMO_*` | Seed |

---

## 5. Formato de error

El de NestJS:

```json
{ "statusCode": 401, "message": "Usuario o contraseña incorrectos", "error": "Unauthorized" }
```

`message` es `string`, o `string[]` en errores de validación (400). Mensajes en castellano con voseo.
**No hay `code` por error todavía:** ver §8.3 #7.

---

## 8. Decisiones

### 8.3 Decisiones propuestas (a confirmar por jazmin)

Ninguna sale del plan. Están implementadas en la rama `HU-02-login-roles` y se pueden cambiar.

| # | Tema | Propuesta |
|---|---|---|
| 1 | Duración | Access token 15 min; sesión de 12 h como máximo |
| 2 | Contraseña | 8 a 72 caracteres, sin otras reglas |
| 3 | Usuario | `^[a-z0-9._]{3,30}$` |
| 4 | Jefa activa | Siempre queda al menos una; nadie se da de baja ni cambia su propio rol |
| 5 | Reactivar | Se puede reactivar una usuaria dada de baja |
| 6 | Cambio de rol | Cierra las sesiones de esa usuaria, igual que el cambio de contraseña |
| 7 | Códigos de error | Sin `code` por ahora. Pregunta: ¿agregar `code` como en Vitto Club? |

### 8.4 Decisiones de HU-01 (ya en `main`)

Ver `docs/modelo-de-datos.md`: plata en `Decimal(12,2)`, color `""` en vez de `NULL`, CHECK de stock y cuotas,
historiales que no se editan ni se borran, recargo guardado por prenda.
