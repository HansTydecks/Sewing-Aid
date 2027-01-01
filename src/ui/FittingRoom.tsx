import {draftLingerie} from '../garments/lingerie/draft'
import { Model } from './Lingerie'
import { useEffect, useRef, useState } from 'react'
import { Box3 } from 'three'
import type { MeasureKey } from '../body/measurements'
import { tapeLine } from '../body/solve'
import { useApp } from '../app/store'
import { cm, signed } from '../i18n'
import { Choice, useText } from './controls'
import { BodyShape } from './bodyShape'
import { FIT_STOPS, GarmentView } from './garmentView'
import { MOVES, type Move } from '../body/moves'
import { bodyOf } from './bones'
import { beltsOf } from './kitView'
import { loadRig, type Rig } from '../body/rig'
import { Stage } from './stage'
import { entryOf } from '../garments/catalogue'
import type { Worn } from './useGarment'

/** Shapes that are worn over the hair. */
const OVER_HAIR = new Set(['dome', 'flatcap', 'brim', 'beret', 'puff', 'pill', 'beanie', 'cone', 'bonnet', 'turban', 'scarf', 'balaclava', 'drape', 'hood', 'veil', 'mortar'])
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
  const rig = useRef<Rig | null>(null), bound = useRef<object | null>(null), flat = useRef<Float32Array | null>(null)
  const [broken, setBroken] = useState(false), [modes, setModes] = useState<Record<string, Mode>>({ person: 'body', design: 'fabric' })
  const [pose, setPose] = useState<Move>('measure'), [playing, setPlaying] = useState(true), [slow, setSlow] = useState(false), [waiting, setWaiting] = useState(false), [bust, setBust] = useState(false)
  const [view, setView] = useState<View>('front'), [whole, setWhole] = useState(true)
  const { fit, person, draft, m } = worn, wanted = 'cups' in draft ? 'body' : modes[step] ?? 'fabric', own = draft.base === 'kit' && step !== 'person' ? draft.scene : null, mode: Mode = own && ((wanted === 'body' && (own.alone || own.focus === 'object')) || (wanted === 'fit' && !own.drapes.length)) ? 'fabric' : wanted
  const lingerie = 'cups' in draft ? draft : undefined
  const [solo,setSolo]=useState(false)
  const lower = !!lingerie && !lingerie.cups

  useEffect(() => {
    try { stage.current = new Stage(host.current!); garment.current = new GarmentView(); stage.current.garment.add(garment.current.group); stage.current.onWaiting = setWaiting }
    catch { setBroken(true) }
    return () => { stage.current?.dispose(); stage.current = null }
  }, [])

  useEffect(() => { setWhole(step === 'person'); setBust(false) }, [step])
  const low = draft.base === 'skirt', kit = draft.base === 'kit' ? draft : null, draped = !kit || kit.scene.drapes.length > 0
  // Underwear, swimwear and children's clothes are shown on their own, never on a figure.
  const shown = fit.garment?.draft.base === 'kit' ? fit.garment.draft : null, alone = step !== 'person' && !!shown && (!!shown.scene.alone || shown.scene.focus === 'object')
  useEffect(() => { if (stage.current) stage.current.low = low; stage.current?.setFigure(m.height, lower, !!lingerie && !!look.lace?.pair); const c = fit.body?.body.levels; if (stage.current) stage.current.close = bust && !alone && c ? { from: c.waist / 1000 - 0.1, to: c.nape / 1000 - 0.02 } : null; stage.current?.look(view, true, !whole || alone) }, [view, whole, low, alone, lower, m.height, step, bust, fit.body, look.lace?.pair, lingerie?.cups])

  useEffect(() => {
    const a=stage.current?.appearance
    if (!a || !fit.data || !fit.body) return
    const figure=fit.body.m.figure
    const { data, body } = fit
    loadRig(import.meta.env.BASE_URL, data).then((r) => { rig.current = r; if (bound.current !== body) { bound.current = body; stage.current?.motion.bind(data, r, body.body) } return a.update(data, body.body, { ...person, figure }, r) }).catch(() => setBroken(true))
  }, [fit.body,fit.data,person.hair,person.hairColour])
  const hidden = step !== 'person' && mode !== 'body' && !!shown && (shown.options.collar === 'hood' || (!!shown.scene.form && OVER_HAIR.has(shown.scene.form.name)))
  useEffect(() => { stage.current?.appearance.cover(hidden) }, [hidden])
  useEffect(() => { stage.current?.appearance.tone(person.tone) },[person.tone])
  useEffect(() => {
    const style=lingerie?.cups?(lingerie.options.garment==='Bra'?'Briefs':'Panties'):(lingerie?.options.garment==='Briefs'?'Bra':'Bralette')
    const visible=step==='design'?lingerie:undefined
    const partner=visible&&look.lace?.pair?draftLingerie(m,style,person.lingerie?.[style]):undefined
    stage.current?.appearance.dress(visible, look, fit.body?.m.figure ?? person.figure,partner)
  },[step,lingerie,look,fit.body,person.figure,m,person.lingerie])

  useEffect(() => {
    const s = stage.current, g = garment.current
    if (!s || !g) return
    s.garment.visible = mode !== 'body' && !!fit.garment
    const draped = fit.garment?.draped
    if (fit.garment && mode !== 'body') g.update(draped!, fit.garment.draft, { ...look, thread: thread(look.fabric) }, mode, fit.data && fit.body ? new BodyShape(fit.data, draped?.form ?? fit.body.body.positions) : undefined)
    const on = mode !== 'body' ? fit.garment : null
    s.motion.dress(on ? g.wear : null, on?.draft.base === 'kit' ? beltsOf(on.draft) : [])
    const box = shown && mode !== 'body' ? new Box3().setFromObject(g.group, true) : null, small = !!box && box.max.y - box.min.y < 0.6
    // Of a pair of gloves one hand is enough.
    if (box && shown?.scene.focus === 'hands' && box.max.x > 0.3) box.min.x = Math.max(box.min.x, box.max.x - (box.max.y - box.min.y) - 0.08)
    const { data, body } = fit
    s.onMoment = (M, cloth) => { if (data && body && rig.current) g.move(cloth, M, data, flat.current ??= bodyOf(data, body.body), rig.current) }
    flat.current = null
    s.motion.again()
    s.showBody(!alone || mode === 'body', !alone || !small)
    if (s.frame(box && !box.isEmpty() ? box : null)) s.look(view, false, !whole || alone)
    s.draw()
  }, [fit.garment, fit.data, fit.body, mode, look, broken, alone])

  useEffect(() => {
    const s = stage.current
    if (!s || !fit.data || !fit.body) return
    const on = step === 'person' && mode === 'body' ? tape : null
    s.showTape(on ? tapeLine(fit.data, fit.body.m.figure, fit.body.body, on) : null)
    if (on) { setView(on === 'backLength' || on === 'shoulder' ? 'back' : 'front'); setWhole(true) }
  }, [tape, fit.body, fit.data, mode, step])

  // Underwear is shown in a quiet stance only.
  const canPose = !alone && (step === 'person' || step === 'design') && !(step === 'design' && lingerie && solo), moves = step === 'design' && lingerie ? MOVES.slice(0, 2) : MOVES, move = canPose && moves.includes(pose) ? pose : 'measure'
  useEffect(()=>{
    const s=stage.current
    if(!s)return
    s.motion.playing = playing || move === 'measure'; s.motion.slow = slow
    s.motion.go(move)
  }, [move, playing, slow, broken])
  const size = kit ? kit.wearer : m, facts = (low ? ['waist', 'hip'] as const : ['chest', 'waist', 'hip'] as const).map((k) => ({ k, v: (draft.finished as Record<string, number>)[k], body: size[k] })).filter((f) => f.v > 0)
  const message = fit.failed === 'load' ? t.view.loadFailed : fit.failed === 'fit' ? t.view.fitFailed : broken ? t.view.noWebgl : null
  const gradient = `linear-gradient(90deg, ${FIT_STOPS.map((s) => `${s.color} ${((s.at + 1) / 2) * 100}%`).join(', ')})`

  return (
    <>
    {lingerie && step==='design' && (solo||broken) && <div className="keep"><Model d={lingerie} />{!broken && <button className="chip onBody" onClick={()=>setSolo(false)}>{lang==='de'?'Am Körper':'On person'}</button>}</div>}
    <section className={move === 'measure' ? 'room' : 'room moving'} aria-label={t.view.label} hidden={!!lingerie && step==='design' && (solo||broken)}>
      {lingerie && step==='design' && <div className="over top"><button type="button" className="chip" onClick={()=>setSolo(true)}>{lang==='de'?'Einzeln ansehen':'View garment alone'}</button></div>}
      <div ref={host} className="stage" role="img" aria-label={t.view.alt(person.name || t.people.unnamed, entryOf(draft.options.garment)[lang])} />
      <div className="over top" hidden={'cups' in draft}>
        <Choice hideLabel label={t.view.label} value={mode} onChange={(v) => setModes({ ...modes, [step]: v })}
          options={[{ id: 'fabric' as Mode, name: t.view.fabric }, { id: 'fit' as Mode, name: t.view.fit }, { id: 'body' as Mode, name: t.view.body }].filter((x) => step === 'person' || x.id === 'fabric' || (x.id === 'fit' ? draped : !kit?.scene.alone && kit?.scene.focus !== 'object'))} />
      </div>
      <p className="busy" role="status">{waiting && !fit.busy && !message ? (lang === 'de' ? 'Stoff wird beweglich gemacht …' : 'Getting the cloth ready to move …') : fit.busy && !message && (fit.body ? (fit.garment ? t.view.updating : t.view.shirt_busy) : t.view.body_busy)}</p>
      {message && <p className="message">{message}</p>}
      <div className="over bottom">
        {mode === 'fit' && <div className="legend"><span>{t.view.loose}</span><i style={{ background: gradient }} /><span>{t.view.tight}</span></div>}
        {step==='design' && lingerie && <p className="facts">{lang==='de'?'Stilvorschau · keine Passformsimulation':'Style preview · fit is not simulated'}</p>}
        {step === 'design' && !lingerie && facts.length > 0 && <p className="facts">{facts.map(({ k, v, body }) => <span key={k}>{t.pattern.size[k]} {cm(lang, body, 0)} → <b>{cm(lang, v, 0)} {t.cm}</b> ({signed(lang, Math.round((v - body) / 10) * 10)})</span>)}</p>}
        <div className="turns">
          {canPose && <select className="chip pose" value={move} aria-label={lang === 'de' ? 'Bewegung' : 'Movement'} onChange={(e) => { setPose(e.target.value as Move); setPlaying(true) }}>
            {moves.map((id, i) => <option key={id} value={id}>{(lang === 'de' ? ['Messpose', 'Stehen', 'Gehen', 'Drehen', 'Drehen und beugen', 'Arme heben'] : ['Measuring pose', 'Stand', 'Walk', 'Turn', 'Twist and lean', 'Raise arms'])[i]}</option>)}
          </select>}
          {canPose && move !== 'measure' && <>
            <button type="button" className="chip" onClick={() => setPlaying(!playing)}>{playing ? (lang === 'de' ? 'Anhalten' : 'Pause') : lang === 'de' ? 'Weiter' : 'Play'}</button>
            <button type="button" className="chip" aria-pressed={slow} onClick={() => setSlow(!slow)}>{lang === 'de' ? 'Zeitlupe' : 'Slow motion'}</button>
          </>}
          <Choice hideLabel label={t.view.drag} value={view} onChange={(v) => { setView(v); stage.current?.look(v, true, !whole || alone) }}
            options={[{ id: 'front', name: t.view.front }, { id: 'side', name: t.view.side }, { id: 'back', name: t.view.back }]} />
          {!alone && <button type="button" className="chip" onClick={() => { setWhole(!whole && !bust); setBust(false) }}>{whole && !bust ? t.view.closer : t.view.whole}</button>}
          {!alone && <button type="button" className="chip" aria-pressed={bust} onClick={() => setBust(!bust)}>{lang === 'de' ? 'Brust und Taille' : 'Bust and waist'}</button>}
        </div>
      </div>
    </section>
    </>
  )
}
