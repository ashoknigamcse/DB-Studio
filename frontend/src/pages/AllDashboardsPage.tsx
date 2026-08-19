import DashboardsOverview from '../components/DashboardsOverview'

/** Every dashboard across every connection, public and private alike - unlike the plain "Dashboards" page
 * (which only shows the currently-selected connection's own dashboards). */
export default function AllDashboardsPage() {
  return (
    <div className="schema-page-wrap">
      <h2>All Dashboards</h2>
      <DashboardsOverview publicOnly={false} />
    </div>
  )
}
