import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { api } from '../api/client'
import type { PublicDashboardSummary } from '../api/types'
import DbStudioLogo from '../components/DbStudioLogo'
import FeatureShowcase from '../components/FeatureShowcase'
import PublicDashboardGallery from '../components/PublicDashboardGallery'
import PublicDashboardEmbed from '../components/PublicDashboardEmbed'
import ChartGalleryShowcase from '../components/ChartGalleryShowcase'
import { ConnectMockup, QueryBuilderMockup } from '../components/LandingMockups'

function SignInCard() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      await login(username, password)
      navigate('/connections')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className="login-card" id="sign-in" onSubmit={handleSubmit}>
      <h1>Sign in</h1>
      <label>
        Username
        <input value={username} onChange={(e) => setUsername(e.target.value)} autoFocus />
      </label>
      <label>
        Password
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      {error && <div className="error-text">{error}</div>}
      <button type="submit" disabled={submitting}>
        {submitting ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  )
}

/** The app's landing page at "/" (unauthenticated visitors land here) - full-bleed, alternating-band
 * sections in the spirit of code.visualstudio.com's homepage: a full-viewport hero, then big narrative
 * sections paired with a visual, then breadth grids, closing on a real, live public dashboard rather than
 * a static screenshot. Every <section> spans the full window width (its own background color/gradient);
 * a `.landing-container` inside caps the actual content at a readable max-width. */
export default function LoginPage() {
  const [featuredDashboardId, setFeaturedDashboardId] = useState<number | null>(null)
  const { hash } = useLocation()

  useEffect(() => {
    api.get('/public/dashboards').then((res) => {
      const list: PublicDashboardSummary[] = res.data
      if (list.length > 0) setFeaturedDashboardId(list[0].id)
    }).catch(() => {})
  }, [])

  // React Router doesn't auto-scroll to a #hash on a client-side route change (only on a full page load),
  // so a link like /how-to -> /#public-dashboards would otherwise land at the very top of this long page
  // instead of the section it promised. The short delay lets this page's own layout (sections below the
  // fold) settle first.
  useEffect(() => {
    if (!hash) return
    const id = hash.slice(1)
    const timer = setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 50)
    return () => clearTimeout(timer)
  }, [hash])

  return (
    <div className="landing-page">
      <section className="landing-hero-band">
        <div className="landing-container landing-hero">
          <div className="landing-hero-copy">
            <DbStudioLogo size={44} />
            <h1>Connect any database.<br />Build dashboards that stay live.</h1>
            <p>
              Query visually or in raw SQL, replicate a database locally, and drop the results straight
              into a dashboard that re-runs against real data every time it loads.
            </p>
            <div className="landing-hero-cta-row">
              <a className="landing-hero-cta" href="#sign-in">Sign in ↓</a>
              <Link className="landing-hero-cta" to="/how-to">How it works →</Link>
            </div>
          </div>
          <SignInCard />
        </div>
      </section>

      <section className="landing-band landing-band-a">
        <div className="landing-container landing-section">
          <div className="landing-section-copy">
            <h2>Connect any database, or spin up a local replica</h2>
            <p>PostgreSQL, MySQL, MSSQL, or the built-in local database — manage every connection from one place, and mirror any of them into an offline-safe local copy with one click.</p>
          </div>
          <ConnectMockup />
        </div>
      </section>

      <section className="landing-band landing-band-b">
        <div className="landing-container landing-section landing-section-reverse">
          <div className="landing-section-copy">
            <h2>Build queries visually, or drop into raw SQL</h2>
            <p>Joins, filters, aggregates, and blends — point and click, backed by real generated SQL you can inspect and edit at any time.</p>
          </div>
          <QueryBuilderMockup />
        </div>
      </section>

      <section className="landing-band landing-band-a">
        <div className="landing-container">
          <div className="landing-section-copy landing-section-copy-center">
            <h2>Every chart type you need, in one insert menu</h2>
            <p>Tables, scorecards, bar/line/area in every stacking and orientation, pie, scatter, and more — plus the filter controls that make a dashboard interactive.</p>
          </div>
          <ChartGalleryShowcase />
        </div>
      </section>

      {featuredDashboardId != null && (
        <section className="landing-band landing-band-b">
          <div className="landing-container">
            <div className="landing-section-copy landing-section-copy-center">
              <h2>See it live</h2>
              <p>A real public dashboard, fetching real data right now — no sign-in required.</p>
            </div>
            <PublicDashboardEmbed dashboardId={featuredDashboardId} />
          </div>
        </section>
      )}

      <section className="landing-band landing-band-a">
        <div className="landing-container">
          <FeatureShowcase />
        </div>
      </section>

      <section className="landing-band landing-band-b" id="public-dashboards">
        <div className="landing-container">
          <PublicDashboardGallery />
        </div>
      </section>

      <footer className="landing-footer">
        <DbStudioLogo size={20} withWordmark={false} />
      </footer>
    </div>
  )
}
