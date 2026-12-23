import { ReservationsPage } from '@/features/reservations/ReservationsPage'
import { TrialsPage } from '@/features/reservations/TrialsPage'
import { CashPage } from '@/features/cash/CashPage'
import { CashHistoryPage } from '@/features/cash/CashHistoryPage'
import { createBrowserRouter, Navigate } from 'react-router'
import { LoginPage } from '@/features/auth/LoginPage'
import { RequireSession } from '@/features/auth/RequireSession'
import { ExchangePage } from '@/features/exchanges/ExchangePage'
import { ExchangesPage } from '@/features/exchanges/ExchangesPage'
import { NewExchangePage } from '@/features/exchanges/NewExchangePage'
import { HomePage } from '@/features/home/HomePage'
import { NewProductPage, ProductPage } from '@/features/products/ProductFormPage'
import { MonthlySalesPage } from '@/features/sales/MonthlySalesPage'
import { NewSalePage } from '@/features/sales/NewSalePage'
import { SalePage } from '@/features/sales/SalePage'
import { SalesPage } from '@/features/sales/SalesPage'
import { SettingsPage } from '@/features/settings/SettingsPage'
import { StockPage } from '@/features/stock/StockPage'
import { LoadStockPage } from '@/features/stock-movements/LoadStockPage'
import { StockHistoryPage } from '@/features/stock-movements/StockHistoryPage'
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
      { path: '/senas', element: <ReservationsPage /> },
      { path: '/a-prueba', element: <TrialsPage /> },
      { path: '/caja', element: <CashPage /> },
      { path: '/caja/historial', element: <CashHistoryPage /> },
      { path: '/stock', element: <StockPage /> },
      // Historial de stock: todas (contrato S4 §4).
      { path: '/historial', element: <StockHistoryPage /> },
      // Cargar mercadería (ingresos y ajustes): solo la jefa; el backend igual responde 403 a la empleada.
      {
        path: '/mercaderia',
        element: (
          <RequireSession roles={['OWNER']}>
            <LoadStockPage />
          </RequireSession>
        ),
      },
      // Ventas: cargar, listar y ver, todas (contrato S3 §4); la empleada ve las de todas (§8 #9).
      { path: '/ventas/nueva', element: <NewSalePage /> },
      { path: '/ventas', element: <SalesPage /> },
      { path: '/ventas/:id', element: <SalePage /> },
      // Cambios y saldos: todas (contrato S5 §1); la lista de cambios, solo la jefa.
      { path: '/cambios', element: <ExchangesPage /> },
      { path: '/cambios/nuevo', element: <NewExchangePage /> },
      { path: '/cambios/:id', element: <ExchangePage /> },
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
      // Ventas por mes: solo la jefa (contrato S4 §4); el backend igual responde 403 a la empleada.
      {
        path: '/ventas-por-mes',
        element: (
          <RequireSession roles={['OWNER']}>
            <MonthlySalesPage />
          </RequireSession>
        ),
      },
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
