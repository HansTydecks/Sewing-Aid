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
import { KitStep } from './KitStep'
import { SkirtStep } from './SkirtStep'
import { useGarment } from './useGarment'

export function App() {
  const { t, lang } = useText(), step = useApp((s) => s.step), { set } = useApp.getState(), worn = useGarment()
  const [people, setPeople] = useState(false), [tape, setTape] = useState<MeasureKey | null>(null), [focus, setFocus] = useState<Focus>('all'), [allowance, setAllowance] = useState(true)
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => { document.documentElement.lang = lang }, [lang])
  const go = (s: Step) => { set({ step: s }); panel.current?.scrollTo(0, 0); window.scrollTo(0, 0) }
  // On a phone the drawing sits above the buttons: bring it back into view.
  const show = (f: Focus) => { setFocus(f); window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }
  const next = STEPS[STEPS.indexOf(step) + 1], is3d = step === 'person' || step === 'design'
  return (
    <div className="app" data-step={step}>
      <header className="bar">
        <span className="brand">{t.app}</span>
        <button type="button" className="who" aria-haspopup="dialog" aria-label={`${t.people.switch}: ${worn.person.name || t.people.unnamed}`} onClick={() => setPeople(true)}>{worn.person.name || t.people.unnamed}</button>
        <nav aria-label={t.app}>
          {STEPS.map((s, i) => <button key={s} type="button" aria-current={s === step ? 'step' : undefined} onClick={() => go(s)}><i>{i + 1}</i>{t.steps[s]}</button>)}
        </nav>
        <Choice hideLabel label={t.language} value={lang} onChange={(lang) => set({ lang })} options={[{ id: 'en', name: 'EN' }, { id: 'de', name: 'DE' }]} />
      </header>
      {people && <People onClose={() => setPeople(false)} />}
      <main>
        <div className="view">
          <div className="keep" hidden={!is3d}><FittingRoom worn={worn} tape={tape} /></div>
          {step === 'pattern' && <PatternSheet worn={worn} focus={focus} setFocus={show} allowance={allowance} />}
          {step === 'sew' && <Guide worn={worn} />}
        </div>
        <div className="panel" ref={panel}>
          {step === 'person' && <PersonStep worn={worn} tape={tape} setTape={setTape} />}
          {step==='design' && !('cups' in worn.draft) && (worn.draft.base!=='kit'||worn.draft.scene.drapes.length>0) &&
            <Choice label={lang==='de'?'Stofffall · Vorschau':'Fabric drape · preview'} value={worn.fall} onChange={worn.setFall}
              options={[{id:'fluid',name:lang==='de'?'Fließend':'Fluid'},{id:'original',name:lang==='de'?'Original':'Original'},{id:'crisp',name:lang==='de'?'Steif':'Crisp'}]} />}
          {step === 'design' && (worn.draft.base === 'kit' ? <KitStep draft={worn.draft} /> : worn.draft.base === 'skirt' ? <SkirtStep draft={worn.draft} m={worn.m} /> : <ShirtStep fit={worn.fit} draft={worn.draft} m={worn.m} />)}
          {step === 'pattern' && <PatternPanel {...{ worn, focus, setFocus: show, allowance, setAllowance }} />}
          {step === 'sew' && <SewPanel worn={worn} allowance={allowance} />}
          {next && <div className="next"><button type="button" className="main" onClick={() => go(next)}>{t.next[step]}</button></div>}
        </div>
      </main>
    </div>
  )
}
