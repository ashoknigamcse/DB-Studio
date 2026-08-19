import { Link } from 'react-router-dom'
import DbStudioLogo from '../components/DbStudioLogo'
import { ConnectIcon, SyncIcon, SqlIcon, QueryBuilderIcon, ErDiagramIcon, ImportIcon, DashboardIcon } from '../components/FeatureShowcase'
import { CHART_TYPE_ICONS } from '../components/chartIcons'

interface Step {
  icon: () => React.ReactElement
  title: string
  body: string
}

interface Chapter {
  label: string
  steps: Step[]
}

const SchemaIcon = CHART_TYPE_ICONS.TABLE

const CHAPTERS: Chapter[] = [
  {
    label: '1. Connect your data',
    steps: [
      {
        icon: ConnectIcon,
        title: 'Add a connection',
        body: 'From Connections, point DB Studio at a PostgreSQL, MySQL, or MSSQL database - or skip the setup entirely and use the built-in local database. Test the connection before saving it.',
      },
      {
        icon: SyncIcon,
        title: 'Mirror it locally (optional)',
        body: 'From Sync, mirror any table from a remote connection into the local database with one click. Useful for working offline, or keeping a fast local copy for dashboards that get hit often.',
      },
    ],
  },
  {
    label: '2. Understand your schema',
    steps: [
      {
        icon: SchemaIcon,
        title: 'Browse tables and columns',
        body: 'Schema lists every table, its columns, types, and indexes for the active connection - and lets you add columns or drop tables directly.',
      },
      {
        icon: ErDiagramIcon,
        title: 'See how tables relate',
        body: 'ER Diagram lays out every table and its foreign keys automatically - no modeling required. Great for getting oriented in a database you did not design yourself.',
      },
    ],
  },
  {
    label: '3. Query your data',
    steps: [
      {
        icon: SqlIcon,
        title: 'Write raw SQL',
        body: 'SQL Editor is a full editor with autocomplete for tables and columns. Run any statement and see results instantly, or save a query to reuse as a data source later.',
      },
      {
        icon: QueryBuilderIcon,
        title: 'Or build it visually',
        body: 'Query Builder lets you point-and-click your way to a query: pick a table, add joins, choose columns, filter and aggregate - the real generated SQL is always visible and editable alongside it.',
      },
    ],
  },
  {
    label: '4. Bring in new data',
    steps: [
      {
        icon: ImportIcon,
        title: 'Import a file',
        body: 'Import accepts CSV, TSV, Excel, JSON, XML, fixed-width, and DBF files, with type inference and a preview before anything is written - into a new table or appended to an existing one.',
      },
    ],
  },
  {
    label: '5. Build & share a dashboard',
    steps: [
      {
        icon: DashboardIcon,
        title: 'Design with the ribbon',
        body: 'Open a dashboard and use the Charts / Controls / Shapes tabs to drop in tables, scorecards, bar/line/area charts (in every stacking and orientation), pie charts, and filter controls. Every widget re-runs its query against live data each time the dashboard loads.',
      },
      {
        icon: DashboardIcon,
        title: 'Blend data from multiple tables',
        body: 'Any widget can blend in a second table or saved query, left-joined on a shared key - so a chart can combine data that lives in two different tables without a manual SQL join.',
      },
      {
        icon: DashboardIcon,
        title: 'Share it, no sign-in required',
        body: 'Mark a dashboard Public from the Sharing menu and anyone with the link can view it live - filters and all - without an account. Public Dashboards lists every dashboard you have shared this way.',
      },
    ],
  },
]

/** Standalone documentation page at /how-to, linked from the landing page - a step-by-step tour of the
 * product grouped into the same order a new user would actually work through it (connect → understand →
 * query → import → build/share), reusing the landing page's own hand-drawn feature icons throughout. */
export default function HowToPage() {
  return (
    <div className="landing-page">
      <section className="landing-band landing-band-a howto-header">
        <div className="landing-container howto-header-row">
          <Link to="/" className="brand"><DbStudioLogo size={28} /></Link>
          <Link to="/login#sign-in" className="landing-hero-cta">Sign in →</Link>
        </div>
      </section>

      <section className="landing-band landing-band-a">
        <div className="landing-container landing-section-copy-center">
          <h1>How DB Studio works</h1>
          <p>A quick tour of the whole workflow, from connecting your first database to sharing a live dashboard.</p>
        </div>
      </section>

      {CHAPTERS.map((chapter, i) => (
        <section key={chapter.label} className={`landing-band ${i % 2 === 0 ? 'landing-band-b' : 'landing-band-a'}`}>
          <div className="landing-container">
            <h2 className="howto-chapter-title">{chapter.label}</h2>
            <div className="howto-steps">
              {chapter.steps.map((step) => {
                const Icon = step.icon
                return (
                  <div key={step.title} className="howto-step">
                    <span className="howto-step-icon"><Icon /></span>
                    <div>
                      <h3>{step.title}</h3>
                      <p>{step.body}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </section>
      ))}

      <section className="landing-band landing-band-a">
        <div className="landing-container landing-section-copy-center">
          <h2>Ready to try it?</h2>
          <p>Sign in to start connecting your own data, or browse a live example first.</p>
          <div className="howto-cta-row">
            <Link to="/login#sign-in" className="landing-hero-cta">Sign in ↗</Link>
            <Link to="/login#public-dashboards" className="landing-hero-cta">Browse public dashboards ↗</Link>
          </div>
        </div>
      </section>

      <footer className="landing-footer">
        <DbStudioLogo size={20} withWordmark={false} />
      </footer>
    </div>
  )
}
