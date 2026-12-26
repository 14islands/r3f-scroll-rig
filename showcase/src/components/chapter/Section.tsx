import type { ReactNode } from 'react'
import s from './Chapter.module.css'

type Props = {
  index: string // "01.1"
  title: ReactNode
  api?: string[] // the rig API this section shows
  children?: ReactNode // the text column
  demo?: ReactNode // the specimen below
  id?: string
  className?: string
}

/** One specimen: an index, a title, the API it covers, a few sentences, then the live demo. */
export function Section({ index, title, api, children, demo, id, className }: Props) {
  return (
    <section id={id} className={[s.section, className].filter(Boolean).join(' ')}>
      <div className={`${s.sectionHead} grid`}>
        <p className={`${s.index} t-label`}>
          <span className="accent">{index}</span>
        </p>
        <h2 className={`${s.sectionTitle} t-h2`}>{title}</h2>
        <div className={s.sectionText}>
          {api && (
            <p className={`${s.api} t-label`}>
              {api.map((a) => (
                <code key={a}>{a}</code>
              ))}
            </p>
          )}
          <div className="t-body">{children}</div>
        </div>
      </div>
      {demo}
    </section>
  )
}
