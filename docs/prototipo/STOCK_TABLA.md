# Pantalla de stock en tabla (diseño aprobado)

Aprobado por jazmin el 14/12/2026. **Reemplaza la disposición de la pestaña "Stock" de `demo.html`**: en la
demo cada prenda era una tarjeta separada; en la app el stock se muestra como **una tabla**.

| Archivo | Qué es |
|---|---|
| `stock-tabla.html` | Maqueta estática: computadora (jefa) y celular (empleada). Se abre en el navegador. |
| `stock-tabla-pc.png` | Captura de la vista de computadora. |
| `stock-tabla-celular.png` | Captura de la vista de celular. |

Historias que la usan: **HU-05** (ver stock con filtros y búsqueda) y **HU-06** (marcas de poco stock y
agotado). Igual que con la demo, de la maqueta se toman la disposición, los estilos y los textos. Los datos,
reglas y permisos salen del contrato del sprint (`docs/sprint-2/API_CONTRACT_SPRINT_2.md`, §3.3.1).

## Qué se toma

### Encabezado de la pantalla

- Título **"Stock"** y, debajo, el resumen: "N prendas · N unidades disponibles".
- Una fila de filtros: buscador ("Buscá por nombre o código") y desplegables de categoría, talle, color y
  estado ("Todo el stock"). En el celular van los mismos filtros (CA-05.2), en filas que se acomodan al
  ancho.

### La tabla (computadora)

Una tarjeta blanca con bordes redondeados sobre el fondo crema. **Una fila por prenda**, sin líneas
verticales: solo una línea finita entre filas.

| Columna | Qué muestra |
|---|---|
| **Prenda** | Nombre en negrita y, debajo, más chico: `código · categoría` |
| **Stock por talle** | La tablita de talles (abajo) |
| **Precio** | Precio efectivo en negrita y, debajo, "Tarjeta $ …". Con promo: etiqueta "Promo", el precio promo en negrita y el efectivo tachado |
| (sin título) | Botón **"Editar"**, solo para la jefa |

- Los títulos de las columnas van **oscuros y en negrita** (`#4A3B2A`), no en gris clarito.
- Los textos secundarios (código, categoría, precio tarjeta) en `#6B5B47`.

### La tablita de talles

Cada prenda tiene su propia tablita, con **un cuadradito con borde por talle**:

- Fila de arriba (fondo crema, negrita): los talles de la prenda en su orden (`size.sortOrder`) y al final
  **Total**.
- Fila de abajo: la cantidad de cada talle y el total de la prenda (celda del total en negrita).
- **Si la prenda tiene colores**, la tablita suma una primera columna **Color** y una fila de cantidades por
  color (ver "Jean mom tiro alto" en la maqueta). Una prenda sin color (`color = ""`) no muestra esa columna.
- Solo aparecen los talles que tiene la prenda; no hay columnas fijas para todos los talles.

Estados de cada cantidad (HU-06, según `status` de la variante en el contrato, no según un número fijo):

| `status` | Cómo se ve |
|---|---|
| `OK` | Número normal |
| `LOW` | Número sobre un fondito dorado claro (`#F2DDA8`, texto `#5E4712`) |
| `OUT` | `0` en color terracota (`#A0522D`) |

Debajo de la tabla va la leyenda con los dos estados ("Quedan poco", "Agotado"). El texto exacto de la
leyenda de poco stock tiene que decir el mínimo que configuró la jefa, no "2" fijo: preguntá cómo
mostrarlo si no está en el contrato.

### Celular

La tabla pasa a **filas compactas** dentro de la misma tarjeta blanca: nombre y `código · categoría` a la
izquierda, precio efectivo y "Tarjeta $ …" a la derecha, y la tablita de talles debajo (con scroll horizontal
si no entra). El botón "Editar" de la jefa también va en el celular.

### Roles

- **Todas** ven la misma tabla (CA-05.1).
- **Solo la jefa** ve el botón "Editar", que lleva a la edición de la prenda (`/prendas/:id`, HU-03).
- **La empleada** nunca ve el costo ni el % de recargo (RF-19). La maqueta no muestra el costo ni a la jefa:
  esta pantalla es para consultar el stock; el costo está en la edición de la prenda.

### Estilo (identidad del PR #4)

Fuente Lora en toda la pantalla; nombre del local con la imagen del logo; fondo crema `#F6EDE0`, tarjetas y
tablas blancas, dorado `#C9A24A`, dorado oscuro `#9C7A2E` para el título, texto `#4A3B2A`; botones dorados
con texto marrón (`#4A3B2A`), como el "Editar".

## Qué NO se toma

- **Los datos**: prendas, códigos, cantidades y precios son inventados.
- **El menú del encabezado**: las pestañas de la maqueta son de ejemplo; el menú es el que ya tiene la app.
- **Su código**: es HTML a mano. Se arma con los componentes del proyecto (React, Tailwind, shadcn/ui).
- **El paginado**: la maqueta muestra 8 prendas; el paginado lo define el contrato (§3.3.1).
