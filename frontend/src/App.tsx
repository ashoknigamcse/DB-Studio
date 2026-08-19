import { Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { ConnectionProvider } from './context/ConnectionContext'
import Layout from './components/Layout'
import LoginPage from './pages/LoginPage'
import HowToPage from './pages/HowToPage'
import ConnectionsPage from './pages/ConnectionsPage'
import SchemaBrowserPage from './pages/SchemaBrowserPage'
import SqlEditorPage from './pages/SqlEditorPage'
import DataBrowserPage from './pages/DataBrowserPage'
import ImportPage from './pages/ImportPage'
import ErDiagramPage from './pages/ErDiagramPage'
import QueryBuilderPage from './pages/QueryBuilderPage'
import DashboardsListPage from './pages/DashboardsListPage'
import DashboardDetailPage from './pages/DashboardDetailPage'
import DashboardViewPage from './pages/DashboardViewPage'
import AllDashboardsPage from './pages/AllDashboardsPage'
import PublicDashboardsListPage from './pages/PublicDashboardsListPage'
import PublicDashboardPage from './pages/PublicDashboardPage'
import SyncPage from './pages/SyncPage'
import './App.css'

function ProtectedArea() {
  const { authenticated, loading } = useAuth()
  if (loading) return <div className="full-page-loading">Loading…</div>
  if (!authenticated) return <Navigate to="/login" replace />

  return (
    <ConnectionProvider>
      <Layout />
    </ConnectionProvider>
  )
}

function AppRoutes() {
  const { authenticated } = useAuth()
  return (
    <Routes>
      <Route path="/login" element={authenticated ? <Navigate to="/connections" replace /> : <LoginPage />} />
      <Route path="/how-to" element={<HowToPage />} />
      <Route path="/public/dashboards/:dashboardId" element={<PublicDashboardPage />} />
      <Route path="/" element={<ProtectedArea />}>
        <Route index element={<Navigate to="/connections" replace />} />
        <Route path="connections" element={<ConnectionsPage />} />
        <Route path="schema" element={<SchemaBrowserPage />} />
        <Route path="data" element={<DataBrowserPage />} />
        <Route path="import" element={<ImportPage />} />
        <Route path="er-diagram" element={<ErDiagramPage />} />
        <Route path="query-builder" element={<QueryBuilderPage />} />
        <Route path="dashboards" element={<DashboardsListPage />} />
        <Route path="dashboards/:dashboardId" element={<DashboardDetailPage />} />
        <Route path="dashboards/:dashboardId/view" element={<DashboardViewPage />} />
        <Route path="all-dashboards" element={<AllDashboardsPage />} />
        <Route path="public-dashboards" element={<PublicDashboardsListPage />} />
        <Route path="sql" element={<SqlEditorPage />} />
        <Route path="sync" element={<SyncPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  )
}

export default App
