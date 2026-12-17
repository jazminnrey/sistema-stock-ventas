import { createBrowserRouter, Navigate } from 'react-router'
import { LoginPage } from '@/features/auth/LoginPage'
import { RequireSession } from '@/features/auth/RequireSession'
import { HomePage } from '@/features/home/HomePage'
import { NewProductPage, ProductPage } from '@/features/products/ProductFormPage'
import { NewSalePage } from '@/features/sales/NewSalePage'
import { SalePage } from '@/features/sales/SalePage'
import { SalesPage } from '@/features/sales/SalesPage'
import { SettingsPage } from '@/features/settings/SettingsPage'
import { StockPage } from '@/features/stock/StockPage'
import { UsersPage } from '@/features/users/UsersPage'
import { AppLayout } from './layouts/AppLayout'

export const router = createBrowserRouter([
  { path: '/ingresar', element: <LoginPage /> },
  {
    element: (
      <RequireSession>
        <AppLayout />
      </RequireSession>
    ),
    children: [
      { path: '/', element: <HomePage /> },
      // Stock: todas (contrato S2 §4); a la empleada el backend no le manda costo ni %.
      { path: '/stock', element: <StockPage /> },
      // Ventas: cargar, listar y ver, todas (contrato S3 §4); la empleada ve las de todas (§8 #9).
      { path: '/ventas/nueva', element: <NewSalePage /> },
      { path: '/ventas', element: <SalesPage /> },
      { path: '/ventas/:id', element: <SalePage /> },
      // Prendas y configuración: solo la jefa (contrato S2 §4). El backend igual responde 403 a la empleada.
      ...(
        [
          ['/prendas/nueva', <NewProductPage />],
          ['/prendas/:id', <ProductPage />],
          ['/configuracion', <SettingsPage />],
        ] as const
      ).map(([path, page]) => ({
        path,
        element: <RequireSession roles={['OWNER']}>{page}</RequireSession>,
      })),
      {
        path: '/usuarios',
        element: (
          <RequireSession roles={['OWNER']}>
            <UsersPage />
          </RequireSession>
        ),
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
])
