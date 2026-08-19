import type { Connection } from '../api/types'

/** Inline per-page connection selector - lets each page work against a different database
 * independently, rather than all pages sharing one global "active connection". */
export default function ConnectionPicker({
  connection,
  connections,
  onChange,
}: {
  connection: Connection | null
  connections: Connection[]
  onChange: (id: number) => void
}) {
  return (
    <label className="connection-picker">
      Database
      <select
        value={connection?.id ?? ''}
        onChange={(e) => e.target.value && onChange(Number(e.target.value))}
      >
        <option value="" disabled>
          {connections.length ? 'Select connection…' : 'No connections'}
        </option>
        {connections.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name} ({c.engine})
          </option>
        ))}
      </select>
    </label>
  )
}
