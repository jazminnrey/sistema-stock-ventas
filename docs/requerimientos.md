# Requerimientos del sistema

Copia de trabajo del **Plan de proyecto v0.7** (Google Drive, carpeta del proyecto), más los RF-42 a RF-48 y los ajustes por cambios de prendas, caja y chanchito, que todavía no están en el Drive. El plan en el Drive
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
| RF-07 | Registrar prenda | El sistema debe permitir a la jefa dar de alta una prenda con código (puede ser el código de barras que ya tienen las prendas), nombre, categoría, proveedor (opcional: las prendas de antes de la app pueden no tenerlo), costo, precio efectivo, precio tarjeta y precio promo (opcional). El código se arma con la categoría y el modelo (por ejemplo, en CB01-01, CB01 es remeras y 01 es el modelo). Las ofertas que se venden solo de contado se marcan como "solo contado", se cobran en efectivo, QR, débito o transferencia y no tienen precio tarjeta. El precio promo lo fija la jefa, que también puede configurar cuánto se cobra en total por llevar 2, 3 o más unidades de la misma prenda (por ejemplo, 2 por $7.000 y una sola a $4.000); las empleadas no aplican descuentos en el momento. |
| RF-08 | Editar prenda | El sistema debe permitir a la jefa modificar los datos y precios de una prenda. |
| RF-09 | Dar de baja prenda | El sistema debe permitir a la jefa dar de baja lógicamente una prenda, conservando su historial de ventas. |
| RF-10 | Gestionar talles y colores | El sistema debe permitir a la jefa definir las variantes de cada prenda (talle y color) con su cantidad en stock. Los talles pueden ser letras (S, M, L), números hasta el 60 (incluye talles grandes) o talle único. |
| RF-11 | Consultar stock | El sistema debe permitir a todas las usuarias consultar el stock por prenda, talle y color, con filtros por categoría, talle, color y proveedor (para saber a quién volver a comprarle), y búsqueda por nombre o código. |
| RF-12 | Avisar poco stock | El sistema debe señalar las variantes agotadas o con stock por debajo de un mínimo, en la pantalla de stock (al vender no hay aviso). |
| RF-13 | Ajustar stock | El sistema debe permitir a la jefa registrar ingresos de mercadería y ajustes de stock indicando el motivo. |
| RF-14 | Registrar movimientos de stock | El sistema debe registrar cada cambio de stock (venta, anulación, ajuste, ingreso, seña, entrada y salida por cambio de prenda) con usuaria, fecha, cantidad y motivo, y permitir consultar ese historial. Lo pueden ver la jefa y las empleadas. |
| RF-15 | Importar datos iniciales | El sistema debe incorporar las prendas y el stock contado por talle desde el Drive (etapa 1; la planilla "CB - BASE DATOS GENERAL" tiene el stock total al día pero no por talle; se excluyen las prendas sin stock y se omiten y listan las que no tienen precio, con el proveedor cuando lo tiene y el stock actual en una variante "sin talle", y los talles se cargan con la mercadería nueva), y las deudas y señas vigentes (etapa 2). |
| RF-16 | Consultar planilla histórica | El sistema debe permitir a la jefa consultar en modo lectura la planilla anterior "ROPA STOCK" (2022 a 2026). |
| RF-17 | Configurar recargo de tarjeta | El sistema debe permitir a la jefa definir el porcentaje de recargo de tarjeta sobre el precio efectivo (35% por defecto) y aplicar otro porcentaje a una carga de prendas (por ejemplo, 28%). |
| RF-18 | Calcular precio por medio de pago | El sistema debe usar el precio efectivo para efectivo, débito, transferencia y QR, y el precio tarjeta para crédito y ventas a cuenta. El crédito se ofrece en 1, 3 o 6 cuotas, todas al precio tarjeta. Si una venta lleva algún pago con crédito, toda la venta va a precio tarjeta, y una prenda en promo pagada con crédito va al precio tarjeta normal. Las prendas "solo contado" (ofertas de liquidación, por ejemplo CB104-01: una a $4.000, 2 por $7.000) se pagan en efectivo, QR, débito o transferencia: ni con crédito, ni con seña, ni a cuenta, ni a prueba (cambio del 23/12; antes, solo efectivo o QR). |
| RF-19 | Restringir costos | El sistema debe mostrar el costo y el porcentaje de recargo solo a la jefa. |
| RF-20 | Conservar precios históricos | El sistema debe guardar el precio cobrado en cada venta, de modo que un cambio de precio no altere las ventas ya registradas. |
| RF-21 | Registrar venta | El sistema debe permitir registrar una venta eligiendo prendas, talles y cantidades; la fecha, la hora y la usuaria las registra el sistema. Al guardarla, descuenta el stock. |
| RF-22 | Impedir venta sin stock | El sistema no debe permitir vender una variante sin stock suficiente. |
| RF-23 | Registrar medio de pago | El sistema debe permitir registrar el pago con efectivo, débito, crédito, transferencia o QR. Los vales y gift cards no se registran en el sistema. |
| RF-24 | Registrar pago mixto | El sistema debe permitir dividir el pago de una venta en dos o más medios, con el monto de cada uno; la suma debe igualar el total. Si interviene crédito, toda la venta va a precio tarjeta. |
| RF-25 | Anular venta | Solo la jefa puede anular una venta completa con motivo, sin límite de tiempo. Se conserva la venta, fecha, hora y responsable. Cada línea vuelve al stock una sola vez, incluso ante reintentos simultáneos. Solo la jefa corrige tras un cambio. No reincorporar una unidad ya devuelta. Una carga errónea sin cobro real no genera saldo ni egreso físico. Ver D5 y D6. |
| RF-26 | Registrar venta de Córdoba | El sistema debe permitir a cualquier usuaria registrar las ventas de Córdoba cuando la jefa avisa que están pagadas. Se marcan como venta de Córdoba y descuentan del mismo stock, que es uno solo. |
| RF-27 | Consultar ventas | El sistema debe permitir consultar el historial de ventas con filtros por fecha, usuaria y medio de pago. |
| RF-28 | Registrar clienta | El sistema debe permitir registrar una clienta con nombre y teléfono. |
| RF-29 | Consultar y editar clienta | El sistema debe permitir buscar una clienta, ver sus compras y deuda, y modificar sus datos. |
| RF-30 | Registrar venta a cuenta | El sistema debe permitir registrar una venta a cuenta (fiado) a precio tarjeta, que descuenta el stock y queda como deuda de la clienta. |
| RF-31 | Registrar pago de deuda | El sistema debe permitir registrar pagos parciales o totales de la deuda con cualquier medio de pago. |
| RF-32 | Consultar saldo | El sistema debe mostrar el saldo adeudado de cada clienta y el listado de clientas con deuda. |
| RF-33 | Registrar seña | El sistema debe permitir registrar una seña de una clienta sobre una o más prendas, con el monto entregado; las prendas quedan apartadas y no se pueden vender a otra persona. |
| RF-34 | Completar seña | El sistema debe permitir completar el pago de una seña, convirtiéndola en venta. |
| RF-35 | Cancelar seña | El sistema debe permitir cancelar una seña, liberando las prendas apartadas y reconociendo el importe de la seña como saldo a favor. |
| RF-36 | Abrir caja | El sistema debe permitir abrir la caja del turno registrando el efectivo inicial y la usuaria. Turnos mañana y tarde, sin superposición. Contar el efectivo antes de abrir. |
| RF-37 | Registrar retiros y gastos | El sistema debe permitir registrar retiros y gastos indicando caja o chanchito como origen, importe, fecha, hora, usuaria y motivo. |
| RF-38 | Cerrar caja | El sistema debe permitir cerrar la caja ingresando el efectivo contado y mostrar la diferencia con el esperado del turno, considerando el saldo inicial, la parte en efectivo de los cobros y las entradas y salidas de caja. Se cuenta solo la caja. Ante diferencias se requiere alerta en la app, motivo y autorización de la jefa para cerrar. Las señas y pagos de cuentas en efectivo ingresan al turno. Córdoba se cobra por transferencia. |
| RF-39 | Consultar resumen del día | El sistema debe mostrar el total vendido en el día y lo cobrado por cada medio de pago. |
| RF-40 | Consultar ventas por mes | El sistema debe mostrar a la jefa las ventas por mes con totales por medio de pago, también las de los meses anteriores a la app que estén en la planilla (HU-31). |
| RF-41 | Exportar datos | El sistema debe permitir a la jefa exportar prendas, stock y ventas a una planilla. |

## Ampliaciones planificadas

Estos RF describen el alcance futuro. Las decisiones abiertas están en [Preguntas para la clienta](PREGUNTAS_CLIENTA.md). Los contratos S3 y S4 describen la versión vigente. Ver la [transición de HU-10 a HU-26](sprint-5/HISTORIAS_SPRINT_5.md).

| ID | Función | Alcance |
|---|---|---|
| RF-42 | Cambiar prendas (etapa 1) | Buscar por etiqueta (código y precio, sin fecha ni número de venta) y vincular con la venta y sus líneas cuando se identifiquen. Si la empleada recuerda una venta no localizada, registrar la excepción con importe reconocido y motivo para revisión de la jefa. Identificar las variantes, talles, colores y cantidades que entran y salen. Registrar fecha, hora, usuaria y motivo. Mantener el historial de la venta. |
| RF-43 | Controlar el cambio (etapa 1) | Registrar la diferencia económica y los movimientos de stock en una única transacción, sin duplicaciones, stock negativo ni exceso de cantidades devueltas. Reconocer el importe original efectivamente pagado. Si cualquier parte de la diferencia se paga con crédito, incluso en pago mixto, descontar ese importe del precio tarjeta de lo nuevo. El medio de pago incide en la diferencia (D3). Informar la diferencia cobrada el día del cambio y en su mes. Sin devolución de dinero. |
| RF-44 | Consultar saldos (etapa 2) | Distinguir el efectivo disponible en caja del acumulado en el chanchito. La reserva se acumula entre turnos y días. La jefa informará el saldo inicial antes de la entrega. Solo ella conoce el total. Las empleadas consultan el esperado de su turno. Bloquear retiros superiores al disponible y alertar a la jefa en la app. |
| RF-45 | Transferir efectivo (etapa 2) | Mover efectivo en ambos sentidos entre caja y chanchito, con origen, destino, importe, fecha, hora, usuaria y motivo. La operación es atómica y no se duplica. Conserva el total físico sin computar ventas ni gastos. |
| RF-46 | Historial de efectivo (etapa 2) | Solo la jefa puede consultar los movimientos completos con su origen, responsable, fecha, hora, importe y motivo. Relacionar los cobros con la operación correspondiente y reconstruir los saldos para conciliar el cierre. Ver E4–E13. |
| RF-47 | Condiciones de cambio | Plazo de 10 días hábiles de lunes a sábado. La compra cuenta como día 1 y se excluyen feriados con cierre. Se permiten cambios parciales y combinaciones de varias prendas por una o viceversa. Un único cambio por prenda. Se excluyen promociones, liquidaciones, Córdoba y prendas rotas, manchadas o falladas. |
| RF-48 | Saldo a favor por devolución | Si lo nuevo vale menos, queda la diferencia a favor. Si no se lleva otra prenda, queda saldo a favor por lo reconocido. No se devuelve dinero. Las empleadas pueden registrar devoluciones sin reemplazo. El saldo dura 10 días hábiles del local y admite uso parcial, incluso otro día, combinado con efectivo, transferencia o tarjeta. Registrar nombre, teléfono, importe original, disponible, emisión, vencimiento, historial de usos y responsable. Prever integración con clientas de etapa 2. Hoy se entrega un papel. Ver D4 antes de definir el registro digital y cómputo del plazo. Esto no habilita vales ni modifica RF-23. |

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
| Registrar cambios (HU-26, planificado) | Por confirmar | Sí, sin autorización previa |
| Consultar efectivo esperado del turno | Sí | Sí |
| Autorizar cierre con diferencia | Sí | No |
| Corregir cambios | Sí | No |
| Consultar total del chanchito e historial completo de caja y chanchito | Sí | No, conoce los importes que mueve |
| Transferir entre caja y chanchito | Sí, solo la jefa puede devolver a caja | Solo de caja a chanchito |
| Retiros y gastos según origen | Sí | Sí, sin autorización previa |
| Corregir movimientos de efectivo | Sí | No |
| Ver historial de movimientos de stock | Sí | Sí |
| Ver resumen del día | Sí | Sí |
| Ver ventas por mes | Sí | No |
| Gestionar usuarias y exportar datos | Sí | No |

## Fuera de alcance (plan, sección 4.10)

Estas funciones no entran en el alcance y no se hacen salvo que se acuerden aparte: facturación electrónica (ARCA), tienda online, conexión con posnet, Mercado Pago o bancos, impresión de etiquetas o tickets (las prendas ya tienen código de barras: si se carga como código de la prenda, un lector se puede sumar después y funciona sobre la búsqueda por código), varias sucursales o depósitos, vales y gift cards, compras a proveedores (pedidos, pagos o cuentas con proveedores; del proveedor solo se guarda el nombre, en una lista de la que se elige al cargar la prenda), reportes contables o de ganancia por prenda, y app para Play Store o App Store.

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
| Anulación | Cancelación de una venta registrada, que devuelve las prendas al stock. |
| Caja | Registro del efectivo de un turno: efectivo inicial, ventas en efectivo, retiros, gastos y efectivo contado al cierre. |
| Costo | Lo que le cuesta la prenda al local. Lo ve solo la jefa y lo usa para armar promociones. |
| Jefa | Dueña del local. Rol con acceso total: edita stock, precios y usuarias. |
| Empleada | Rol que consulta el stock y registra ventas, señas, ventas a cuenta y caja. |
| Movimiento de stock | Cada cambio en la cantidad de una variante: venta, anulación, ingreso, ajuste, cambio de prenda o seña, con usuaria, fecha y motivo. |
| Pago mixto | Venta pagada con dos o más medios de pago, por ejemplo mitad efectivo y mitad transferencia. |
| Precio efectivo | Precio base de la prenda. Se cobra en efectivo, débito, transferencia y QR. |
| Precio tarjeta | Precio efectivo más el recargo de tarjeta. Se cobra con crédito y en ventas a cuenta. |
| Precio promo | Precio especial que la jefa le asigna a una prenda. No hay descuentos en el momento. |
| Prenda | Artículo del local (por ejemplo, "remera modal negra"), con código, categoría, proveedor y precios. El código se arma con la categoría y el modelo (CB01-01). Una prenda "solo contado" no tiene precio tarjeta y se cobra en efectivo, QR, débito o transferencia, nunca con crédito, seña, a cuenta ni a prueba. |
| Recargo de tarjeta | Porcentaje que se suma al precio efectivo para obtener el precio tarjeta: 35% por defecto, ajustable (por ejemplo, 28%). |
| Seña | Pago parcial que aparta una o más prendas para una clienta hasta completar el pago o cancelarla. |
| Stock | Cantidad disponible de cada variante. |
| Cambio de prenda | Operación vinculada a una venta para recibir y entregar mercadería, con registro de la diferencia económica. |
| Chanchito | Reserva física de efectivo del local, separada de la caja operativa. |
| Vale / gift card | Crédito a favor de una clienta, por regalo o por devolución. La clienta decidió no registrarlos en el sistema. |
| Variante | Combinación de talle y color de una prenda, con su propio stock. El stock importado de la planilla actual queda como variante "sin talle". |
| Venta a cuenta (fiado) | Venta que la clienta se lleva sin pagar todo; queda como deuda a precio tarjeta. |
| Venta de Córdoba | Venta a una clienta de Córdoba. La registran las empleadas cuando la jefa avisa que está pagada y descuenta del mismo stock del local. |

## Pendientes de confirmar con la clienta

- Conjunto 105-05: la clienta va a corregir las unidades de pantalón y saco en la planilla y avisa cómo quedó (RF-15).
- Lo que falta de cambios, saldo a favor, caja y chanchito está en [Preguntas para la clienta](PREGUNTAS_CLIENTA.md).

Ya respondido: ofertas solo contado (sin crédito, seña, a cuenta ni a prueba, RF-18), cuotas y pago mixto (Sprint 3), categorías por grupo, prendas con stock 0 y ventas de meses anteriores (HU-31). Se conserva la identidad visual aprobada de HU-15.
