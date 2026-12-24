import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/shared/api/client'
import type { Category, ProductOwner, Supplier, Variant } from '@/shared/api/catalog'
import type { CreateProductBody, PriceHistoryRow, UpdateProductBody, VariantBody } from './types'

/** Llamadas de la gestión de prendas (contrato S2 §3.2 a §3.5). Talles y categorías: shared/api/catalog. */

export const productKey = (id: number) => ['products', id] as const

/** La jefa recibe siempre `ProductOwner` (las rutas de prendas son solo suyas). */
export function useProduct(id: number) {
  return useQuery({
    queryKey: productKey(id),
    queryFn: async () => (await api.get<ProductOwner>(`/products/${id}`)).data,
    retry: false,
  })
}

export const priceHistoryKey = (id: number) => [...productKey(id), 'price-history'] as const

/** GET /products/:id/price-history (§3.5): la más nueva primero. Solo la jefa. */
export function usePriceHistory(id: number) {
  return useQuery({
    queryKey: priceHistoryKey(id),
    queryFn: async () => (await api.get<PriceHistoryRow[]>(`/products/${id}/price-history`)).data,
  })
}

/** Guarda la prenda que volvió del servidor, para no pedirla de nuevo. */
export function useSetProduct() {
  const queryClient = useQueryClient()
  return (product: ProductOwner) => queryClient.setQueryData(productKey(product.id), product)
}

export async function createCategory(name: string) {
  return (await api.post<Category>('/categories', { name })).data
}

/** POST /suppliers (contrato S4 §3.10.1): solo la jefa. */
export async function createSupplier(name: string) {
  return (await api.post<Supplier>('/suppliers', { name })).data
}

export async function createProduct(body: CreateProductBody) {
  return (await api.post<ProductOwner>('/products', body)).data
}

export async function updateProduct(id: number, body: UpdateProductBody) {
  return (await api.patch<ProductOwner>(`/products/${id}`, body)).data
}

export async function deactivateProduct(id: number) {
  await api.delete(`/products/${id}`)
}

export async function reactivateProduct(id: number) {
  return (await api.post<ProductOwner>(`/products/${id}/reactivate`)).data
}

export async function addVariant(productId: number, body: VariantBody) {
  return (await api.post<Variant>(`/products/${productId}/variants`, body)).data
}

export async function deactivateVariant(productId: number, variantId: number) {
  await api.delete(`/products/${productId}/variants/${variantId}`)
}

/**
 * La jefa se lleva unidades sin pagarlas (contrato S4 §3.1, `OWNER_WITHDRAWAL`): baja el stock y queda en el
 * historial, sin venta ni caja. Después se vuelven a pedir el historial y el stock.
 */
export function useWithdraw() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (body: { variantId: number; quantity: number; reason: string }) => {
      await api.post('/stock-movements', {
        type: 'OWNER_WITHDRAWAL',
        reason: body.reason,
        items: [{ variantId: body.variantId, quantity: -body.quantity }],
      })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['stock-movements'] })
      void queryClient.invalidateQueries({ queryKey: ['products'] })
    },
  })
}
