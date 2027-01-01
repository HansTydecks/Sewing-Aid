import { useEffect, useRef, useState } from 'react'
import type { MeasureKey } from '../body/measurements'
import { tapeLine } from '../body/solve'
import { useApp } from '../app/store'
import { cm, signed } from '../i18n'
import { Choice, useText } from './controls'
import { FIT_STOPS, GarmentView } from './garmentView'
import { Stage } from './stage'
import { entryOf } from '../garments/catalogue'
import type { Worn } from './useGarment'

export const TONES = ['#d9c3ae', '#f0d9c4', '#c99f7d', '#95694a', '#5b3e2e', '#c9cdca']
type Mode = 'fabric' | 'fit' | 'body'
type View = 'front' | 'side' | 'back'

/** Stitching reads as thread: a little lighter or darker than the cloth. */
function thread(hex: string) {
  const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), light = (v[0] * 3 + v[1] * 6 + v[2]) / 10
  return '#' + v.map((c) => Math.round(light > 120 ? c * 0.6 : c + (255 - c) * 0.45).toString(16).padStart(2, '0')).join('')
}

export function FittingRoom({ worn, tape }: { worn: Worn; tape: MeasureKey | null }) {
  const { t, lang } = useText(), step = useApp((s) => s.step), look = useApp((s) => s.look)
  const host = useRef<HTMLDivElement>(null), stage = useRef<Stage | null>(null), garment = useRef<GarmentView | null>(null)
  const [broken, setBroken] = useState(false), [modes, setModes] = useState<Record<string, Mode>>({ person: 'body', design: 'fabric' })
  const [view, setView] = useState<View>('front'), [whole, setWhole] = useState(true)
  const { fit, person, draft, m } = worn, mode = 'cups' in draft ? 'body' : modes[step] ?? 'fabric'

  useEffect(() => {
    try { stage.current = new Stage(host.current!); garment.current = new GarmentView(); stage.current.garment.add(garment.current.group) }
    catch { setBroken(true) }
    return () => { stage.current?.dispose(); stage.current = null }
  }, [])

  useEffect(() => { setWhole(step === 'person') }, [step])
  const low = draft.base === 'skirt'
  useEffect(() => { if (stage.current) stage.current.low = low; stage.current?.look(view, true, !whole) }, [view, whole, low])

  const colours = { backdrop: '', floor: '#1d7161', skin: TONES[person.tone ?? 0] ?? TONES[0], layer: '#46524e' }
  useEffect(() => {
    if (!stage.current || !fit.data || !fit.body) return
    stage.current.setBody(fit.body.body.positions, fit.data.vertices, fit.data.triangles, fit.body.layer, colours)
  }, [fit.body, fit.data, broken])
  useEffect(() => { stage.current?.setColors(colours) }, [person.tone])

  useEffect(() => {
    const s = stage.current, g = garment.current
    if (!s || !g) return
    s.garment.visible = mode !== 'body' && !!fit.garment
    if (fit.garment && mode !== 'body') g.update(fit.garment.draped, fit.garment.draft, { ...look, thread: thread(look.fabric) }, mode)
    s.draw()
  }, [fit.garment, mode, look, broken])

  useEffect(() => {
    const s = stage.current
    if (!s || !fit.data || !fit.body) return
    const on = step === 'person' && mode === 'body' ? tape : null
    s.showTape(on ? tapeLine(fit.data, fit.body.m.figure, fit.body.body, on) : null)
    if (on) { setView(on === 'backLength' || on === 'shoulder' ? 'back' : 'front'); setWhole(true) }
  }, [tape, fit.body, fit.data, mode, step])

  const facts = (low ? ['waist', 'hip'] as const : ['chest', 'waist', 'hip'] as const).map((k) => ({ k, v: (draft.finished as Record<string, number>)[k], body: m[k] }))
  const message = fit.failed === 'load' ? t.view.loadFailed : fit.failed === 'fit' ? t.view.fitFailed : broken ? t.view.noWebgl : null
  const gradient = `linear-gradient(90deg, ${FIT_STOPS.map((s) => `${s.color} ${((s.at + 1) / 2) * 100}%`).join(', ')})`

  return (
    <section className="room" aria-label={t.view.label}>
      <div ref={host} className="stage" role="img" aria-label={t.view.alt(person.name || t.people.unnamed, entryOf(draft.options.garment)[lang])} />
      <div className="over top" hidden={'cups' in draft}>
        <Choice hideLabel label={t.view.label} value={mode} onChange={(v) => setModes({ ...modes, [step]: v })}
          options={[{ id: 'fabric', name: t.view.fabric }, { id: 'fit', name: t.view.fit }, { id: 'body', name: t.view.body }]} />
      </div>
      <p className="busy" role="status">{fit.busy && !message && (fit.body ? (fit.garment ? t.view.updating : t.view.shirt_busy) : t.view.body_busy)}</p>
      {message && <p className="message">{message}</p>}
      <div className="over bottom">
        {mode === 'fit' && <div className="legend"><span>{t.view.loose}</span><i style={{ background: gradient }} /><span>{t.view.tight}</span></div>}
        {step === 'design' && <p className="facts">{facts.map(({ k, v, body }) => <span key={k}>{t.pattern.size[k]} {cm(lang, body, 0)} → <b>{cm(lang, v, 0)} {t.cm}</b> ({signed(lang, Math.round((v - body) / 10) * 10)})</span>)}</p>}
        <div className="turns">
          <Choice hideLabel label={t.view.drag} value={view} onChange={(v) => { setView(v); stage.current?.look(v, true, !whole) }}
            options={[{ id: 'front', name: t.view.front }, { id: 'side', name: t.view.side }, { id: 'back', name: t.view.back }]} />
          <button type="button" className="chip" onClick={() => setWhole(!whole)}>{whole ? t.view.closer : t.view.whole}</button>
        </div>
      </div>
    </section>
  )
}
