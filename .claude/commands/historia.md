---
description: Hace una historia completa del sprint siguiendo CLAUDE.md (uso /historia 03 backend)
argument-hint: 03|HU-03 backend|frontend
---

Pedido: $ARGUMENTS

Con ese pedido, hacé esto en orden y no te saltees ningún paso.

1. **Revisá el pedido.** Separá la historia y la capa (backend o frontend). La historia puede venir como
   `HU-03` o solo `03` (es lo mismo). Si falta alguna de las dos, preguntala y frená. Se hace **la historia
   completa en esa capa**: todas sus operaciones de la sección "Requisitos por operación" de
   `HISTORIAS_SPRINT_N.md`, en el orden de esa tabla. Si además trae una operación (`RF-XX` o `RF-XX.n`),
   hacé solo esa.
2. **Leé las instrucciones.** Leé `CLAUDE.md` de la raíz y el `CLAUDE.md` de la capa (`backend/CLAUDE.md` o
   `frontend/CLAUDE.md`). Seguilos al pie de la letra.
3. **Buscá el sprint en curso** (lo dice el encabezado de `CLAUDE.md`) y abrí
   `docs/sprint-N/HISTORIAS_SPRINT_N.md`. Buscá la historia en la tabla de asignaciones (sección 0) y en su
   sección propia. Hay que frenar y preguntar en cualquiera de estos casos:
   - la historia no está en ese sprint;
   - un criterio depende de un punto de la sección "Pendientes";
   - falta un dato que necesitás (rama, carpeta del feature).
4. **Revisá las dependencias.** Mirá "Depende de" en la historia. Si alguna no está hecha en el código,
   preguntá cómo seguir.
5. **Leé las fuentes de la historia:**
   - las secciones de `docs/sprint-N/API_CONTRACT_SPRINT_N.md` que usa la historia, la matriz de permisos
     (§4.1) y las decisiones (§8). Lo marcado *propuesta* no está aprobado;
   - si la historia toca algo que ya existe, el contrato del sprint donde se hizo;
   - sus RF en `docs/requerimientos.md` y la tabla de permisos 4.9;
   - si es backend, `docs/modelo-de-datos.md` y `backend/prisma/schema.prisma`;
   - si es frontend, cómo se ve (prototipo o pedido). Si no está, frená y preguntá;
   - el código existente que vas a tocar o reutilizar.
6. **Mandá el PLAN PREVIO** con el formato de la sección 3 de `CLAUDE.md`. Tiene que incluir cada criterio
   CA-XX.n de la historia (o de la operación, si se pidió una) y cómo lo vas a verificar.
7. **No escribas código** hasta que te respondan las dudas y te digan que sigas.
8. **Programá** con el paso a paso de la capa.
9. **Verificá** con los comandos de la capa.
10. **Terminá con el RESUMEN** de la sección 6 de `CLAUDE.md`.

En todo momento: no asumas nada. Lo que no esté en el contrato (o en el prototipo, si es frontend) se
pregunta.
