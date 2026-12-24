import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import type { ProductOwner } from '@/shared/api/catalog'
import { apiErrorMessage } from '@/shared/api/client'
import {
  deactivateProduct,
  priceHistoryKey,
  reactivateProduct,
  useProduct,
  useSetProduct,
} from './api'
import { DeactivateProductDialog } from './DeactivateProductDialog'
import { PriceHistoryDialog } from './PriceHistoryDialog'
import { ghostButton } from './styles'
import { ProductForm } from './ProductForm'
import { ProductVariants } from './ProductVariants'
import { WithdrawDialog } from './WithdrawDialog'

const pct = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 })

/** /prendas/nueva: alta (RF-07). Al guardar, va a la prenda con el aviso del prototipo. */
export function NewProductPage() {
  const navigate = useNavigate()
  const setProduct = useSetProduct()
  const [error, setError] = useState<string | null>(null)

  return (
    <section className="flex flex-col gap-4">
      {error && <Alert>{error}</Alert>}
      <ProductForm
        onSubmitStart={() => setError(null)}
        onError={setError}
        onCancel={() => navigate('/stock')}
        onSaved={(product) => {
          setProduct(product)
          navigate(`/prendas/${product.id}`, {
            state: {
              // "Solo contado" no tiene recargo (HU-29, decisión de jazmin).
              notice:
                product.cardSurchargePct === null
                  ? `${product.name} cargada como solo contado.`
                  : `${product.name} cargada con ${pct.format(product.cardSurchargePct)}% de recargo.`,
            },
          })
        }}
      />
    </section>
  )
}

/** /prendas/:id: editar (RF-08), talles (RF-10.1, RF-10.2), baja (RF-09) y reactivación (RF-09.1). */
export function ProductPage() {
  const id = Number(useParams().id)
  const product = useProduct(id)
  const location = useLocation()
  const [notice, setNotice] = useState<string | null>(
    (location.state as { notice?: string } | null)?.notice ?? null,
  )
  const [error, setError] = useState<string | null>(null)

  function clear() {
    setNotice(null)
    setError(null)
  }

  if (product.isPending) return <p className="text-muted">Cargando…</p>
  if (product.isError) {
    // PRODUCT_NOT_FOUND o VALIDATION_ERROR (un id que no es número): el mensaje del backend.
    return <Alert>{apiErrorMessage(product.error)}</Alert>
  }

  return (
    <ProductDetail
      key={product.data.id}
      product={product.data}
      notice={notice}
      error={error}
      onNotice={(message) => {
        setError(null)
        setNotice(message)
      }}
      onError={(message) => {
        setNotice(null)
        setError(message)
      }}
      onActionStart={clear}
    />
  )
}

interface DetailProps {
  product: ProductOwner
  notice: string | null
  error: string | null
  onNotice: (message: string) => void
  onError: (message: string) => void
  onActionStart: () => void
}

function ProductDetail({ product, notice, error, onNotice, onError, onActionStart }: DetailProps) {
  const setProduct = useSetProduct()
  const [confirming, setConfirming] = useState(false)
  const [showingHistory, setShowingHistory] = useState(false)
  const [withdrawing, setWithdrawing] = useState(false)
  const queryClient = useQueryClient()

  const onActionError = (e: unknown) => onError(apiErrorMessage(e))

  const deactivate = useMutation({
    mutationFn: () => deactivateProduct(product.id),
    onSuccess: () => {
      setConfirming(false)
      setProduct({ ...product, active: false })
      onNotice('Prenda dada de baja.')
    },
    onError: (e) => {
      setConfirming(false)
      onActionError(e)
    },
  })

  const reactivate = useMutation({
    mutationFn: () => reactivateProduct(product.id),
    onSuccess: (saved) => {
      setProduct(saved)
      onNotice('Prenda reactivada.')
    },
    onError: onActionError,
  })

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">{product.name}</h1>
          <p className="text-sm text-muted">
            {product.code} · {product.category.name}
          </p>
        </div>
        {product.active && product.variants.some((v) => v.active && v.stock > 0) && (
          <button
            type="button"
            className="min-h-11 rounded-full border border-brand-line bg-white/70 px-4.5 py-2 font-semibold text-brand-ink hover:bg-white/95"
            onClick={() => {
              onActionStart()
              setWithdrawing(true)
            }}
          >
            Me la llevo sin pagar
          </button>
        )}
      </div>
      {withdrawing && (
        <WithdrawDialog
          product={product}
          onDone={(message) => {
            setWithdrawing(false)
            onNotice(message)
          }}
          onClose={() => setWithdrawing(false)}
        />
      )}

      {notice && (
        <p
          role="status"
          className="rounded-xl border border-brand-line bg-brand-soft/90 p-3 text-brand-ink text-sm"
        >
          {notice}
        </p>
      )}
      {error && <Alert>{error}</Alert>}

      {!product.active && (
        <div className="flex flex-wrap items-center justify-between gap-2 surface rounded-xl p-3">
          <p className="font-medium text-brand-ink">Esta prenda está dada de baja</p>
          <button
            type="button"
            className="bg-gold min-h-11 rounded-full px-5 py-2.5 font-semibold text-white hover:brightness-105 disabled:opacity-50"
            disabled={reactivate.isPending}
            onClick={() => {
              onActionStart()
              reactivate.mutate()
            }}
          >
            Reactivar
          </button>
        </div>
      )}

      <ProductForm
        product={product}
        onSubmitStart={onActionStart}
        onError={onError}
        onSaved={(saved) => {
          setProduct(saved)
          // Si cambió algún precio hay una fila nueva en el historial (RF-20).
          void queryClient.invalidateQueries({ queryKey: priceHistoryKey(saved.id) })
          onNotice('Cambios guardados.')
        }}
      />

      <button
        type="button"
        className="self-start min-h-11 rounded-full border border-brand-line bg-white/70 px-4.5 py-2 font-semibold text-brand-ink hover:bg-white/95 disabled:opacity-60"
        onClick={() => setShowingHistory(true)}
      >
        Ver historial de precios
      </button>
      {showingHistory && (
        <PriceHistoryDialog
          productId={product.id}
          name={product.name}
          onClose={() => setShowingHistory(false)}
        />
      )}

      <ProductVariants product={product} onNotice={onNotice} onActionStart={onActionStart} />

      {product.active && (
        <button
          type="button"
          className={`${ghostButton} self-start text-red-700`}
          onClick={() => {
            onActionStart()
            setConfirming(true)
          }}
        >
          Dar de baja la prenda
        </button>
      )}
      {confirming && (
        <DeactivateProductDialog
          name={product.name}
          pending={deactivate.isPending}
          onConfirm={() => deactivate.mutate()}
          onClose={() => setConfirming(false)}
        />
      )}
    </section>
  )
}

function Alert({ children }: { children: string }) {
  return (
    <p
      role="alert"
      className="rounded-xl border border-[rgb(190_90_70/0.35)] bg-[rgb(253_236_232/0.92)] p-3 text-sm font-semibold text-[#8a2f1f]"
    >
      {children}
    </p>
  )
}
