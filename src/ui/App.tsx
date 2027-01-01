import { Model } from './Lingerie'
import { useEffect, useRef, useState } from 'react'
import type { MeasureKey } from '../body/measurements'
import { STEPS, useApp, type Step } from '../app/store'
import { Choice, useText } from './controls'
import { FittingRoom } from './FittingRoom'
import { PatternPanel, PatternSheet, type Focus } from './PatternStep'
import { People } from './People'
import { PersonStep } from './PersonStep'
import { Guide, SewPanel } from './SewStep'
import { ShirtStep } from './ShirtStep'
import { useShirt } from './useShirt'

export function App() {
  const { t, lang } = useText(), step = useApp((s) => s.step), { set } = useApp.getState(), shirt = useShirt()
  const [people, setPeople] = useState(false), [tape, setTape] = useState<MeasureKey | null>(null), [focus, setFocus] = useState<Focus>('all'), [allowance, setAllowance] = useState(true)
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => { document.documentElement.lang = lang }, [lang])
  const go = (s: Step) => { set({ step: s }); panel.current?.scrollTo(0, 0); window.scrollTo(0, 0) }
  // On a phone the drawing sits above the buttons: bring it back into view.
  const show = (f: Focus) => { setFocus(f); window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }
  const next = STEPS[STEPS.indexOf(step) + 1], is3d = step === 'person' || step === 'shirt'
  return (
    <div className="app" data-step={step}>
      <header className="bar">
        <span className="brand">{t.app}</span>
        <button type="button" className="who" aria-haspopup="dialog" aria-label={`${t.people.switch}: ${shirt.person.name || t.people.unnamed}`} onClick={() => setPeople(true)}>{shirt.person.name || t.people.unnamed}</button>
        <nav aria-label={t.app}>
          {STEPS.map((s, i) => <button key={s} type="button" aria-current={s === step ? 'step' : undefined} onClick={() => go(s)}><i>{i + 1}</i>{t.steps[s]}</button>)}
        </nav>
        <Choice hideLabel label={t.language} value={lang} onChange={(lang) => set({ lang })} options={[{ id: 'en', name: 'EN' }, { id: 'de', name: 'DE' }]} />
      </header>
      {people && <People onClose={() => setPeople(false)} />}
      <main>
        <div className="view">
          <div className="keep" hidden={!is3d}>{'cups' in shirt.draft && step !== 'person' ? <Model d={shirt.draft} /> : <FittingRoom shirt={shirt} tape={tape} />}</div>
          {step === 'pattern' && <PatternSheet shirt={shirt} focus={focus} setFocus={show} allowance={allowance} />}
          {step === 'sew' && <Guide shirt={shirt} />}
        </div>
        <div className="panel" ref={panel}>
          {step === 'person' && <PersonStep shirt={shirt} tape={tape} setTape={setTape} />}
          {step === 'shirt' && <ShirtStep shirt={shirt} />}
          {step === 'pattern' && <PatternPanel {...{ shirt, focus, setFocus: show, allowance, setAllowance }} />}
          {step === 'sew' && <SewPanel shirt={shirt} allowance={allowance} />}
          {next && <div className="next"><button type="button" className="main" onClick={() => go(next)}>{t.next[step]}</button></div>}
        </div>
      </main>
    </div>
  )
}
