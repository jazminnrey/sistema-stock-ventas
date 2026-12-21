# Requerimientos del sistema

Copia de trabajo del **Plan de proyecto v0.6** (Google Drive, carpeta del proyecto). El plan en el Drive
es el original: si cambia, se actualiza este archivo en el mismo commit que el código que lo usa.

## Requerimientos funcionales

| ID | Requisito | Descripción |
|---|---|---|
| RF-01 | Registrar usuaria | El sistema debe permitir a la jefa crear la cuenta de una empleada (hoy, Zoe y Angy) con nombre, usuario, contraseña y rol (jefa o empleada). |
| RF-02 | Editar usuaria | El sistema debe permitir a la jefa modificar los datos de una usuaria y cambiar su contraseña; al hacerlo se cierran sus sesiones abiertas. |
| RF-03 | Dar de baja usuaria | El sistema debe permitir a la jefa dar de baja lógicamente a una usuaria, deshabilitando su acceso y conservando las ventas que registró. |
| RF-04 | Iniciar sesión | El sistema debe permitir a una usuaria activa ingresar con su usuario y contraseña. |
| RF-05 | Cerrar sesión | El sistema debe permitir a una usuaria cerrar su sesión. |
| RF-06 | Restringir acceso por rol | El sistema debe restringir las operaciones según el rol de la usuaria, de acuerdo con la tabla de permisos (4.9). |
| RF-07 | Registrar prenda | El sistema debe permitir a la jefa dar de alta una prenda con código (puede ser el código de barras que ya tienen las prendas), nombre, categoría, proveedor (opcional: las prendas de antes de la app pueden no tenerlo), costo, precio efectivo, precio tarjeta y precio promo (opcional). El código se arma con la categoría y el modelo (por ejemplo, en CB01-01, CB01 es remeras y 01 es el modelo). Las ofertas que se venden solo de contado se marcan como "solo contado" y no tienen precio tarjeta. El precio promo lo fija la jefa; las empleadas no aplican descuentos en el momento. |
| RF-08 | Editar prenda | El sistema debe permitir a la jefa modificar los datos y precios de una prenda. |
| RF-09 | Dar de baja prenda | El sistema debe permitir a la jefa dar de baja lógicamente una prenda, conservando su historial de ventas. |
| RF-10 | Gestionar talles y colores | El sistema debe permitir a la jefa definir las variantes de cada prenda (talle y color) con su cantidad en stock. Los talles pueden ser letras (S, M, L), números hasta el 60 (incluye talles grandes) o talle único. |
| RF-11 | Consultar stock | El sistema debe permitir a todas las usuarias consultar el stock por prenda, talle y color, con filtros por categoría, talle, color y proveedor (para saber a quién volver a comprarle), y búsqueda por nombre o código. |
| RF-12 | Avisar poco stock | El sistema debe señalar las variantes agotadas o con stock por debajo de un mínimo, en la pantalla de stock (al vender no hay aviso). |
| RF-13 | Ajustar stock | El sistema debe permitir a la jefa registrar ingresos de mercadería y ajustes de stock indicando el motivo. |
| RF-14 | Registrar movimientos de stock | El sistema debe registrar cada cambio de stock (venta, anulación, ajuste, ingreso, seña) con usuaria, fecha, cantidad y motivo, y permitir consultar ese historial. Lo pueden ver la jefa y las empleadas. |
| RF-15 | Importar datos iniciales | El sistema debe incorporar las prendas y el stock contado por talle desde el Drive (etapa 1; la planilla "CB - BASE DATOS GENERAL" tiene el stock total al día pero no por talle; se importa tal como está, con el proveedor cuando lo tiene y el stock actual en una variante "sin talle", y los talles se cargan con la mercadería nueva), y las deudas y señas vigentes (etapa 2). |
| RF-16 | Consultar planilla histórica | El sistema debe permitir a la jefa consultar en modo lectura la planilla anterior "ROPA STOCK" (2022 a 2026). |
| RF-17 | Configurar recargo de tarjeta | El sistema debe permitir a la jefa definir el porcentaje de recargo de tarjeta sobre el precio efectivo (35% por defecto) y aplicar otro porcentaje a una carga de prendas (por ejemplo, 28%). |
| RF-18 | Calcular precio por medio de pago | El sistema debe usar el precio efectivo para efectivo, débito, transferencia y QR, y el precio tarjeta para crédito y ventas a cuenta. El crédito se ofrece en 1, 3 o 6 cuotas, todas al precio tarjeta. Si una venta lleva algún pago con crédito, toda la venta va a precio tarjeta, y una prenda en promo pagada con crédito va al precio tarjeta normal. Las prendas "solo contado" (ofertas de liquidación, por ejemplo CB104-01 a $3.500 cada una, 2 por $7.000) no se pueden pagar con crédito ni vender a cuenta. |
| RF-19 | Restringir costos | El sistema debe mostrar el costo y el porcentaje de recargo solo a la jefa. |
| RF-20 | Conservar precios históricos | El sistema debe guardar el precio cobrado en cada venta, de modo que un cambio de precio no altere las ventas ya registradas. |
| RF-21 | Registrar venta | El sistema debe permitir registrar una venta eligiendo prendas, talles y cantidades; la fecha, la hora y la usuaria las registra el sistema. Al guardarla, descuenta el stock. |
| RF-22 | Impedir venta sin stock | El sistema no debe permitir vender una variante sin stock suficiente. |
| RF-23 | Registrar medio de pago | El sistema debe permitir registrar el pago con efectivo, débito, crédito, transferencia, o QR. Los vales y gift cards no se registran en el sistema. |
| RF-24 | Registrar pago mixto | El sistema debe permitir dividir el pago de una venta en dos o más medios, con el monto de cada uno; la suma debe igualar el total. |
| RF-25 | Anular venta | El sistema debe permitir a la jefa anular una venta indicando el motivo; las prendas vuelven al stock. Se usa también para cambios. |
| RF-26 | Registrar venta de Córdoba | El sistema debe permitir a cualquier usuaria registrar las ventas de Córdoba cuando la jefa avisa que están pagadas. Se marcan como venta de Córdoba y descuentan del mismo stock, que es uno solo. |
| RF-27 | Consultar ventas | El sistema debe permitir consultar el historial de ventas con filtros por fecha, usuaria y medio de pago. |
| RF-28 | Registrar clienta | El sistema debe permitir registrar una clienta con nombre y teléfono. |
| RF-29 | Consultar y editar clienta | El sistema debe permitir buscar una clienta, ver sus compras y deuda, y modificar sus datos. |
| RF-30 | Registrar venta a cuenta | El sistema debe permitir registrar una venta a cuenta (fiado) a precio tarjeta, que descuenta el stock y queda como deuda de la clienta. |
| RF-31 | Registrar pago de deuda | El sistema debe permitir registrar pagos parciales o totales de la deuda con cualquier medio de pago. |
| RF-32 | Consultar saldo | El sistema debe mostrar el saldo adeudado de cada clienta y el listado de clientas con deuda. |
| RF-33 | Registrar seña | El sistema debe permitir registrar una seña de una clienta sobre una o más prendas, con el monto entregado; las prendas quedan apartadas y no se pueden vender a otra persona. |
| RF-34 | Completar seña | El sistema debe permitir completar el pago de una seña, convirtiéndola en venta. |
| RF-35 | Cancelar seña | El sistema debe permitir cancelar una seña, liberando las prendas apartadas. |
| RF-36 | Abrir caja | El sistema debe permitir abrir la caja del turno registrando el efectivo inicial y la usuaria. |
| RF-37 | Registrar retiros y gastos | El sistema debe permitir registrar retiros y gastos de efectivo con monto y motivo. |
| RF-38 | Cerrar caja | El sistema debe permitir cerrar la caja ingresando el efectivo contado y mostrar la diferencia con lo esperado según las ventas en efectivo. |
| RF-39 | Consultar resumen del día | El sistema debe mostrar el total vendido en el día y lo cobrado por cada medio de pago. |
| RF-40 | Consultar ventas por mes | El sistema debe mostrar a la jefa las ventas por mes con totales por medio de pago. |
| RF-41 | Exportar datos | El sistema debe permitir a la jefa exportar prendas, stock y ventas a una planilla. |

## Permisos por rol (plan, sección 4.9)

| Acción | Jefa | Empleadas |
|---|---|---|
| Ver el stock | Sí | Sí |
| Editar prendas, stock, precios y recargo | Sí | No |
| Ver costos y recargo | Sí | No |
| Cargar ventas, ventas a cuenta, señas y pagos | Sí | Sí |
| Cargar ventas de Córdoba | Sí | Sí |
| Abrir y cerrar la caja del turno | Sí | Sí |
| Anular ventas | Sí | No |
| Ver historial de movimientos de stock | Sí | Sí |
| Ver resumen del día | Sí | Sí |
| Ver ventas por mes | Sí | No |
| Gestionar usuarias y exportar datos | Sí | No |

## Fuera de alcance (plan, sección 4.10)

Estas funciones no entran en el alcance y no se hacen salvo que se acuerden aparte: facturación electrónica (ARCA), tienda online, conexión con posnet, Mercado Pago o bancos, impresión de etiquetas o tickets (las prendas ya tienen código de barras: si se carga como código de la prenda, un lector se puede sumar después y funciona sobre la búsqueda por código), varias sucursales o depósitos, vales y gift cards, compras a proveedores (pedidos, pagos o cuentas con proveedores; del proveedor solo se guarda el nombre en cada prenda), reportes contables o de ganancia por prenda, y app para Play Store o App Store.

## Requerimientos no funcionales

| ID | Requisito | Descripción |
|---|---|---|
| RNF-01 | Operación en mostrador | Registrar una venta debe poder hacerse en un máximo de 3 pasos desde la pantalla principal. |
| RNF-02 | Tiempo de respuesta | Las operaciones habituales (consultar stock, registrar una venta) deben responder en un máximo de 3 segundos. |
| RNF-03 | Diseño responsivo | La interfaz debe adaptarse a celular, tablet y computadora, ya que se usará sobre todo desde el celular en el local. |
| RNF-04 | Navegadores | El sistema debe funcionar en Google Chrome y Safari en sus versiones actuales. |
| RNF-05 | Independencia del cliente | El sistema debe usarse desde el navegador, sin instalar nada en el dispositivo. |
| RNF-06 | Disponibilidad | El sistema debe estar disponible durante el horario de atención del local, de lunes a sábado (los domingos no se usa), sin demoras por servicios inactivos. |
| RNF-07 | Seguridad | Las contraseñas se guardan cifradas y los permisos por rol se validan en el servidor, no solo en la pantalla. |
| RNF-08 | Integridad del stock | El stock nunca puede quedar negativo; una venta se guarda completa (detalle, pagos y descuento de stock) o no se guarda. |
| RNF-09 | Trazabilidad | Los cambios de stock, precios y anulaciones quedan registrados con usuaria, fecha y motivo, y no se pueden borrar. |
| RNF-10 | Respaldo | Debe hacerse una copia de seguridad diaria de la base de datos, y la jefa debe poder exportar los datos a planilla. |
| RNF-11 | Identidad visual | La interfaz debe usar el logo y los colores del local. |
| RNF-12 | Costo de operación | El sistema debe alojarse en servicios con plan gratuito, con las cuentas a nombre del local. |
| RNF-13 | Datos personales | Los datos de las clientas (nombre, teléfono y deuda) se tratan según la Ley 25.326 de Protección de Datos Personales: solo los necesarios y con acceso por usuaria. |

## Glosario

| Término | Definición |
|---|---|
| Anulación | Cancelación de una venta registrada, que devuelve las prendas al stock. Se usa también para cambios. |
| Caja | Registro del efectivo de un turno: efectivo inicial, ventas en efectivo, retiros, gastos y efectivo contado al cierre. |
| Costo | Lo que le cuesta la prenda al local. Lo ve solo la jefa y lo usa para armar promociones. |
| Jefa | Dueña del local. Rol con acceso total: edita stock, precios y usuarias. |
| Empleada | Rol que consulta el stock y registra ventas, señas, ventas a cuenta y caja. |
| Movimiento de stock | Cada cambio en la cantidad de una variante: venta, anulación, ingreso, ajuste o seña, con usuaria, fecha y motivo. |
| Pago mixto | Venta pagada con dos o más medios de pago, por ejemplo mitad efectivo y mitad transferencia. |
| Precio efectivo | Precio base de la prenda. Se cobra en efectivo, débito, transferencia y QR. |
| Precio tarjeta | Precio efectivo más el recargo de tarjeta. Se cobra con crédito y en ventas a cuenta. |
| Precio promo | Precio especial que la jefa le asigna a una prenda. No hay descuentos en el momento. |
| Prenda | Artículo del local (por ejemplo, "remera modal negra"), con código, categoría, proveedor y precios. El código se arma con la categoría y el modelo (CB01-01). Una prenda "solo contado" no tiene precio tarjeta y se cobra solo de contado. |
| Recargo de tarjeta | Porcentaje que se suma al precio efectivo para obtener el precio tarjeta: 35% por defecto, ajustable (por ejemplo, 28%). |
| Seña | Pago parcial que aparta una o más prendas para una clienta hasta completar el pago o cancelarla. |
| Stock | Cantidad disponible de cada variante. |
| Vale / gift card | Crédito a favor de una clienta, por regalo o por devolución. La clienta decidió no registrarlos en el sistema. |
| Variante | Combinación de talle y color de una prenda, con su propio stock. El stock importado de la planilla actual queda como variante "sin talle". |
| Venta a cuenta (fiado) | Venta que la clienta se lleva sin pagar todo; queda como deuda a precio tarjeta. |
| Venta de Córdoba | Venta a una clienta de Córdoba. La registran las empleadas cuando la jefa avisa que está pagada y descuenta del mismo stock del local. |

## Pendientes de confirmar con la clienta

- Ofertas solo contado: si además de efectivo y QR se pueden pagar con débito o transferencia (RF-18).
- Categorías: el nombre de cada grupo de código (CB01 = remeras; faltan los demás) (RF-07, RF-15).
- Prendas con stock 0: si se importan las 208 que hoy no tienen stock (RF-15).
- Ventas por mes: si se muestran también los meses de la planilla o solo desde que se usa la app (RF-40).
- Logo y colores del local (RNF-11).
