import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useApp } from '../app/store'
import { cm, dicts } from '../i18n'

export const useText = () => { const lang = useApp((s) => s.lang); return { lang, t: dicts[lang] } }

/** Reads "92,5" and "92.5" alike. */
export const parseNumber = (s: string): number | null => {
  const v = Number(s.trim().replace(',', '.'))
  return s.trim() && Number.isFinite(v) ? v : null
}

export function Choice<T extends string>({ label, value, options, onChange, disabled, hideLabel }: {
  label: string; value: T; options: { id: T; name: string }[]; onChange: (v: T) => void; disabled?: T[]; hideLabel?: boolean
}) {
  const id = useId()
  return (
    <div className="field" role="radiogroup" aria-labelledby={id}>
      <span id={id} className={hideLabel ? 'hidden' : 'label'}>{label}</span>
      <div className="choice">
        {options.map((o) => (
          <label key={o.id}>
            <input type="radio" name={id} checked={value === o.id} disabled={disabled?.includes(o.id)} onChange={() => onChange(o.id)} />
            <span>{o.name}</span>
          </label>
        ))}
      </div>
    </div>
  )
}

/** A length in mm, typed in cm, with a smaller and a larger button. Holds the typed text until it is a usable number. */
export function Length({ label, hint, value, min, max, step = 5, unit, plus, onChange, onFocus, describe, children, invalid }: {
  label: string; hint?: string; value: number; min: number; max: number; step?: number; unit?: 'cm' | 'mm' | '%' | ''; plus?: boolean
  onChange: (mm: number) => void; onFocus?: () => void; describe?: string; children?: ReactNode; invalid?: (v: number) => string | null
}) {
  const { lang, t } = useText(), id = useId(), u = unit ?? 'cm', k = u === 'cm' ? 10 : 1
  const shown = (plus && value > 0 ? '+' : '') + (u === 'cm' ? cm(lang, value) : cm(lang, value * 10))
  const [draft, setDraft] = useState<string | null>(null), [note, setNote] = useState<string | null>(null)
  const held = useRef(0)
  const commit = (s: string, final: boolean) => {
    const v = parseNumber(s.replace('+', ''))
    if (v === null) { if (final) { setDraft(null); setNote(null) } return }
    const mm = Math.round(v * k * 10) / 10, bad = invalid?.(mm) ?? null
    if (mm >= min - 0.01 && mm <= max + 0.01) { setNote(null); onChange(mm); if (final) setDraft(null) }
    else if (final) { setNote(bad); if (!bad) { onChange(Math.min(max, Math.max(min, mm))); setDraft(null) } }
  }
  const nudge = (d: number) => { setDraft(null); setNote(null); onChange(Math.min(max, Math.max(min, Math.round((value + d) / step) * step))) }
  useEffect(() => () => clearInterval(held.current), [])
  return (
    <div className="field" onFocus={onFocus}>
      <label className="label" htmlFor={id}>{label}{describe && <em>{describe}</em>}</label>
      <div className={note ? 'stepper bad' : 'stepper'}>
        <button type="button" aria-label={`${label} −`} disabled={value <= min + 0.01} onClick={() => nudge(-step)}>−</button>
        <input id={id} inputMode="decimal" autoComplete="off" value={draft ?? shown} aria-invalid={!!note} aria-describedby={hint || note ? id + 'h' : undefined}
          onFocus={(e) => e.target.select()} onChange={(e) => { setDraft(e.target.value); commit(e.target.value, false) }} onBlur={(e) => draft !== null && commit(e.target.value, true)}
          onKeyDown={(e) => { if (e.key === 'Enter') commit(e.currentTarget.value, true); if (e.key === 'ArrowUp') { e.preventDefault(); nudge(step) } if (e.key === 'ArrowDown') { e.preventDefault(); nudge(-step) } }} />
        <span className="unit">{u === 'cm' ? t.cm : u === 'mm' ? t.mm : u}</span>
        <button type="button" aria-label={`${label} +`} disabled={value >= max - 0.01} onClick={() => nudge(step)}>+</button>
      </div>
      {(note || hint) && <p id={id + 'h'} className={note ? 'hint bad' : 'hint'}>{note ?? hint}</p>}
      {children}
    </div>
  )
}

export const FABRICS = ['#e9544a', '#f4efe3', '#1d2430', '#2f5fa8', '#8fb9d6', '#f2c230', '#7a2f4e', '#6f8f5b', '#c9a27e', '#b9bec1']
export function Colour({ label, value, onChange, presets = FABRICS, same }: { label: string; value: string; onChange: (v: string) => void; presets?: string[]; same?: { name: string; on: boolean; set: () => void } }) {
  const id = useId()
  return (
    <div className="field" role="group" aria-labelledby={id}>
      <span id={id} className="label">{label}</span>
      <div className="swatches">
        {same && <button type="button" className={same.on ? 'chip on' : 'chip'} aria-pressed={same.on} onClick={same.set}>{same.name}</button>}
        {presets.map((c) => <button key={c} type="button" className="swatch" style={{ background: c }} aria-label={`${label} ${c}`} aria-pressed={!same?.on && c === value} onClick={() => onChange(c)} />)}
        <label className="swatch own" style={{ background: value }} title={label}><input type="color" value={value} aria-label={label} onChange={(e) => onChange(e.target.value)} /></label>
      </div>
    </div>
  )
}

export function Group({ title, children, open }: { title: string; children: ReactNode; open?: boolean }) {
  return <details className="group" open={open}><summary>{title}</summary><div>{children}</div></details>
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), { t } = useText()
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal() }, [])
  return (
    <dialog ref={ref} className={wide ? 'wide' : ''} aria-label={title} onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current!.close() }}>
      <div className="sheet">
        <header><h2>{title}</h2><button type="button" className="icon" aria-label={t.close} onClick={() => ref.current!.close()}>×</button></header>
        {children}
      </div>
    </dialog>
  )
}
