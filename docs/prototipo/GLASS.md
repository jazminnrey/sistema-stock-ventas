# Estilo Glass & Motion (aprobado)

Aprobado por jazmin el 21/12/2026 (dirección 08 para el Inicio y dirección 10 para los apartados).
**Cambia solo el estilo**: los datos, textos, permisos, rutas y la API son los mismos que antes.

| Archivo | Qué es |
|---|---|
| `glass/index.html` | Prototipo navegable de todas las pantallas (compu y celular, jefa y empleada, estados). Se abre en el navegador. |
| `glass/inicio/` | El Inicio aprobado con la etiqueta que gira. |

## Reglas del estilo

- **Paleta**: marfil `#FCF8F2`, champagne `#F0E2D1`, arena `#D9BE9E`, ámbar `#A86D40`, chocolate `#39281F`.
  Sobre el ámbar va texto blanco. Tokens en `frontend/src/styles/globals.css`.
- **Letras**: textos en Hanken Grotesk; títulos en Lora. El nombre del local es la imagen del logo, en chocolate.
- **Fondo**: la foto del local como capa aparte (`Backdrop`). En el Inicio, nítida; en los apartados,
  desenfocada pareja (24 px), sin tintes ni capa gris. La foto actual es **conceptual**: reemplazarla por una del
  local real (`frontend/src/shared/assets/fondo-boutique*.webp`) cuando la haya.
- **Vidrio**: cada apartado va en un panel de vidrio (`glass`). Los datos y formularios, en vidrio más opaco
  (`surface`, 82 %), para que nunca se lean borrosos. En el celular el vidrio sube a 80-90 %.
- **Controles**: opción elegida (medio de pago, cuotas, local o Córdoba) en ámbar con texto blanco; botón
  principal ámbar; filtros de Stock en cápsulas, el que está en uso en champagne con borde ámbar.
- **Dock**: vidrio con lupa en la compu, el apartado abierto en ámbar mate. En el celular, barra fija con
  Vender al medio y "Más" para la jefa (Mercadería, Ventas por mes, Usuarios, Configuración).
- **Movimiento**: una sola entrada suave por pantalla y filas que se levantan apenas al pasar el mouse. Nada en
  bucle salvo la etiqueta del Inicio, que se pausa con el botón, fuera de la vista y con movimiento reducido.
- **Inicio**: etiqueta de ropa en CSS 3D (sin three.js), saludo y fecha sobre vidrio, "Nueva venta",
  indicadores (ventas de hoy, prendas en stock, prendas con poco stock o agotadas y, para la jefa, lo vendido
  en el mes) con las consultas que ya existían, y las ventas de hoy debajo.
