import DashboardsOverview from '../components/DashboardsOverview'

/** Every dashboard across every connection that's currently set to Public visibility - an authenticated
 * "what am I exposing publicly right now" audit view, distinct from the unauthenticated gallery shown on
 * the login page (that one only lists them; this one is where you actually manage them). */
export default function PublicDashboardsListPage() {
  return (
    <div className="schema-page-wrap">
      <h2>Public Dashboards</h2>
      <DashboardsOverview publicOnly />
    </div>
  )
}
