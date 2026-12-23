# Sprint 7 · Entrega local anticipada
Plan aprobado el 23/12/2026 para ambas capas. Rama feature/HU-23-27-28-caja. [Contrato](API_CONTRACT_SPRINT_7.md). Diseño técnico delegado por Jazmin.

- HU-19 (RF-28 y 29) · buscar por nombre o teléfono y registrar nombre y teléfono desde Cuentas y señas. La edición general y ficha completa quedan para la siguiente parte.
- HU-22 (RF-33 a 35) · apartar una o varias prendas por variante, abonar en partes, generar venta al saldar sin duplicar stock ni efectivo. Cancelar libera y genera saldo. Solo entregar cuando se pagó todo.
- HU-20/21 y RF-15 · consultar historial importado en su fecha y recibir abonos de saldos pendientes. Mantener una descripción de origen si no hay código. Nueva venta a cuenta y uso de saldo a favor quedan fuera de esta revisión.
- Backend en backend/src/reservations, frontend en frontend/src/features/reservations. Integrar caja, historial de stock y consulta de saldos. Probar con datos ficticios en base separada. Sin publicar ni activar en producción.
