# Historias del Sprint 1

**Objetivo del sprint:** que la jefa y una empleada puedan entrar a la app publicada con su usuario y vean
pantallas distintas según su rol.

**Fuentes:** Seguimiento de proyecto (Sprint 1) y Plan v0.4 (RF-01 a RF-06, tabla 4.9, RNF-03, RNF-06,
RNF-07, RNF-12). Copias en [`../backlog.md`](../backlog.md) y [`../requerimientos.md`](../requerimientos.md).
Contrato de API: [`API_CONTRACT_SPRINT_1.md`](API_CONTRACT_SPRINT_1.md).

> Los criterios de aceptación (CA) salen del texto de los RF y de las tareas del Seguimiento. Lo que el plan
> no define está en la **sección 2 (pendientes)**: no se programa hasta que jazmin lo confirme.

---

## 0. Asignaciones

| Historia | Capa | Responsable | Rama | Carpeta | Estado |
|---|---|---|---|---|---|
| HU-01 | backend | jazmin | `main` (hecho) | `backend/prisma/`, `backend/src/health/` | Estructura, esquema, migración y seed hechos. Falta publicar y ordenar datos |
| HU-01 | frontend | jazmin | `main` (hecho) | `frontend/src/features/home/` | Base hecha. Falta publicar |
| HU-01 | infraestructura | jazmin | — | `render.yaml`, `frontend/vercel.json` | Falta crear cuentas y publicar |
| HU-02 | backend | jazmin | `HU-02-login-roles` (PR #1) | `backend/src/auth/`, `backend/src/users/` | En revisión |
| HU-02 | frontend | jazmin | `HU-02-login-roles` (PR #1) | `frontend/src/features/auth/`, `frontend/src/features/users/` | En revisión |

---

## HU-01 · Base técnica publicada

> Como desarrolladora, quiero la base de datos, el backend y el frontend publicados, para construir sobre
> algo que ya funciona en internet.

**RF:** ninguno (historia técnica). **RNF:** RNF-03, RNF-06, RNF-08, RNF-10, RNF-12. **Estimación:** 8 h.
**Depende de:** nada.

### Tareas (Seguimiento)

| Tarea | Estimación | Estado |
|---|---|---|
| Crear el repositorio y el proyecto web | 1 h | Hecho |
| Crear las cuentas de Vercel, Render y Neon a nombre del local | 1 h | Por hacer |
| Diseñar las tablas: prendas, variantes, ventas, detalle, pagos, movimientos de stock y usuarias | 3 h | Hecho (`docs/modelo-de-datos.md`) |
| Publicar la app vacía y verificar que abre en compu y celular | 1 h | Por hacer |
| Ordenar los datos del Drive para la carga (categorías, precios, códigos) | 2 h | Por hacer |

### Criterios de aceptación

- **CA-01.1** El repositorio tiene `backend/` y `frontend/` y se levantan en local siguiendo el README.
- **CA-01.2** El esquema tiene las tablas de prendas, variantes, ventas, detalle, pagos, movimientos de stock y
  usuarias, con una migración que se aplica sin errores sobre una base vacía.
- **CA-01.3** La base impide stock negativo (RNF-08).
- **CA-01.4** Las cuentas de Vercel, Render y Neon están a nombre del local, en planes gratuitos (RNF-12).
- **CA-01.5** La app publicada abre en la computadora y en el celular y muestra que el servidor y la base
  responden (RNF-03).
- **CA-01.6** Los datos del Drive quedan ordenados para la carga: categorías, precios y códigos.

---

## HU-02 · Inicio de sesión con roles

> Como jefa, quiero que cada persona entre con su usuario y vea solo lo que su rol permite, para proteger el
> stock y los precios.

**RF:** RF-01 a RF-06. **RNF:** RNF-07. **Estimación:** 8 h. **Depende de:** HU-01 (esquema `users`).

### Tareas (Seguimiento)

| Tarea | Estimación | Estado |
|---|---|---|
| Pantalla de inicio de sesión | 2 h | En revisión (PR #1) |
| Login con JWT y roles jefa y empleada (Guards de NestJS) | 3 h | En revisión (PR #1) |
| Menú distinto por rol y alta de usuarias por la jefa | 2 h | En revisión (PR #1) |
| Probar los permisos con un usuario de cada rol | 1 h | En revisión (PR #1) |

### Criterios de aceptación

- **CA-02.1** (RF-01) La jefa crea la cuenta de una empleada con nombre, usuario, contraseña y rol
  (jefa o empleada).
- **CA-02.2** (RF-02) La jefa modifica los datos de una usuaria y cambia su contraseña; al hacerlo, se cierran
  las sesiones abiertas de esa usuaria.
- **CA-02.3** (RF-03) La jefa da de baja lógicamente a una usuaria: no puede entrar más y sus ventas se conservan.
- **CA-02.4** (RF-04) Solo una usuaria activa entra con su usuario y contraseña.
- **CA-02.5** (RF-05) Una usuaria cierra su sesión.
- **CA-02.6** (RF-06, tabla 4.9) "Gestionar usuarias" es solo de la jefa: una empleada no puede hacerlo.
- **CA-02.7** (RNF-07) Las contraseñas se guardan cifradas y el permiso por rol se valida en el servidor, no solo
  en la pantalla.
- **CA-02.8** (objetivo del sprint) La jefa y una empleada ven menús distintos según su rol.

---

## 1. Fuera del Sprint 1

Todo lo que no es HU-01 ni HU-02. En particular, prendas, stock y ventas (sprints 2 y 3): no se programan
ahora aunque el esquema ya tenga sus tablas.

---

## 2. Pendientes (no programar hasta que jazmin confirme)

Estas reglas **no están en el plan**. La rama `HU-02-login-roles` ya tiene una propuesta para cada una,
marcada como "propuesta" en el contrato (§8.3). Hay que aceptarlas o cambiarlas antes de mergear.

1. **Duración de la sesión.** Propuesta: access token de 15 minutos y sesión de 12 horas como máximo
   (después hay que volver a ingresar). ¿Está bien para un turno del local?
2. **Reglas de contraseña.** Propuesta: entre 8 y 72 caracteres, sin otras reglas.
3. **Formato del usuario.** Propuesta: minúsculas, números, punto o guion bajo, de 3 a 30 (por ejemplo `zoe`).
4. **Siempre una jefa activa.** Propuesta: no se puede dar de baja ni pasar a empleada a la última jefa
   activa, y nadie puede darse de baja a sí misma ni cambiar su propio rol.
5. **Reactivar usuarias.** El plan habla de baja lógica pero no de reactivar. La rama permite reactivar.
   ¿Se deja?
6. **Cambiar el rol cierra la sesión.** RF-02 lo pide para la contraseña; la rama lo hace también al cambiar el rol.
7. **Códigos de error.** En Vitto Club cada error tenía un `code` (por ejemplo `INVALID_CREDENTIALS`) y el
   front decidía por `code`. Hoy la API devuelve el formato de Nest sin `code`. ¿Lo agregamos?
8. **Usuario de la jefa inicial.** El seed crea a la jefa con los datos de `SEED_OWNER_*`. Falta saber qué
   nombre y usuario usar en producción.
9. **Pantallas.** No hay prototipo de login, menú ni usuarias en el repo. ¿Se toma la demo que vio la clienta
   como prototipo (y se sube a `docs/prototipo/`)?
