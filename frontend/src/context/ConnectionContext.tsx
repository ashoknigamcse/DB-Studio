import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api } from '../api/client'
import type { Connection } from '../api/types'
import { useAuth } from './AuthContext'

interface ConnectionState {
  connections: Connection[]
  activeConnection: Connection | null
  loading: boolean
  refresh: () => Promise<void>
  activate: (id: number) => Promise<void>
}

const ConnectionContext = createContext<ConnectionState | undefined>(undefined)

export function ConnectionProvider({ children }: { children: ReactNode }) {
  const { authenticated } = useAuth()
  const [connections, setConnections] = useState<Connection[]>([])
  const [activeConnection, setActiveConnection] = useState<Connection | null>(null)
  const [loading, setLoading] = useState(false)

  const refresh = useCallback(async () => {
    if (!authenticated) return
    setLoading(true)
    try {
      const [listRes, activeRes] = await Promise.all([
        api.get('/connections'),
        api.get('/connections/active'),
      ])
      setConnections(listRes.data)
      setActiveConnection(activeRes.data.connection)
    } finally {
      setLoading(false)
    }
  }, [authenticated])

  useEffect(() => {
    refresh()
  }, [refresh])

  async function activate(id: number) {
    await api.post(`/connections/${id}/activate`)
    await refresh()
  }

  return (
    <ConnectionContext.Provider value={{ connections, activeConnection, loading, refresh, activate }}>
      {children}
    </ConnectionContext.Provider>
  )
}

export function useConnections() {
  const ctx = useContext(ConnectionContext)
  if (!ctx) throw new Error('useConnections must be used within ConnectionProvider')
  return ctx
}
