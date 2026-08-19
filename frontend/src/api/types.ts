export type DbEngine = 'POSTGRESQL' | 'MYSQL' | 'MSSQL' | 'H2'

export interface Connection {
  id: number
  name: string
  engine: DbEngine
  host: string
  port: number
  databaseName: string
  username: string
  ssl: boolean
  builtIn: boolean
  createdAt: string
  updatedAt: string
}

/** A "Reset DB Studio metadata" snapshot, restorable for 30 days from createdAt. */
export interface MetadataBackupSummary {
  id: number
  createdAt: string
  expiresAt: string
  dashboardCount: number
  connectionCount: number
}

export interface ConnectionFormValues {
  name: string
  engine: DbEngine
  host: string
  port: number
  databaseName: string
  username: string
  password: string
  ssl: boolean
}

export interface TestConnectionResult {
  success: boolean
  message: string
  latencyMs: number
}

export interface TableSummary {
  schema: string
  name: string
  type: string
}

export interface ColumnInfo {
  name: string
  dataType: string
  size: number | null
  nullable: boolean
  defaultValue: string | null
  primaryKey: boolean
}

export interface IndexInfo {
  name: string
  columns: string[]
  unique: boolean
}

export interface ForeignKeyInfo {
  name: string
  columnName: string
  referencedSchema: string | null
  referencedTable: string
  referencedColumn: string
}

export interface TableDetail {
  schema: string | null
  name: string
  columns: ColumnInfo[]
  indexes: IndexInfo[]
  foreignKeys: ForeignKeyInfo[]
}

export interface ErTableNode {
  schema: string | null
  name: string
  columns: ColumnInfo[]
}

export interface ErRelationship {
  name: string
  fromTable: string
  fromColumn: string
  toSchema: string | null
  toTable: string
  toColumn: string
}

export interface ErSchemaGraph {
  tables: ErTableNode[]
  relationships: ErRelationship[]
}

export interface SqlExecutionResult {
  isResultSet: boolean
  columns: string[]
  rows: unknown[][]
  rowCount: number
  truncated: boolean
  executionTimeMs: number
  message: string | null
}

export interface ColumnDefinitionDto {
  name: string
  type: string
  length: number | null
  precision: number | null
  scale: number | null
  nullable: boolean
  primaryKey: boolean
  autoIncrement: boolean
  defaultValue: string | null
}

export interface CreateTableRequest {
  schema: string | null
  tableName: string
  columns: ColumnDefinitionDto[]
}

export interface RowQueryRequest {
  page: number
  pageSize: number
  sortColumn: string | null
  sortDirection: 'ASC' | 'DESC' | null
  filters: FilterCondition[]
}

export interface FilterCondition {
  column: string
  operator: string
  value: unknown
}

export interface RowPage {
  columns: string[]
  rows: Record<string, unknown>[]
  totalCount: number
  page: number
  pageSize: number
}

export type ImportMode = 'CREATE_NEW' | 'APPEND'

export type ImportFormat = 'DELIMITED' | 'FIXED_WIDTH' | 'JSON' | 'XML' | 'EXCEL' | 'SQLITE' | 'ACCESS' | 'DBF'

export interface ImportOptions {
  format: ImportFormat
  delimiter: string | null
  fixedWidthLengths: number[] | null
  jsonRecordPath: string | null
  xmlRecordElement: string | null
  sourceTable: string | null
}

export interface ImportPreview {
  columnNames: string[]
  inferredColumns: ColumnDefinitionDto[]
  sampleRows: string[][]
  hasHeaderRow: boolean
}

export interface StartImportRequest {
  schema: string | null
  targetTable: string
  mode: ImportMode
  hasHeaderRow: boolean
  columns: ColumnDefinitionDto[]
  batchSize: number | null
  options: ImportOptions
}

export type ImportJobStatus = 'RUNNING' | 'COMPLETED' | 'FAILED'

export interface ImportJobStatusResponse {
  jobId: string
  status: ImportJobStatus
  processedRows: number
  insertedRows: number
  errorRows: number
  sampleErrors: string[]
  elapsedMs: number | null
  failureMessage: string | null
}

export type ChartType =
  | 'BAR' | 'LINE' | 'PIE' | 'TABLE' | 'KPI'
  | 'AREA' | 'DONUT' | 'SCATTER' | 'COMBO' | 'RADAR' | 'FUNNEL' | 'TREEMAP' | 'GAUGE'
  | 'LABEL' | 'IMAGE' | 'URL_EMBED' | 'SHAPE'
  | 'FILTER_DROPDOWN' | 'FILTER_CHECKLIST' | 'FILTER_INPUT' | 'FILTER_RANGE' | 'FILTER_DATE_RANGE'
export type WidgetDataSourceType = 'TABLE' | 'SAVED_QUERY'

export const CONTENT_CHART_TYPES: ChartType[] = ['LABEL', 'IMAGE', 'URL_EMBED', 'SHAPE']
export const FILTER_CHART_TYPES: ChartType[] = [
  'FILTER_DROPDOWN', 'FILTER_CHECKLIST', 'FILTER_INPUT', 'FILTER_RANGE', 'FILTER_DATE_RANGE',
]

/** Per-dashboard appearance settings - opaque to the backend, applied via CSS custom properties. */
export interface DashboardTheme {
  backgroundColor?: string
  accentColor?: string
  fontFamily?: string
  /** Widget card background - text color is derived automatically (light text on a dark pick, dark text
   * on a light pick) rather than being its own separate setting. */
  widgetBackgroundColor?: string
  /** The rotation charts pull from for each data series (bars/lines/pie slices/...) - a palette preset sets
   * this alongside the chrome colors above so picking one covers every color a dashboard shows, not just
   * its background/accent. Falls back to WidgetChart's own built-in rotation when unset. */
  seriesColors?: string[]
}

export type DashboardVisibility = 'PRIVATE' | 'PUBLIC'

export interface Dashboard {
  id: number
  connectionId: number
  name: string
  visibility: DashboardVisibility
  createdAt: string
  updatedAt: string
  theme: DashboardTheme | null
}

/** The trimmed shape returned by the unauthenticated /api/public/dashboards listing - deliberately
 * carries nothing beyond what's safe to show an anonymous visitor. */
export interface PublicDashboardSummary {
  id: number
  name: string
  updatedAt: string
}

export interface DashboardPage {
  id: number
  dashboardId: number
  name: string
  sortOrder: number
  createdAt: string
  /** Null means "use the dashboard's own theme background". */
  backgroundColor: string | null
  /** Both null means auto-fit (canvas sizes itself to the widgets); both set together means a fixed
   * page size, e.g. matching a paper/screen aspect ratio preset. */
  canvasWidth: number | null
  canvasHeight: number | null
}

export interface DashboardFilterParam {
  column: string
  operator: '=' | 'IN' | 'LIKE' | 'BETWEEN'
  value?: unknown
  values?: unknown[]
}

/** Widget appearance settings - opaque to the backend, just persisted and applied by WidgetCard/WidgetChart.
 * color/showLegend/showGridlines/showDataLabels/decimals are chart-specific; fontSize/fontColor/backgroundColor
 * apply to any data or filter widget and override the dashboard-wide "Widget background" theme pick. */
export interface WidgetStyle {
  color?: string
  showLegend?: boolean
  showGridlines?: boolean
  showDataLabels?: boolean
  decimals?: number
  fontSize?: number
  fontColor?: string
  backgroundColor?: string
  /** Overrides the axis's default label (the raw column name) - blank/unset falls back to that default. */
  xAxisLabel?: string
  yAxisLabel?: string
  /** BAR/AREA only - 'stacked' sums every yColumn into one bar/area per category; 'percent' does the same
   * but normalizes each category to 0-100% of its own total, so bars/areas are always full height and only
   * the proportions differ. Unset/'none' plots each yColumn as its own side-by-side bar or overlapping area. */
  stacking?: 'none' | 'stacked' | 'percent'
  /** BAR only - 'horizontal' swaps the category axis onto Y and the value axis onto X (bars grow rightward). */
  orientation?: 'vertical' | 'horizontal'
  /** LINE only - 'smooth' curves between points (Recharts "monotone"), 'stepped' draws right-angle steps
   * instead of a straight segment between points. Unset/'linear' connects points with straight segments. */
  curveType?: 'linear' | 'smooth' | 'stepped'
  /** LINE only - purely a hint for the widget editor to default the X-axis picker toward a date/time column
   * and label the insert-toolbar entry as "Time Series" rather than "Line Chart"; doesn't change rendering. */
  isTimeSeries?: boolean
  /** KPI/Scorecard only - formats the value as e.g. "1.2K"/"3.4M" instead of the full number. */
  compactNumbers?: boolean
  /** KPI/Scorecard only - a template string with a literal "{value}" placeholder (e.g. "Total: {value}
   * users") rendered instead of the bare formatted number. Blank/unset shows just the value as before. */
  customTextTemplate?: string
}

/** One user-named bucket for grouping a numeric xColumn into ranges instead of its raw values (e.g. income
 * brackets) - min/max are inclusive-lower/exclusive-upper; either may be null for an open-ended bucket. */
export interface BucketRange {
  label: string
  min: number | null
  max: number | null
}

/** One additional blended source beyond a widget's primary blend* fields - key is a column already
 * available on the widget's combined data so far, foreignKey is the matching column on this new source. */
export interface BlendSpec {
  sourceType: WidgetDataSourceType
  tableSchema: string | null
  tableName: string | null
  savedQueryId: number | null
  key: string
  foreignKey: string
}

export type WidgetAggregate = 'NONE' | 'COUNT' | 'SUM' | 'AVG' | 'MIN' | 'MAX'

export interface Widget {
  id: number
  dashboardId: number
  pageId: number | null
  title: string
  chartType: ChartType
  dataSourceType: WidgetDataSourceType | null
  tableSchema: string | null
  tableName: string | null
  savedQueryId: number | null
  xColumn: string | null
  yColumns: string[]
  maxValue: number | null
  aggregate: WidgetAggregate
  content: Record<string, unknown> | null
  rowLimit: number
  sortOrder: number
  posX: number | null
  posY: number | null
  width: number | null
  height: number | null
  filters: DashboardFilterParam[]
  sortColumn: string | null
  sortDirection: 'ASC' | 'DESC' | null
  style: WidgetStyle | null
  blendSourceType: WidgetDataSourceType | null
  blendTableSchema: string | null
  blendTableName: string | null
  blendSavedQueryId: number | null
  blendKey: string | null
  blendForeignKey: string | null
  extraBlends: BlendSpec[]
  bucketRanges: BucketRange[]
}

export interface SyncRequest {
  sourceConnectionId: number
  sourceSchema: string | null
  tables: string[] | null
  /** Which local H2 connection to copy into - null means "use the default (built-in) local database". */
  destinationConnectionId: number | null
}

export interface SyncJob {
  id: number
  sourceConnectionId: number
  sourceConnectionName: string
  sourceSchema: string | null
  sourceTable: string
  destinationConnectionId: number | null
  destinationConnectionName: string
  destinationTable: string
  lastSyncedAt: string | null
  lastRowCount: number | null
  lastError: string | null
  createdAt: string
}

export interface WidgetRequest {
  title: string
  chartType: ChartType
  dataSourceType: WidgetDataSourceType | null
  tableSchema: string | null
  tableName: string | null
  savedQueryId: number | null
  xColumn: string | null
  yColumns: string[]
  maxValue: number | null
  aggregate: WidgetAggregate
  content: Record<string, unknown> | null
  rowLimit: number
  sortOrder: number
  posX: number | null
  posY: number | null
  width: number | null
  height: number | null
  filters: DashboardFilterParam[]
  sortColumn: string | null
  sortDirection: 'ASC' | 'DESC' | null
  style: WidgetStyle | null
  blendSourceType: WidgetDataSourceType | null
  blendTableSchema: string | null
  blendTableName: string | null
  blendSavedQueryId: number | null
  blendKey: string | null
  blendForeignKey: string | null
  extraBlends: BlendSpec[]
  bucketRanges: BucketRange[]
}
