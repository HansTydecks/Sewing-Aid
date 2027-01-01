import { cups, cupEstimate, estimate, hairstyles, LIMITS, OPTIONAL, REQUIRED, type MeasureKey } from '../body/measurements'
import { useApp } from '../app/store'
import { cm } from '../i18n'
import { Choice, Colour, Length, useText } from './controls'
import { tones as TONES,hairColours } from './appearance'

import type { Worn } from './useGarment'

export function PersonStep({ worn, tape, setTape }: { worn: Worn; tape: MeasureKey | null; setTape: (k: MeasureKey) => void }) {
  const { t, lang } = useText(), { setPerson } = useApp.getState(), { person, fit, m } = worn
  const guess = estimate(person.figure, person.required, person.measured.highBust)
  const de=lang==='de', female=person.figure==='female'
  const field = (k: MeasureKey) => {
    const required = (REQUIRED as readonly string[]).includes(k), own = person.measured[k as keyof typeof person.measured], [min, max] = LIMITS[k]
    return (
      <Length key={k} label={female&&k==='chest'?(de?'Brust (voll)':'Full bust'):t.measure[k]} value={m[k]} min={min} max={max}
        describe={!required && own === undefined ? t.person.estimated : undefined} onFocus={() => setTape(k)} hint={tape === k ? t.how[k] : undefined}
        invalid={() => t.person.range(cm(lang, min), cm(lang, max))}
        onChange={(v) => required ? setPerson({ required: { ...person.required, [k]: v } }) : setPerson({ measured: { ...person.measured, [k]: v } })}>
        {!required && own !== undefined && (
          <button type="button" className="link" onClick={() => { const rest = { ...person.measured }; delete rest[k as 'neck']; setPerson({ measured: rest }) }}>{t.person.useEstimate} ({cm(lang, guess[k as keyof typeof guess])} {t.cm})</button>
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
      {female && <>
        <h2>{de?'Brustform und Sitz':'Bust shape and fit'}</h2>
        <p className="lead">{de?'Mit dem BH messen, den du unter dem Kleid tragen möchtest. Brust an der stärksten Stelle messen, Oberbrust direkt unter den Achseln und Unterbrust am BH-Band.':'Measure in the bra you plan to wear with the dress. Take the full bust at the fullest point, high bust under the arms and underbust at the band.'}</p>
        <div className="pair">{field('highBust')}{field('underbust')}</div>
        {(m.underbust>=m.chest || m.highBust>m.chest) && <p className="note">{de?'Brustmaße und Maßbandlage prüfen.':'Check your bust measurements and tape placement.'}</p>}
        <label className="field">
          <span className="label">{de?'Cup-Größe (EU, ca.)':'Cup size (EU estimate)'}</span>
          <select className="text" value={cups.find(c=>m.chest-m.underbust===c.difference)?.letter??''}
            onChange={e=>{
              const cup=cups.find(c=>c.letter===e.target.value)
              if(!cup)return
              const chest=cupEstimate(m.underbust,cup.difference)
              if(chest!==null)setPerson({required:{...person.required,chest}, measured:{...person.measured,underbust:m.underbust}})
            }}>
            <option value="" disabled>{de?'Individuelles Maß':'Custom measurement'} · {cm(lang,m.chest)} cm</option>
            {cups.map(({letter,difference})=>{
              const full=cupEstimate(m.underbust,difference)
              return <option key={letter} value={letter} disabled={!full}>{letter} · +{difference/10} cm{full?' → '+cm(lang,full)+' cm':''}</option>
            })}
          </select>
          <span className="hint">{de?'Zuerst Unterbrust messen. Die Auswahl fixiert diesen Wert und ändert den Brustumfang. Marken fallen unterschiedlich aus.':'Measure underbust first. Selecting a cup locks in that value and changes full bust. Sizing varies by brand.'}</span>
        </label>
        <Choice label={de?'Brusttiefe':'Projection'} value={String(person.projection??0)}
          options={[{id:'-1',name:de?'Flacher':'Shallow'},{id:'0',name:de?'Mittel':'Balanced'},{id:'1',name:de?'Tiefer':'Projected'}]}
          onChange={v=>setPerson({projection:Number(v)})}/>
        <Choice label={de?'Fülle':'Fullness'} value={String(person.fullness??0)}
          options={[{id:'-1',name:de?'Unten':'Lower'},{id:'0',name:de?'Gleichmäßig':'Even'},{id:'1',name:de?'Oben':'Upper'}]}
          onChange={v=>setPerson({fullness:Number(v)})}/>
        <Choice label={de?'Brustbasis':'Bust width'} value={String(person.breadth??0)}
          options={[{id:'-1',name:de?'Schmal':'Narrow'},{id:'0',name:de?'Mittel':'Medium'},{id:'1',name:de?'Breit':'Wide'}]}
          onChange={v=>setPerson({breadth:Number(v)})}/>
        <Length label={de?'Brustpunktabstand ändern':'Adjust bust point spacing'} value={person.spacing??0} min={-30} max={30} plus onChange={spacing=>setPerson({spacing})}/>
        <Length label={de?'Brustpunkt verschieben':'Raise or lower bust point'} value={person.lift??0} min={-30} max={30} plus onChange={lift=>setPerson({lift})}/>
        <p className="hint">{de?'In der Seitenansicht prüfen. Die Form verändert die Simulation. Der Brustumfang bestimmt die Schnittweite.':'Check the side view. Shape affects the drape. Full bust sets the pattern width.'}</p>
      </>}
      <Choice label={de?'Körperbau':'Body composition'} value={person.build??'average'}
        options={[{id:'soft',name:de?'Weicher':'Softer'},{id:'average',name:de?'Mittel':'Balanced'},{id:'athletic',name:de?'Muskulös':'Muscular'}]}
        onChange={v=>setPerson({build:v==='average'?undefined:v as 'soft'|'athletic'})}/>
      <h2>{t.person.more}</h2>
      <p className="lead">{t.person.moreHint}</p>
      <div className="pair">{OPTIONAL.filter(k=>!female||(k!=='highBust'&&k!=='underbust')).map(field)}</div>
      <div className="field" role="group" aria-label={t.person.tone}>
        <span className="label">{t.person.tone}</span>
        <div className="swatches">{TONES.map((c, i) => <button key={c} type="button" className="swatch" style={{ background: c }} aria-label={`${t.person.tone} ${i + 1}`} aria-pressed={(person.tone ?? 0) === i} onClick={() => setPerson({ tone: i })} />)}</div>
      </div>
      <Choice label={de?'Frisur':'Hair style'} value={person.hair??(female?'long01':'short02')}
        options={hairstyles.map((id,i)=>({id,name:(de?['Zopf','Bob','Kurz','Zurück','Afro','Geflochten','Lang','Kurz II','Ohne']:['Ponytail','Bob','Crop','Swept','Afro','Braid','Long','Crop II','None'])[i]}))}
        onChange={hair=>setPerson({hair})}/>
      {person.hair!=='none' && <Colour label={de?'Haarfarbe':'Hair colour'} value={person.hairColour??hairColours[1]} presets={hairColours} onChange={hairColour=>setPerson({hairColour})}/>}
      <p className="lead">{t.people.privacy}</p>
    </>
  )
}
