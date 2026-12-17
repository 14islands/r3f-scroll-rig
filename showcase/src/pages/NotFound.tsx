import { Page } from '../components/chapter/Page'
import { Link } from '../router/Link'

export function NotFoundPage() {
  return (
    <Page>
      <section className="grid" style={{ minHeight: '100vh', alignContent: 'center' }}>
        <p className="t-label accent" style={{ gridColumn: '1 / span 2' }}>
          404
        </p>
        <h1 className="t-h1" style={{ gridColumn: '3 / -1' }}>
          Nothing tracks this URL.
        </h1>
        <p className="t-body" style={{ gridColumn: '3 / -1', marginTop: 32 }}>
          <Link to="/" style={{ borderBottom: '1px solid currentColor' }}>
            Back to the index
          </Link>
        </p>
      </section>
    </Page>
  )
}
