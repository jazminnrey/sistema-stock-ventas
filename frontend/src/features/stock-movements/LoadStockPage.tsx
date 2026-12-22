import { MovementForm } from './MovementForm'
import { card } from './styles'

/**
 * /mercaderia, "Cargar mercadería" (HU-30, RF-13; contrato S4 §3.1): ingresos y ajustes, solo la jefa. La
 * ruta manda al inicio a la empleada y el backend igual le responde 403.
 */
export function LoadStockPage() {
  return (
    <section className="flex flex-col gap-5">
      <h1 className="page-title">Cargar mercadería</h1>
      <div className={card}>
        <MovementForm />
      </div>
    </section>
  )
}
