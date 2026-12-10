# Cómo usar Claude en este repo

## Pedido corto

```text
/historia HU-03 backend
```

## Pedido a mano

```text
Me toca la HU-XX, capa {backend | frontend | ambas}.
Seguí CLAUDE.md y {backend | frontend}/CLAUDE.md.
Leé la HU-XX en docs/historias.md y sus RF en docs/requerimientos.md.
No asumas nada: si algo no está en docs/ o en este pedido, preguntame.
Antes de codear, mandame el Plan previo y esperá mi OK.
```

## Qué hacer con la respuesta

Claude devuelve el Plan previo. Antes de decirle "dale", fijate que:

- cite datos concretos de los RF (por ejemplo "RF-22: no se puede vender sin stock"), no un "leí el plan";
- diga qué pruebas va a escribir, con la jefa y con una empleada;
- no tenga dudas sin responder.

Si está bien, contestá "OK, seguí". Si tiene dudas, respondelas una por una.

## Agregar algo puntual

Al final del pedido, sin pisar las reglas. Por ejemplo:

```text
Extra: en esta tarea solo el alta de prendas. La edición va en otra.
```

## Cuando la clienta cambia algo

1. Se actualiza el Plan o el Seguimiento en el Drive (y su historial de cambios).
2. Se actualiza la copia en `docs/requerimientos.md` o `docs/historias.md`, en el mismo PR que el código.
