# Prototipo

`demo.html` es la demo navegable que vio la clienta (diciembre 2026). Se abre directo en el navegador:
no necesita servidor. Guarda su estado en `localStorage` del navegador ("Reiniciar la demo", en Caja del
día, lo vuelve al inicio).

> **Stock en tabla.** La pestaña "Stock" de la demo muestra cada prenda como una tarjeta. Esa disposición
> quedó reemplazada por una tabla: ver [`STOCK_TABLA.md`](STOCK_TABLA.md) y la maqueta `stock-tabla.html`.
> Para la pantalla de stock, manda la maqueta nueva sobre la demo.

## Qué se toma de la demo (frontend)

- la disposición de cada pantalla y la navegación por pestañas;
- los textos, con voseo;
- los estados vacíos y los mensajes (toasts);
- qué ve y qué no ve cada rol (jefa y empleada);
- los colores y las fuentes, hasta que llegue el logo (HU-15).

## Qué NO se toma

- **Sus datos.** Los productos, precios, totales por mes y filas del archivo viejo salen de las planillas del
  local; los talles, cantidades y clientas (nombres y teléfonos) son inventados. Nada de eso va al seed ni a
  las pruebas.
- **Sus cálculos.** Precio tarjeta, recargo, totales, pago mixto, caja y señas los calcula la demo en el
  navegador porque no tiene backend. En la app los calcula el backend según el contrato del sprint.
- **Su código.** Es un solo HTML con JavaScript a mano, no React. Se reproduce con los componentes del
  proyecto; no se copia.
- **Lo que choca con el plan o el contrato.** Manda el contrato. Por ejemplo, en la demo el pago mixto
  "mitad y mitad" calcula un precio; esa regla todavía está pendiente con la clienta.

## Cómo buscar

Es un archivo de unas 560 líneas: buscá con grep el texto que aparece en pantalla.

| Pantalla | Qué buscar |
|---|---|
| Inicio y roles | `id="v-inicio"` |
| Stock por talle | **`STOCK_TABLA.md` y `stock-tabla.html`** (la demo, `id="v-stock"`, solo para los textos que la maqueta no tenga) |
| Historial de stock y archivo viejo | `id="v-historial"`, `function renderHist` |
| Nueva venta | `id="v-venta"`, `function renderCart` |
| Caja del día | `id="v-caja"`, `function renderCaja` |
| Ventas por mes (solo jefa) | `id="v-meses"`, `function renderMeses` |
| Cuentas de clientas (etapa 2) | `id="v-cuentas"` |
| Señas (etapa 2) | `id="v-senas"` |

La demo **no tiene** pantalla de ingreso ni de usuarias: se cambia de rol con los botones del encabezado.
Para HU-02, la pantalla de ingreso y la de usuarias siguen lo que diga el pedido.
