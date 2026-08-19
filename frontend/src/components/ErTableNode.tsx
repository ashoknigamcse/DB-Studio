import { Handle, Position } from '@xyflow/react'
import type { ColumnInfo } from '../api/types'

export interface ErTableNodeData {
  name: string
  schema: string | null
  columns: ColumnInfo[]
  [key: string]: unknown
}

export default function ErTableNode({ data }: { data: ErTableNodeData }) {
  return (
    <div className="er-table-node">
      <Handle type="target" position={Position.Left} />
      <Handle type="source" position={Position.Right} />
      <div className="er-table-header">{data.schema ? `${data.schema}.` : ''}{data.name}</div>
      <div className="er-table-columns">
        {data.columns.map((c) => (
          <div key={c.name} className="er-table-column">
            <span>{c.primaryKey ? '🔑 ' : ''}{c.name}</span>
            <span className="er-column-type">{c.dataType}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
