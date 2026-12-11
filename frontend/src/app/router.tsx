import { createBrowserRouter, Navigate } from 'react-router'
import { LoginPage } from '@/features/auth/LoginPage'
import { RequireSession } from '@/features/auth/RequireSession'
import { HomePage } from '@/features/home/HomePage'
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
      {
        path: '/usuarias',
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
