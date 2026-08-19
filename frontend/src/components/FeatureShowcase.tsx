import { useEffect, useState } from 'react'

const BLUE = '#5b9bf7'
const ORANGE = '#f7a35b'

interface Slide {
  title: string
  description: string
  icon: () => React.ReactElement
}

function Icon({ children }: { children: React.ReactNode }) {
  return (
    <svg width="88" height="88" viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg">
      {children}
    </svg>
  )
}

const ConnectIcon = () => (
  <Icon>
    <ellipse cx="24" cy="24" rx="16" ry="8" stroke={BLUE} strokeWidth="3" fill="none" />
    <path d="M8 24 V48 C8 52.4 15.2 56 24 56 C32.8 56 40 52.4 40 48 V24" stroke={BLUE} strokeWidth="3" fill="none" />
    <path d="M8 36 C8 40.4 15.2 44 24 44 C32.8 44 40 40.4 40 36" stroke={BLUE} strokeWidth="3" fill="none" />
    <circle cx="72" cy="70" r="14" fill={ORANGE} opacity="0.9" />
    <path d="M40 48 Q56 48 66 62" stroke={ORANGE} strokeWidth="3" fill="none" strokeDasharray="2 6" strokeLinecap="round" />
  </Icon>
)

const SqlIcon = () => (
  <Icon>
    <rect x="12" y="14" width="72" height="56" rx="4" stroke={BLUE} strokeWidth="3" fill="none" />
    <line x1="12" y1="28" x2="84" y2="28" stroke={BLUE} strokeWidth="3" />
    <circle cx="20" cy="21" r="2" fill={ORANGE} />
    <circle cx="27" cy="21" r="2" fill={ORANGE} />
    <text x="20" y="44" fontSize="10" fontFamily="monospace" fill={ORANGE}>SELECT *</text>
    <text x="20" y="58" fontSize="10" fontFamily="monospace" fill={BLUE}>FROM users</text>
  </Icon>
)

const QueryBuilderIcon = () => (
  <Icon>
    <rect x="10" y="16" width="30" height="18" rx="3" stroke={BLUE} strokeWidth="3" fill="none" />
    <rect x="10" y="62" width="30" height="18" rx="3" stroke={BLUE} strokeWidth="3" fill="none" />
    <rect x="56" y="39" width="30" height="18" rx="3" fill={ORANGE} />
    <path d="M40 25 H48 V48 H56" stroke={BLUE} strokeWidth="3" fill="none" />
    <path d="M40 71 H48 V48" stroke={BLUE} strokeWidth="3" fill="none" />
  </Icon>
)

const ErDiagramIcon = () => (
  <Icon>
    <rect x="8" y="10" width="34" height="26" rx="3" stroke={BLUE} strokeWidth="3" fill="none" />
    <rect x="54" y="10" width="34" height="26" rx="3" stroke={ORANGE} strokeWidth="3" fill="none" />
    <rect x="30" y="58" width="34" height="26" rx="3" stroke={BLUE} strokeWidth="3" fill="none" />
    <path d="M42 23 H54" stroke="#8a93a3" strokeWidth="2.5" />
    <path d="M25 36 V50 Q25 58 33 58" stroke="#8a93a3" strokeWidth="2.5" fill="none" />
    <path d="M71 36 V50 Q71 58 63 58" stroke="#8a93a3" strokeWidth="2.5" fill="none" />
  </Icon>
)

const DashboardIcon = () => (
  <Icon>
    <rect x="8" y="10" width="36" height="24" rx="3" fill={BLUE} opacity="0.85" />
    <rect x="52" y="10" width="36" height="50" rx="3" stroke={ORANGE} strokeWidth="3" fill="none" />
    <rect x="8" y="42" width="36" height="34" rx="3" stroke={BLUE} strokeWidth="3" fill="none" />
    <polyline points="60,50 68,38 76,44 84,26" stroke={ORANGE} strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    <rect x="14" y="54" width="6" height="14" fill={BLUE} />
    <rect x="24" y="48" width="6" height="20" fill={BLUE} />
    <rect x="34" y="58" width="6" height="10" fill={BLUE} />
  </Icon>
)

const ImportIcon = () => (
  <Icon>
    <path d="M20 14 H60 L76 30 V82 H20 Z" stroke={BLUE} strokeWidth="3" fill="none" strokeLinejoin="round" />
    <path d="M60 14 V30 H76" stroke={BLUE} strokeWidth="3" fill="none" strokeLinejoin="round" />
    <path d="M48 44 V68" stroke={ORANGE} strokeWidth="3.5" strokeLinecap="round" />
    <path d="M37 57 L48 68 L59 57" stroke={ORANGE} strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </Icon>
)

const SyncIcon = () => (
  <Icon>
    <path d="M20 32 A28 28 0 0 1 76 24" stroke={BLUE} strokeWidth="3.5" fill="none" strokeLinecap="round" />
    <path d="M76 24 V10 M76 24 H62" stroke={BLUE} strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M76 62 A28 28 0 0 1 20 70" stroke={ORANGE} strokeWidth="3.5" fill="none" strokeLinecap="round" />
    <path d="M20 70 V84 M20 70 H34" stroke={ORANGE} strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </Icon>
)

// Exported so HowToPage can build richer step-by-step guide cards reusing the same hand-drawn icons
// instead of duplicating them - these are the "what DB Studio can do" glyphs, HowToPage adds the "how".
export { ConnectIcon, SyncIcon, SqlIcon, QueryBuilderIcon, ErDiagramIcon, ImportIcon, DashboardIcon }

const SLIDES: Slide[] = [
  { title: 'Connect any database', icon: ConnectIcon, description: 'PostgreSQL, MySQL, MSSQL, or the built-in local database — manage every connection from one place.' },
  { title: 'Write SQL, or skip it', icon: SqlIcon, description: 'A full SQL editor with autocomplete, or build queries visually and let DB Studio write the SQL for you.' },
  { title: 'Visual query builder', icon: QueryBuilderIcon, description: 'Joins, filters, aggregates, and blends — point and click, backed by real generated SQL you can inspect.' },
  { title: 'ER diagrams, automatically', icon: ErDiagramIcon, description: 'Every foreign key in your schema, laid out and connected for you — no modeling required.' },
  { title: 'Live dashboards', icon: DashboardIcon, description: 'Drag-and-drop charts, tables, and filters that re-run against real data every time they load.' },
  { title: 'Import from anywhere', icon: ImportIcon, description: 'CSV, Excel, JSON, XML, fixed-width, DBF — bring data in with type inference built in.' },
  { title: 'Keep databases in sync', icon: SyncIcon, description: 'Mirror tables between connections and track every sync job in one dashboard.' },
]

const SLIDE_INTERVAL_MS = 4500

/** Auto-rotating feature carousel for the login page's left panel - pure CSS/SVG, no external assets. */
export default function FeatureShowcase() {
  const [index, setIndex] = useState(0)

  useEffect(() => {
    const id = setInterval(() => setIndex((i) => (i + 1) % SLIDES.length), SLIDE_INTERVAL_MS)
    return () => clearInterval(id)
  }, [])

  const slide = SLIDES[index]
  const SlideIcon = slide.icon

  return (
    <div className="feature-showcase">
      <div className="feature-showcase-slide" key={index}>
        <div className="feature-showcase-icon">
          <SlideIcon />
        </div>
        <h2>{slide.title}</h2>
        <p>{slide.description}</p>
      </div>
      <div className="feature-showcase-dots">
        {SLIDES.map((s, i) => (
          <button
            key={s.title}
            type="button"
            className={i === index ? 'active' : ''}
            aria-label={`Show slide ${i + 1}`}
            onClick={() => setIndex(i)}
          />
        ))}
      </div>
    </div>
  )
}
