import { useEffect } from 'react'
import { Navigate, Outlet, createBrowserRouter, RouterProvider, useLocation } from 'react-router-dom'
import { Layout, Logo } from './components/Layout'
import { PageSpinner } from './components/ui'
import { clearNext, peekNext, rememberNext, useAuth } from './lib/auth'
import { isConfigured } from './lib/supabase'
import { ActivityDetail } from './pages/ActivityDetail'
import { EditActivity, NewActivity } from './pages/ActivityForm'
import { Login, Signup } from './pages/Auth'
import { Feed } from './pages/Feed'
import { Notifications } from './pages/Notifications'
import { People } from './pages/People'
import { Profile } from './pages/Profile'
import { Project } from './pages/Project'
import { Record } from './pages/Record'
import { Settings } from './pages/Settings'

function RequireAuth() {
  const { session, profile, loading, refreshProfile } = useAuth()
  const loc = useLocation()
  useEffect(() => {
    if (session) clearNext()
  }, [session])
  if (loading) return <PageSpinner />
  if (!session) {
    rememberNext(loc.pathname + loc.search)
    return <Navigate to="/login" replace />
  }
  if (!profile)
    return (
      <div className="flex flex-col items-center gap-3 p-6 text-center text-stone-500">
        <p>Your profile couldn't be loaded.</p>
        <button className="btn-secondary" onClick={refreshProfile}>
          Try again
        </button>
      </div>
    )
  return <Outlet />
}

function PublicOnly() {
  const { session, loading } = useAuth()
  if (loading) return <PageSpinner />
  if (session) return <Navigate to={peekNext()} replace />
  return <Outlet />
}

const router = createBrowserRouter([
  {
    element: <PublicOnly />,
    children: [
      { path: '/login', element: <Login /> },
      { path: '/signup', element: <Signup /> },
    ],
  },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <Layout />,
        children: [
          { path: '/', element: <Feed /> },
          { path: '/people', element: <People /> },
          { path: '/record', element: <Record /> },
          { path: '/new', element: <NewActivity /> },
          { path: '/a/:id', element: <ActivityDetail /> },
          { path: '/a/:id/edit', element: <EditActivity /> },
          { path: '/u/:username', element: <Profile /> },
          { path: '/p/:id', element: <Project /> },
          { path: '/settings', element: <Settings /> },
          { path: '/notifications', element: <Notifications /> },
          { path: '*', element: <Navigate to="/" replace /> },
        ],
      },
    ],
  },
])

function NotConfigured() {
  return (
    <div className="mx-auto max-w-sm p-8">
      <Logo large className="mb-4" />
      <p className="text-stone-600">
        Supabase isn't configured yet. Copy <code>.env.example</code> to <code>.env.local</code>, fill in your project URL and anon key, and restart the dev server.
      </p>
    </div>
  )
}

export default function App() {
  if (!isConfigured) return <NotConfigured />
  return <RouterProvider router={router} />
}
