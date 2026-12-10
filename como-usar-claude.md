# Cómo usar Claude en este repo

## Pedido corto

```text
/historia HU-02 backend
```

## Pedido a mano

```text
Me toca la HU-XX, capa {backend | frontend}.
Seguí CLAUDE.md y {backend | frontend}/CLAUDE.md.
Leé la HU-XX en docs/sprint-N/HISTORIAS_SPRINT_N.md y las secciones de docs/sprint-N/API_CONTRACT_SPRINT_N.md que usa.
No asumas nada: si algo no está en el contrato (o en el prototipo, si es frontend), preguntame.
Antes de codear, mandame el Plan previo y esperá mi OK.
```

--- QUÉ HACER CON LAS RESPUESTAS ---

Claude te devuelve el Plan previo. Antes de decirle "dale", fijate que:

- liste todos los criterios CA de la historia (por ejemplo CA-02.1 a CA-02.8);
- cite datos concretos del contrato, por ejemplo "§3.2.1: usuaria dada de baja responde 401 con el mismo
  mensaje", y no un simple "leí el contrato";
- no tenga dudas sin responder.

Si el plan está bien, contestás "OK, seguí". Si tiene dudas, las respondés una por una.

## Agregar algo puntual

Lo ponés AL FINAL, PERO SIN PISAR LAS REGLAS. Por ejemplo:

```text
Extra: esta tarea es solo el alta de usuarias (POST /users). La edición va en otra.
```

## Arrancar un sprint nuevo

1. Crear `docs/sprint-N/HISTORIAS_SPRINT_N.md` con la tabla de asignaciones, cada historia con sus CA y la
   sección de pendientes (mismo formato que `docs/sprint-1/`).
2. Crear `docs/sprint-N/API_CONTRACT_SPRINT_N.md` con los endpoints del sprint, antes de programar.
3. Cambiar el "Sprint en curso" del encabezado de `CLAUDE.md`.

## Cuando la clienta cambia algo

1. Se actualiza el Plan o el Seguimiento en el Drive (y su historial de cambios).
2. Se actualiza la copia en `docs/requerimientos.md` o `docs/backlog.md`, y el contrato o las historias del
   sprint si les afecta, en el mismo PR que el código.
