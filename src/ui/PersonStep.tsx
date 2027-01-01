import { estimate, LIMITS, OPTIONAL, REQUIRED, type MeasureKey } from '../body/measurements'
import { useApp } from '../app/store'
import { cm } from '../i18n'
import { Choice, Length, useText } from './controls'
import { TONES } from './FittingRoom'
import type { Shirt } from './useShirt'

export function PersonStep({ shirt, tape, setTape }: { shirt: Shirt; tape: MeasureKey | null; setTape: (k: MeasureKey) => void }) {
  const { t, lang } = useText(), { setPerson } = useApp.getState(), { person, fit, m } = shirt
  const guess = estimate(person.figure, person.required)
  const field = (k: MeasureKey) => {
    const required = (REQUIRED as readonly string[]).includes(k), own = person.measured[k as keyof typeof person.measured], [min, max] = LIMITS[k]
    return (
      <Length key={k} label={t.measure[k]} value={required ? person.required[k as 'chest'] : own ?? guess[k as 'neck']} min={min} max={max}
        describe={!required && own === undefined ? t.person.estimated : undefined} onFocus={() => setTape(k)} hint={tape === k ? t.how[k] : undefined}
        invalid={() => t.person.range(cm(lang, min), cm(lang, max))}
        onChange={(v) => required ? setPerson({ required: { ...person.required, [k]: v } }) : setPerson({ measured: { ...person.measured, [k]: v } })}>
        {!required && own !== undefined && (
          <button type="button" className="link" onClick={() => { const rest = { ...person.measured }; delete rest[k as 'neck']; setPerson({ measured: rest }) }}>{t.person.useEstimate} ({cm(lang, guess[k as 'neck'])} {t.cm})</button>
        )}
      </Length>
    )
  }
  const missed = fit.body && JSON.stringify(fit.body.m) === JSON.stringify(m) ? (Object.entries(fit.body.body.missed) as [MeasureKey, number][]) : []
  return (
    <>
      <h1>{t.person.title}</h1>
      <div className="field">
        <label className="label" htmlFor="name">{t.person.name}</label>
        <input id="name" className="text" maxLength={60} autoComplete="off" value={person.name} onChange={(e) => setPerson({ name: e.target.value })} />
      </div>
      <Choice label={t.person.figure} value={person.figure} onChange={(figure) => setPerson({ figure })} options={[{ id: 'female', name: t.person.female }, { id: 'male', name: t.person.male }]} />
      <h2>{t.person.main}</h2>
      <p className="lead">{t.person.mainHint}</p>
      <div className="pair">{REQUIRED.map(field)}</div>
      {missed.length > 0 && <div className="note"><b>{t.person.missedTitle}</b>{missed.map(([k, d]) => <p key={k}>{t.person.missed(t.measure[k], cm(lang, m[k]), cm(lang, m[k] + d))}</p>)}</div>}
      <h2>{t.person.more}</h2>
      <p className="lead">{t.person.moreHint}</p>
      <div className="pair">{OPTIONAL.map(field)}</div>
      <div className="field" role="group" aria-label={t.person.tone}>
        <span className="label">{t.person.tone}</span>
        <div className="swatches">{TONES.map((c, i) => <button key={c} type="button" className="swatch" style={{ background: c }} aria-label={`${t.person.tone} ${i + 1}`} aria-pressed={(person.tone ?? 0) === i} onClick={() => setPerson({ tone: i })} />)}</div>
      </div>
      <p className="lead">{t.people.privacy}</p>
    </>
  )
}
