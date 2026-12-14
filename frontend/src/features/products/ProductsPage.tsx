import { Link } from 'react-router'

/**
 * Prendas (solo jefa). Por ahora solo lleva al alta; el listado con búsqueda y filtros llega con HU-05
 * y desde ahí se abre cada prenda en /prendas/:id.
 */
export function ProductsPage() {
  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold text-brand-dark">Prendas</h1>
      <Link
        to="/prendas/nueva"
        className="self-start rounded-xl border border-brand bg-white px-4 py-3 font-semibold text-brand-ink shadow-sm hover:bg-brand-soft"
      >
        + Cargar prenda nueva
      </Link>
    </section>
  )
}
