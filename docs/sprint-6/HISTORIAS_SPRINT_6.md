# Historias del Sprint 6

**Objetivo del sprint:** probar la app con ventas reales, capacitar a María, Zoe y Angy, y entregar la etapa 1.

> **Borrador v1 (23/12/2026).** Los criterios y lo de la §3 están **propuestos**: no están aprobados hasta que
> jazmin lo diga. Guía para el local: [Guía de prueba y capacitación](https://claude.ai/artifact/92fNQkKcwKKVgjxUAvex2D).

## HU-18 · Prueba con ventas reales y capacitación

**Jira:** CB-20. **RF:** ninguno. **Estimación:** 8 h. **Prioridad:** 1. No lleva código, salvo lo que aparezca en la prueba.

Como jefa, quiero probar la app con ventas reales y practicar ventas, anulaciones y cambios con mis empleadas antes
de dejar la planilla.

### 1. Criterios de aceptación (propuestos)

**Carga real**

- **CA-18.1** En producción están las prendas de la planilla del día, y las prendas y unidades coinciden con el informe
  de `db:import`. No quedan prendas ni ventas de prueba.
- **CA-18.2** María revisó la lista de prendas salteadas y los avisos antes de usar `--apply`.
- **CA-18.3** CB104-01 cobra $4.000 por una y $7.000 por dos, y solo acepta efectivo o QR.

**Capacitación** (con datos ficticios, fuera de producción)

- **CA-18.4** Zoe y Angy hacen sin ayuda, cada una con su usuario: una venta en efectivo, una con crédito en cuotas, un
  pago mixto, una oferta, una promo y una de Córdoba.
- **CA-18.5** Zoe y Angy registran sin ayuda un cambio de talle, uno con diferencia, uno sin venta identificada y una
  devolución con saldo a favor, y saben cuáles no tienen cambio.
- **CA-18.6** María carga una prenda, un ingreso y un feriado; anula una venta; revisa los cambios sin venta
  identificada y lee el resumen del día.

**Prueba real**

- **CA-18.7** Durante 3 días de trabajo seguidos, todas las ventas (menos a cuenta y señas) se cargan en la app y en la
  planilla. Al cierre coinciden el total y cada medio de pago, o la diferencia queda explicada.
- **CA-18.8** Cada uno de esos días, el stock de 10 prendas elegidas por María coincide con lo que hay en el local.
- **CA-18.9** Se usó en la computadora del local y en un celular.
- **CA-18.10** Los problemas encontrados están anotados, y los que impiden vender, cobrar bien o tener el stock bien
  están resueltos.
- **CA-18.11** María da el visto bueno para dejar la planilla en ventas y stock. Las ventas a cuenta y las señas siguen
  en la planilla hasta la etapa 2.

### 2. Orden de trabajo

1. **Capacitar** en la compu de jazmin, contra la base local con `SEED_DEMO_DATA=true`. **No practicar en
   producción:** las ventas y los cambios no se borran, y una venta con cambios tampoco se puede anular.
2. **Preparar producción:** controlar que no haya prendas ni ventas de prueba. Crear en Neon una rama de respaldo
   antes de importar.
3. **Bajar el CSV** de "BASE DE DATOS" con el local cerrado y sin ventas pendientes de anotar. Si el 105-05 sigue sin
   corregir, usar `--skip CB105-05`.
4. **Correr `db:import` sin `--apply`**, con los códigos de `--cash-only` que ya eligió jazmin, y revisar el informe
   con María. Después, con `--apply`, antes de abrir.
5. **Completar en la app:** 2 por $7.000 en CB104-01, los precios tarjeta que falten y los feriados con cierre (sin
   ellos, el plazo de los cambios y el vencimiento de los saldos quedan cortos). Cargar también la planilla vieja con `db:import-legacy` (HU-17).
6. **Prueba real** con la guía, comparando cada cierre.

### 3. Pendiente de decidir

| # | Tema | Propuesta |
|---|---|---|
| 1 | El saldo a favor se emite pero todavía no se puede usar en una venta (HU-26, parte 2; S5 §7) | Hacer la parte 2 antes de la prueba real: vence a los 10 días hábiles, así que la primera clienta puede volver enseguida |
| 2 | Cuántos días se carga en los dos lados | 3 días de trabajo seguidos |
| 3 | Ventas a cuenta y señas durante la etapa 1 | Siguen en la planilla, y María descuenta la prenda con un ajuste para que el stock no quede mal |
| 4 | 105-05 | Si María no lo corrigió el día de la carga, entra después |

### 4. Verificado el 23/12/2026

En una copia local con datos ficticios, desde la pantalla: venta en efectivo, crédito en 3 cuotas, pago mixto, oferta,
promo, Córdoba, talle agotado, anulación, los cuatro tipos de cambio, consulta del saldo y resumen del día. Con una
prenda "solo contado", la API rechaza débito, transferencia, crédito y efectivo con débito, y acepta efectivo con QR.
Falta probar en un celular real y en producción.
