/** Hand-built CSS/HTML "screenshot" panels for the landing page's flagship feature sections - stylized
 * illustrations of the real screens (Connections/Sync, Query Builder) rather than actual captured
 * screenshots, matching the app's existing hand-drawn-icon visual language (chartIcons.tsx, FeatureShowcase)
 * instead of depending on an image pipeline. */

/** "Connect any database, or spin up a local replica" - a connections list plus a sync arrow into a local
 * replica card, echoing the real Connections + Sync pages. */
export function ConnectMockup() {
  return (
    <div className="landing-mockup landing-mockup-connect">
      <div className="landing-mockup-titlebar">
        <span className="landing-mockup-dot" /><span className="landing-mockup-dot" /><span className="landing-mockup-dot" />
        <span className="landing-mockup-titlebar-label">Connections</span>
      </div>
      <div className="landing-mockup-body">
        <div className="landing-mockup-conn-list">
          <div className="landing-mockup-conn-row">
            <span className="landing-mockup-conn-icon landing-mockup-conn-icon-pg">Pg</span>
            <span>orders-prod</span>
            <span className="landing-mockup-conn-badge">PostgreSQL</span>
          </div>
          <div className="landing-mockup-conn-row">
            <span className="landing-mockup-conn-icon landing-mockup-conn-icon-my">My</span>
            <span>analytics</span>
            <span className="landing-mockup-conn-badge">MySQL</span>
          </div>
          <div className="landing-mockup-conn-row">
            <span className="landing-mockup-conn-icon landing-mockup-conn-icon-ms">Ms</span>
            <span>inventory</span>
            <span className="landing-mockup-conn-badge">MSSQL</span>
          </div>
        </div>
        <div className="landing-mockup-sync-arrow">⇩ Sync</div>
        <div className="landing-mockup-local-replica">
          <span className="landing-mockup-local-icon">💾</span>
          <div>
            <div className="landing-mockup-local-title">Local Database</div>
            <div className="landing-mockup-local-sub">Offline-safe replica, always in sync</div>
          </div>
        </div>
      </div>
    </div>
  )
}

/** "Build queries visually, or drop into raw SQL" - a table-picker + join canvas next to the generated SQL
 * it produces, echoing the real Query Builder page. */
export function QueryBuilderMockup() {
  return (
    <div className="landing-mockup landing-mockup-qb">
      <div className="landing-mockup-titlebar">
        <span className="landing-mockup-dot" /><span className="landing-mockup-dot" /><span className="landing-mockup-dot" />
        <span className="landing-mockup-titlebar-label">Query Builder</span>
      </div>
      <div className="landing-mockup-body landing-mockup-qb-body">
        <div className="landing-mockup-qb-canvas">
          <div className="landing-mockup-qb-table">
            <div className="landing-mockup-qb-table-title">students</div>
            <div className="landing-mockup-qb-table-col">studentid</div>
            <div className="landing-mockup-qb-table-col">firstname</div>
            <div className="landing-mockup-qb-table-col">courseid</div>
          </div>
          <div className="landing-mockup-qb-join">⟷ JOIN</div>
          <div className="landing-mockup-qb-table">
            <div className="landing-mockup-qb-table-title">courses</div>
            <div className="landing-mockup-qb-table-col">courseid</div>
            <div className="landing-mockup-qb-table-col">coursename</div>
          </div>
        </div>
        <div className="landing-mockup-qb-sql">
          <div><span className="landing-mockup-sql-kw">SELECT</span> s.firstname, c.coursename</div>
          <div><span className="landing-mockup-sql-kw">FROM</span> students s</div>
          <div><span className="landing-mockup-sql-kw">JOIN</span> courses c <span className="landing-mockup-sql-kw">ON</span> s.courseid = c.courseid</div>
          <div><span className="landing-mockup-sql-kw">WHERE</span> c.department = 'Design'</div>
        </div>
      </div>
    </div>
  )
}
