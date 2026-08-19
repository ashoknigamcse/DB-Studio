import type { ColumnDefinitionDto } from '../api/types'

const TYPES = ['VARCHAR', 'TEXT', 'INTEGER', 'BIGINT', 'DECIMAL', 'FLOAT', 'BOOLEAN', 'DATE', 'TIMESTAMP']

interface Props {
  columns: ColumnDefinitionDto[]
  onChange: (columns: ColumnDefinitionDto[]) => void
}

export function emptyColumn(name = ''): ColumnDefinitionDto {
  return {
    name,
    type: 'VARCHAR',
    length: 255,
    precision: null,
    scale: null,
    nullable: true,
    primaryKey: false,
    autoIncrement: false,
    defaultValue: null,
  }
}

export default function ColumnDefinitionEditor({ columns, onChange }: Props) {
  function update(index: number, patch: Partial<ColumnDefinitionDto>) {
    const next = columns.slice()
    next[index] = { ...next[index], ...patch }
    onChange(next)
  }

  function remove(index: number) {
    onChange(columns.filter((_, i) => i !== index))
  }

  function add() {
    onChange([...columns, emptyColumn()])
  }

  return (
    <div className="column-editor">
      <table>
        <thead>
          <tr>
            <th>Name</th><th>Type</th><th>Length</th><th>Nullable</th><th>PK</th><th>Auto-inc</th><th>Default</th><th></th>
          </tr>
        </thead>
        <tbody>
          {columns.map((col, i) => (
            <tr key={i}>
              <td><input value={col.name} onChange={(e) => update(i, { name: e.target.value })} /></td>
              <td>
                <select value={col.type} onChange={(e) => update(i, { type: e.target.value })}>
                  {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </td>
              <td>
                <input
                  type="number"
                  value={col.length ?? ''}
                  onChange={(e) => update(i, { length: e.target.value ? Number(e.target.value) : null })}
                  disabled={col.type !== 'VARCHAR'}
                />
              </td>
              <td><input type="checkbox" checked={col.nullable} onChange={(e) => update(i, { nullable: e.target.checked })} /></td>
              <td><input type="checkbox" checked={col.primaryKey} onChange={(e) => update(i, { primaryKey: e.target.checked, nullable: e.target.checked ? false : col.nullable })} /></td>
              <td><input type="checkbox" checked={col.autoIncrement} onChange={(e) => update(i, { autoIncrement: e.target.checked })} /></td>
              <td><input value={col.defaultValue ?? ''} onChange={(e) => update(i, { defaultValue: e.target.value || null })} /></td>
              <td><button onClick={() => remove(i)}>Remove</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <button onClick={add}>Add Column</button>
    </div>
  )
}
