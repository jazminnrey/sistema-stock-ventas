# Historias del Sprint 1

**Objetivo del sprint:** que la jefa y una empleada puedan entrar a la app publicada con su usuario y vean
pantallas distintas según su rol.

**Fuentes:** Seguimiento de proyecto (Sprint 1) y Plan v0.4 (RF-01 a RF-06, tabla 4.9, RNF-03, RNF-06,
RNF-07, RNF-12). Copias en [`../backlog.md`](../backlog.md) y [`../requerimientos.md`](../requerimientos.md).
Contrato de API: [`API_CONTRACT_SPRINT_1.md`](API_CONTRACT_SPRINT_1.md).

> Los criterios de aceptación (CA) salen del texto de los RF y de las tareas del Seguimiento. Lo que el plan
> no definía se decidió el 10/12/2026 (sección 2) y está en el contrato, §8.3.

---

## 0. Asignaciones

| Historia | Capa | Responsable | Rama | Carpeta | Estado |
|---|---|---|---|---|---|
| HU-01 | backend | jazmin | `main` (hecho) | `backend/prisma/`, `backend/src/health/` | Hecho y publicado en Render (12/12/2026). Falta ordenar datos (CA-01.6) |
| HU-01 | frontend | jazmin | `main` (hecho) | `frontend/src/features/home/` | Hecho y publicado en Vercel (12/12/2026) |
| HU-01 | infraestructura | jazmin | `main` | `render.yaml`, `frontend/vercel.json`, `docs/PUBLICAR.md` | Hecho (12/12/2026): Neon, Render y Vercel |
| HU-02 | backend | jazmin | PR #1, #2 y #3 (mergeados) | `backend/src/auth/`, `backend/src/users/`, `backend/src/common/` | Hecho |
| HU-02 | frontend | jazmin | PR #1 y #3 (mergeados) | `frontend/src/features/auth/`, `frontend/src/features/users/` | Hecho |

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
| Crear las cuentas de Vercel, Render y Neon a nombre del local | 1 h | Hecho (12/12/2026) |
| Diseñar las tablas: prendas, variantes, ventas, detalle, pagos, movimientos de stock y usuarias | 3 h | Hecho (`docs/modelo-de-datos.md`) |
| Publicar la app vacía y verificar que abre en compu y celular | 1 h | Hecho (12/12/2026) |
| Ordenar los datos del Drive para la carga (categorías, precios, códigos) | 2 h | En pausa (`feature/HU-25-importar-planilla`) |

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
| Pantalla de inicio de sesión | 2 h | Hecho |
| Login con JWT y roles jefa y empleada (Guards de NestJS) | 3 h | Hecho |
| Menú distinto por rol y alta de usuarias por la jefa | 2 h | Hecho |
| Probar los permisos con un usuario de cada rol | 1 h | Hecho |
| Agregar `code` a cada error (backend) y usarlo en el front (contrato §5) | — | Hecho (PR #2 y #3) |
| Cambiar el `prompt` del navegador para la nueva contraseña por un formulario con campo oculto | — | Hecho (PR #3) |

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
- **CA-02.9** (contrato §5) Cada error responde con su `code` de la tabla §5.1, y el front decide por `code`.
- **CA-02.10** (contrato §8.3) Se cumplen las decisiones 1 a 6: sesión de 12 h, contraseña de 8 a 72,
  formato del usuario, siempre una jefa activa, reactivación y cierre de sesiones al cambiar el rol.

---

## 1. Fuera del Sprint 1

Todo lo que no es HU-01 ni HU-02. En particular, prendas, stock y ventas (sprints 2 y 3): no se programan
ahora aunque el esquema ya tenga sus tablas.

---

## 2. Decisiones tomadas (10/12/2026)

Las aprobó jazmin. El detalle está en el contrato, §8.3.

1. Sesión: access token de 15 minutos; sesión de 12 horas como máximo.
2. Contraseña de 8 a 72 caracteres.
3. Usuario en minúsculas, números, punto o guion bajo, de 3 a 30 (por ejemplo `zoe`).
4. Siempre queda al menos una jefa activa; nadie se da de baja ni cambia su propio rol.
5. Una usuaria dada de baja se puede reactivar.
6. Cambiar el rol cierra las sesiones de esa usuaria.
7. Cada error lleva un `code` (contrato §5).
8. La jefa es **María**, usuario **`maria`**. Su contraseña la elige ella y no va al repo.
9. La demo de la clienta es el prototipo del frontend: `docs/prototipo/demo.html`.

## 3. Pendientes

Ninguno de HU-01 ni HU-02.

## 4. Cierre del sprint (11/12/2026)

- **HU-02:** terminada. En `main`: lint, 20 pruebas unitarias, 22 e2e y build del back y del front pasan.
- **HU-01:** código terminado. La publicación pasó al Sprint 2 y se hizo el 12/12/2026 (CA-01.4 y CA-01.5):
  base en Neon, API en Render (`stock-ventas-api-pl6u.onrender.com`) y front en Vercel
  (`sistema-stock-ventas.vercel.app`). María (`maria`) quedó creada en producción y se probó el ingreso con
  Zoe y Angy. Arreglos del día: `npm ci --include=dev` en el build de Render y el host en `vercel.json`.
- **CA-01.6** (datos del Drive ordenados): la importación quedó en pausa en `feature/HU-25-importar-planilla`
  hasta que la clienta responda lo del talle.
