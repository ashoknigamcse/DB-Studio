import { useEffect, useState } from 'react'
import { useConnections } from '../context/ConnectionContext'
import type { Connection } from '../api/types'

const STORAGE_PREFIX = 'dbstudio.selectedConnection.'

interface StoredChoice {
  connectionId: number
  /** The active connection's id at the moment this page's override was chosen - lets a later re-check
   * tell "the user deliberately picked something different on this page" apart from "this override is
   * just stale because the active connection has moved on since". */
  activeIdAtChoice: number | null
}

function readStoredChoice(storageKey: string): StoredChoice | null {
  const raw = localStorage.getItem(storageKey)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed.connectionId === 'number') return parsed
  } catch {
    // Ignore malformed or legacy (plain-number) values - falls through to null, i.e. no stored choice.
  }
  return null
}

/** Each page remembers its own chosen connection (in localStorage, keyed by pageKey) so different
 * pages/tabs CAN work against different databases at the same time instead of all sharing one global
 * "active connection" - but that per-page override is only meant to last until the active connection
 * itself changes (picked on the Connections page or the top bar): at that point every page should default
 * to the new active connection again, not keep clinging to whatever it remembered from before. Falls back
 * to the active connection whenever a page has no (still-valid) override of its own, and clears itself if
 * the previously-chosen connection gets deleted. */
export function useSelectedConnection(pageKey: string) {
  const { connections, activeConnection } = useConnections()
  const storageKey = STORAGE_PREFIX + pageKey
  const [selectedId, setSelectedId] = useState<number | null>(() => readStoredChoice(storageKey)?.connectionId ?? null)

  useEffect(() => {
    if (!activeConnection) return
    const stored = readStoredChoice(storageKey)
    if (stored && stored.activeIdAtChoice !== activeConnection.id) {
      setSelectedId(null)
      localStorage.removeItem(storageKey)
    }
  }, [activeConnection, storageKey])

  useEffect(() => {
    // connections starts empty until the initial fetch resolves - only treat a missing id as "deleted"
    // once we've actually seen a non-empty list, otherwise this would wipe the stored choice on every load.
    if (connections.length > 0 && selectedId != null && !connections.some((c) => c.id === selectedId)) {
      setSelectedId(null)
      localStorage.removeItem(storageKey)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connections])

  const connection: Connection | null =
    (selectedId != null ? connections.find((c) => c.id === selectedId) : null)
    ?? activeConnection
    ?? null

  function selectConnection(id: number | null) {
    setSelectedId(id)
    if (id == null) {
      localStorage.removeItem(storageKey)
    } else {
      localStorage.setItem(storageKey, JSON.stringify({ connectionId: id, activeIdAtChoice: activeConnection?.id ?? null }))
    }
  }

  return { connection, connections, selectConnection }
}
