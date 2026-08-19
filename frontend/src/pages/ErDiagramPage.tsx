import { useEffect, useMemo, useRef, useState } from 'react'
import { ReactFlow, Background, Controls, MiniMap, type Edge, type Node } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { toPng } from 'html-to-image'
import { api } from '../api/client'
import type { ErSchemaGraph } from '../api/types'
import ErTableNode, { type ErTableNodeData } from '../components/ErTableNode'
import ConnectionPicker from '../components/ConnectionPicker'
import { useSelectedConnection } from '../hooks/useSelectedConnection'

const nodeTypes = { table: ErTableNode }

const NODE_WIDTH = 240
const NODE_SPACING_X = 300
const NODE_SPACING_Y = 260

export default function ErDiagramPage() {
  const { connection: activeConnection, connections, selectConnection } = useSelectedConnection('erdiagram')
  const [schemas, setSchemas] = useState<string[]>([])
  const [selectedSchema, setSelectedSchema] = useState<string | undefined>(undefined)
  const [graph, setGraph] = useState<ErSchemaGraph | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const flowWrapperRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!activeConnection) { setSchemas([]); return }
    api.get(`/connections/${activeConnection.id}/schemas`).then((res) => setSchemas(res.data)).catch((err) => setError(err.message))
  }, [activeConnection])

  useEffect(() => {
    if (!activeConnection) { setGraph(null); return }
    setLoading(true)
    setError(null)
    const params = selectedSchema ? { schema: selectedSchema } : {}
    api.get(`/connections/${activeConnection.id}/er-diagram`, { params })
      .then((res) => setGraph(res.data))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [activeConnection, selectedSchema])

  const { nodes, edges } = useMemo(() => {
    if (!graph) return { nodes: [] as Node[], edges: [] as Edge[] }
    const perRow = Math.max(1, Math.ceil(Math.sqrt(graph.tables.length)))
    const nodes: Node<ErTableNodeData>[] = graph.tables.map((t, i) => ({
      id: t.name,
      type: 'table',
      position: { x: (i % perRow) * NODE_SPACING_X, y: Math.floor(i / perRow) * NODE_SPACING_Y },
      data: { name: t.name, schema: t.schema, columns: t.columns },
      style: { width: NODE_WIDTH },
    }))
    const edges: Edge[] = graph.relationships.map((r, i) => ({
      id: `${r.name}-${i}`,
      source: r.fromTable,
      target: r.toTable,
      label: `${r.fromColumn} → ${r.toColumn}`,
      animated: false,
    }))
    return { nodes, edges }
  }, [graph])

  async function exportImage() {
    if (!flowWrapperRef.current) return
    const dataUrl = await toPng(flowWrapperRef.current, { backgroundColor: '#0f1115' })
    const link = document.createElement('a')
    link.download = 'er-diagram.png'
    link.href = dataUrl
    link.click()
  }

  if (!activeConnection) {
    return (
      <div className="schema-page-wrap">
        <ConnectionPicker connection={activeConnection} connections={connections} onChange={selectConnection} />
        <div className="empty-state">Select a database above to view its ER diagram.</div>
      </div>
    )
  }

  return (
    <div className="schema-page-wrap">
    <ConnectionPicker connection={activeConnection} connections={connections} onChange={selectConnection} />
    <div className="er-diagram-page">
      <div className="er-diagram-toolbar">
        <label>
          Schema
          <select value={selectedSchema ?? ''} onChange={(e) => setSelectedSchema(e.target.value || undefined)}>
            <option value="">(all)</option>
            {schemas.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <button onClick={exportImage} disabled={!graph || graph.tables.length === 0}>Export PNG</button>
        {loading && <span>Loading…</span>}
        {error && <span className="error-text">{error}</span>}
      </div>

      <div className="er-diagram-canvas" ref={flowWrapperRef}>
        {graph && graph.tables.length > 0 ? (
          <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView>
            <Background />
            <Controls />
            <MiniMap />
          </ReactFlow>
        ) : (
          !loading && <div className="empty-state">No tables found in this schema.</div>
        )}
      </div>
    </div>
    </div>
  )
}
