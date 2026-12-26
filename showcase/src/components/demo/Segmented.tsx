import s from '../chapter/Chapter.module.css'

type Props<T extends string | number> = {
  options: readonly T[]
  value: T
  onChange: (value: T) => void
  format?: (value: T) => string
  label?: string
}

export function Segmented<T extends string | number>({ options, value, onChange, format, label }: Props<T>) {
  return (
    <div className={`${s.controls} t-label`} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={String(o)} className={s.control} aria-pressed={o === value} onClick={() => onChange(o)}>
          {format ? format(o) : String(o)}
        </button>
      ))}
    </div>
  )
}

export function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button className={`${s.control} t-label`} aria-pressed={on} onClick={() => onChange(!on)}>
      {label}: {on ? 'true' : 'false'}
    </button>
  )
}
