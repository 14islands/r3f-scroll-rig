import { Page } from '../components/chapter/Page'
import { WordStage } from '../components/WordStage'
import { lostWord } from '../data/chapters'
import { Link } from '../router/Link'
import c from '../components/chapter/Chapter.module.css'

export function NotFoundPage() {
  return (
    <Page>
      <WordStage
        word={lostWord}
        title="Page not found"
        captions={['404', 'Keep going, it turns']}
        theme="light"
        printed
      >
        <p className={`${c.kicker} t-label`}>
          <span className="accent">404</span> <span>{window.location.pathname}</span>
        </p>
        <p className={`${c.summary} t-h3`}>
          Nothing tracks this address.{' '}
          <Link to="/" className="link">
            Back to the index
          </Link>
        </p>
      </WordStage>
    </Page>
  )
}
