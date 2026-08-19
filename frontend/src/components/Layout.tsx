import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useConnections } from '../context/ConnectionContext'
import GlobalSearch from './GlobalSearch'
import DbStudioLogo from './DbStudioLogo'

export default function Layout() {
  const { username, logout } = useAuth()
  const { connections, activeConnection, activate } = useConnections()

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-start">
          <NavLink to="/dashboards" className="brand">
            <DbStudioLogo size={24} />
          </NavLink>
          <nav className="nav nav-left">
            <NavLink to="/sync">Sync</NavLink>
            <NavLink to="/data">Data</NavLink>
            <NavLink to="/import">Import</NavLink>
            <NavLink to="/query-builder">Query Builder</NavLink>
            <NavLink to="/dashboards">Dashboards</NavLink>
            <NavLink to="/public-dashboards">Public Dashboards</NavLink>
            <NavLink to="/all-dashboards">All Dashboards</NavLink>
          </nav>
        </div>
        <div className="topbar-center">
          <GlobalSearch />
        </div>
        <div className="topbar-end">
          <nav className="nav nav-right">
            <NavLink to="/sql">SQL Editor</NavLink>
            <NavLink to="/er-diagram">ER Diagram</NavLink>
            <NavLink to="/schema">Schema</NavLink>
            <NavLink to="/connections">Connections</NavLink>
          </nav>
          <div className="topbar-right">
            <select
              title="Default connection - each page can still pick its own database independently"
              value={activeConnection?.id ?? ''}
              onChange={(e) => e.target.value && activate(Number(e.target.value))}
            >
              <option value="" disabled>
                {connections.length ? 'Default connection…' : 'No connections'}
              </option>
              {connections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.engine})
                </option>
              ))}
            </select>
            <span className="username">{username}</span>
            <button onClick={() => logout()}>Log out</button>
          </div>
        </div>
      </header>
      <main className="content">
        <Outlet />
      </main>
    </div>
  )
}
