import { secondaryButton } from './styles'

/** Pie de una lista paginada: "Mostrando 30 de 120" y "Ver más". */
export function ShowMore({
  shown,
  total,
  query,
}: {
  shown: number
  total: number
  query: { hasNextPage: boolean; isFetchingNextPage: boolean; fetchNextPage: () => unknown }
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
      <p>
        Mostrando {shown} de {total}
      </p>
      {query.hasNextPage && (
        <button
          type="button"
          onClick={() => void query.fetchNextPage()}
          disabled={query.isFetchingNextPage}
          className={secondaryButton}
        >
          {query.isFetchingNextPage ? 'Cargando…' : 'Ver más'}
        </button>
      )}
    </div>
  )
}
