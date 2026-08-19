/** Classifies a JDBC TYPE_NAME string into the coarse buckets the Data panel uses for its type glyph
 * ("123" numeric, "ABC" text, calendar date/time, toggle boolean) - dialect-agnostic substring match,
 * since Postgres/MySQL/MSSQL/H2 all spell these differently (int4, INT, bit, BOOLEAN, ...). */
export type FieldKind = 'number' | 'text' | 'date' | 'boolean' | 'other'

export function classifyFieldType(dataType: string | null | undefined): FieldKind {
  const t = (dataType ?? '').toLowerCase()
  if (!t) return 'other'
  if (t.includes('bool') || t.includes('bit')) return 'boolean'
  if (t.includes('date') || t.includes('time')) return 'date'
  if (t.includes('char') || t.includes('text') || t.includes('clob') || t.includes('uuid')) return 'text'
  if (t.includes('int') || t.includes('numeric') || t.includes('decimal') || t.includes('float')
    || t.includes('double') || t.includes('real') || t.includes('serial') || t.includes('money')) return 'number'
  return 'other'
}

const KIND_STYLE: Record<FieldKind, { label: string; color: string }> = {
  number: { label: '123', color: '#5b9bf7' },
  text: { label: 'ABC', color: '#8a93a3' },
  date: { label: '📅', color: '#f7a35b' },
  boolean: { label: '✓/✗', color: '#7dd3a8' },
  other: { label: '#', color: '#8a93a3' },
}

export function FieldTypeIcon({ dataType }: { dataType: string | null | undefined }) {
  const kind = classifyFieldType(dataType)
  const { label, color } = KIND_STYLE[kind]
  return <span className="field-type-icon" style={{ color }}>{label}</span>
}
