import type { Chapter } from '../../data/chapters'
import { images } from '../../data/images'
import { ChapterSlot } from '../ChapterSlot'
import { Lines } from './Lines'
import s from './Chapter.module.css'

/** The opening of a chapter page. Its image is the persistent chapter mesh, in the "hero" role. */
export function ChapterHero({ chapter }: { chapter: Chapter }) {
  const credit = images[chapter.image].credit
  return (
    <header className={`${s.hero} grid`}>
      <p className={`${s.heroKicker} t-label`}>
        <Lines>
          <span>
            <span className="accent">Chapter {chapter.number}</span> <span className="fg-3">/ 06</span>
          </span>
          <span className="fg-3">{chapter.kicker}</span>
        </Lines>
      </p>
      <h1 className={`${s.heroTitle} t-display`}>
        <Lines start={1}>{chapter.title}</Lines>
      </h1>
      <div className={s.heroText}>
        <p className="t-lead">
          <Lines start={3}>{chapter.summary}</Lines>
        </p>
        <ul className={`${s.features} t-label`}>
          {chapter.features.map((f, i) => (
            <li key={f} style={{ ['--i' as string]: i }}>
              <span className="fg-3">{String(i + 1).padStart(2, '0')}</span>
              <span>{f}</span>
            </li>
          ))}
        </ul>
      </div>
      <figure className={s.heroImage}>
        <ChapterSlot chapter={chapter} role="hero" ratio={16 / 10} sizes="(max-width: 800px) 100vw, 66vw" />
        <figcaption className={`${s.caption} t-label`}>
          <span>Persistent mesh · id="chapter:{chapter.path}"</span>
          <span className="fg-3">Photo {credit}</span>
        </figcaption>
      </figure>
    </header>
  )
}
