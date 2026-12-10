---
description: Arranca una historia del backlog siguiendo CLAUDE.md (uso /historia HU-07 backend)
argument-hint: HU-XX backend|frontend|ambas
---

Pedido: $ARGUMENTS

Con ese pedido, hacé esto en orden y no te saltees ningún paso.

1. **Revisá el pedido.** Separá la historia (HU-XX) y la capa (backend, frontend o ambas). Si falta alguna,
   preguntá y frená.
2. **Leé las instrucciones:** `CLAUDE.md` de la raíz y el de la capa (`backend/CLAUDE.md`,
   `frontend/CLAUDE.md`). Seguilos al pie de la letra.
3. **Buscá la historia** en `docs/historias.md`: su texto, sus RF y su sprint. Si no está, frená.
4. **Leé sus RF** en `docs/requerimientos.md`, la tabla de permisos (4.9) y el glosario si aparece un
   término del negocio. Si un RF dice "a confirmar" o está en "Pendientes de confirmar", preguntá antes de
   seguir.
5. **Revisá las dependencias:** si la historia necesita algo de otra que todavía no está en el código,
   preguntá cómo seguir.
6. **Leé el código que vas a tocar** y el modelo (`backend/prisma/schema.prisma`, `docs/modelo-de-datos.md`).
7. **Mandá el PLAN PREVIO** con el formato de la sección 3 de `CLAUDE.md`, citando datos concretos de los RF.
8. **No escribas código** hasta que te respondan las dudas y te digan que sigas.
9. **Programá** con el paso a paso de la capa.
10. **Verificá** con los comandos de la capa.
11. **Terminá con el RESUMEN** de la sección 6 de `CLAUDE.md`.

En todo momento: no asumas nada. Lo que no esté en `docs/` o en el pedido se pregunta.
