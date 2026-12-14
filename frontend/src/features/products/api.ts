import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/shared/api/client'
import type {
  Category,
  CreateProductBody,
  PriceHistoryRow,
  ProductOwner,
  Size,
  UpdateProductBody,
  Variant,
  VariantBody,
} from './types'

/** Llamadas del catálogo (contrato S2 §3.1 a §3.4). */

export const productKey = (id: number) => ['products', id] as const

export function useSizes() {
  return useQuery({
    queryKey: ['sizes'],
    queryFn: async () => (await api.get<Size[]>('/sizes')).data,
    // Los talles son los del seed: no cambian desde la app.
    staleTime: Infinity,
  })
}

export function useCategories() {
  return useQuery({
    queryKey: ['categories'],
    queryFn: async () => (await api.get<Category[]>('/categories')).data,
  })
}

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
