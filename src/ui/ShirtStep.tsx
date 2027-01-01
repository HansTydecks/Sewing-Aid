import { useState } from 'react'
import { useApp } from '../app/store'
import { DEFAULTS } from '../garments/tshirt'
import { checkText } from '../i18n'
import { Catalogue } from './Catalogue'
import { Choice, Colour, Group, Length, useText } from './controls'
import type { Shirt } from './useShirt'

const clampTo = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export function Checks({ shirt }: { shirt: Shirt }) {
  const { t, lang } = useText(), { checks } = shirt.draft
  return (
    <div className="checks" role="status">
      {checks.length ? checks.map((c) => <p key={c.id} className={c.level}>{checkText(t, lang, c)}</p>) : <p className="ok">{t.checks.ok}</p>}
    </div>
  )
}

export function ShirtStep({ shirt }: { shirt: Shirt }) {
  const { t } = useText(), S = t.shirt, { setShirt, set } = useApp.getState(), look = useApp((s) => s.look), { draft, m } = shirt, o = draft.options, f = draft.finished
  const [list, setList] = useState(false)
  // Lengths are shown as they end up on the shirt; the option behind them is the change from the standard.
  const shift = (key: 'lengthAdj' | 'sleeveAdj' | 'neckDepthAdj' | 'neckWidthAdj', now: number, lo: number, hi: number, k = 1) => ({
    value: now, min: now + (lo - o[key]) * k, max: now + (hi - o[key]) * k, onChange: (v: number) => setShirt({ [key]: clampTo(o[key] + (v - now) / k, lo, hi) }),
  })
  const sameTrim = look.trim === look.fabric
  const autoGap = draft.buttons.length > 1 ? draft.buttons[1] - draft.buttons[0] : 40
  return (
    <>
      <h1>{S.title}</h1>
      <button type="button" className="garment" onClick={() => setList(true)}><span>T-Shirt</span><em>{S.all}</em></button>
      {list && <Catalogue onClose={() => setList(false)} />}
      <Checks shirt={shirt} />

      <Group title={S.fitGroup} open>
        <Choice label={S.fit} value={o.fit} onChange={(fit) => setShirt({ fit, chestEase: null })} options={[{ id: 'close', name: S.close }, { id: 'regular', name: S.regular }, { id: 'loose', name: S.loose }]} />
        <Length label={S.ease} hint={S.easeHint} plus value={f.chest - m.chest} min={-60} max={400} step={10} onChange={(chestEase) => setShirt({ chestEase })} />
        <Choice label={S.waistShape} value={o.waistShape < 0.2 ? 'straight' : o.waistShape < 0.7 ? 'light' : 'shaped'} onChange={(v) => setShirt({ waistShape: { straight: 0, light: 0.4, shaped: 1 }[v] })} options={[{ id: 'straight', name: S.straight }, { id: 'light', name: S.light }, { id: 'shaped', name: S.shaped }]} />
        <Length label={S.length} hint={S.lengthHint} step={10} {...shift('lengthAdj', f.length, -200, 400)} />
        <Choice label={S.sleeve} value={o.sleeve} onChange={(sleeve) => setShirt({ sleeve, sleeveAdj: 0 })} options={[{ id: 'short', name: S.short }, { id: 'elbow', name: S.elbow }, { id: 'threeQuarter', name: S.threeQuarter }, { id: 'long', name: S.long }]} />
        <Length label={S.sleeveLength} step={10} {...shift('sleeveAdj', f.sleeve, -100, 120)} />
      </Group>

      <Group title={S.neckGroup} open>
        <Choice label={S.collar} value={o.collar ? 'polo' : 'none'} onChange={(v) => setShirt(v === 'polo' ? { collar: true, placket: true } : { collar: false })} options={[{ id: 'none', name: S.noCollar }, { id: 'polo', name: S.polo }]} />
        {o.collar ? (
          <div className="pair">
            <Length label={S.collarHeight} value={o.collarHeight} min={45} max={90} onChange={(collarHeight) => setShirt({ collarHeight })} />
            <Length label={S.collarPoint} value={o.collarPoint} min={50} max={110} onChange={(collarPoint) => setShirt({ collarPoint })} />
          </div>
        ) : (
          <>
            <Choice label={S.neckline} value={o.neckline} onChange={(neckline) => setShirt(neckline === 'v' ? { neckline, placket: false } : { neckline })} options={[{ id: 'crew', name: S.crew }, { id: 'scoop', name: S.scoop }, { id: 'v', name: S.v }]} />
            <div className="pair">
              <Length label={S.bandWidth} value={o.bandWidth} min={10} max={60} onChange={(bandWidth) => setShirt({ bandWidth })} />
              <Choice label={S.bandCloth} value={o.bandCloth} onChange={(bandCloth) => setShirt({ bandCloth })} options={[{ id: 'rib', name: S.rib }, { id: 'self', name: S.self }]} />
            </div>
          </>
        )}
        <div className="pair">
          <Length label={S.neckDepth} {...shift('neckDepthAdj', f.neckDepth, -30, 120)} />
          <Length label={S.neckWidth} {...shift('neckWidthAdj', f.neckWidth, -15, 60, 2)} />
        </div>
      </Group>

      <Group title={S.buttonGroup} open>
        <Choice label={S.placket} value={o.placket ? 'on' : 'off'} disabled={o.collar ? ['off'] : []} onChange={(v) => setShirt(v === 'on' ? { placket: true, neckline: o.neckline === 'v' ? 'crew' : o.neckline } : { placket: false })} options={[{ id: 'off', name: S.off }, { id: 'on', name: S.on }]} />
        {o.collar && <p className="hint">{S.collarNeeds}</p>}
        {!o.placket && o.neckline === 'v' && <p className="hint">{S.vNeeds}</p>}
        {o.placket && (
          <>
            <div className="pair">
              <Length label={S.buttonCount} unit="" step={1} value={o.buttonCount} min={1} max={8} onChange={(v) => setShirt({ buttonCount: Math.round(v) })} />
              <Length label={S.buttonSize} unit="mm" step={0.5} value={o.buttonSize} min={7} max={30} onChange={(buttonSize) => setShirt({ buttonSize })} />
              <Length label={S.placketLength} step={10} value={o.placketLength} min={50} max={400} onChange={(placketLength) => setShirt({ placketLength })} />
              <Length label={S.placketWidth} step={1} value={o.placketWidth} min={18} max={60} onChange={(placketWidth) => setShirt({ placketWidth })} />
            </div>
            {o.buttonCount > 1 && <Choice label={S.buttonGap} value={o.buttonGap === null ? 'auto' : 'manual'} onChange={(v) => setShirt({ buttonGap: v === 'auto' ? null : Math.round(autoGap) })} options={[{ id: 'auto', name: S.auto }, { id: 'manual', name: S.manual }]} />}
            {o.buttonCount > 1 && o.buttonGap !== null && <Length label={S.buttonGap} value={o.buttonGap} min={15} max={200} onChange={(buttonGap) => setShirt({ buttonGap })} />}
            <Choice label={S.overlap} value={o.overlap} onChange={(overlap) => setShirt({ overlap })} options={[{ id: 'left', name: S.left }, { id: 'right', name: S.right }]} />
          </>
        )}
      </Group>

      <Group title={S.fabricGroup} open>
        <Length label={S.stretch} hint={S.stretchHint} unit="%" value={o.stretch} min={5} max={100} onChange={(stretch) => setShirt({ stretch })} />
        <Colour label={S.colour} value={look.fabric} onChange={(c) => set({ look: { ...look, fabric: c, trim: sameTrim ? c : look.trim } })} />
        <Colour label={S.trim} value={look.trim} onChange={(c) => set({ look: { ...look, trim: c } })} same={{ name: S.sameColour, on: sameTrim, set: () => set({ look: { ...look, trim: look.fabric } }) }} />
        {o.placket && <Colour label={S.button} value={look.button} onChange={(c) => set({ look: { ...look, button: c } })} presets={['#f4efe3', '#1d2430', '#7b4b2a', '#b9bec1', '#e9544a', '#2f5fa8']} />}
      </Group>

      <Group title={S.makeGroup}>
        <div className="pair">
          <Length label={S.hem} value={o.hemDepth} min={10} max={60} onChange={(hemDepth) => setShirt({ hemDepth })} />
          <Length label={S.sa} step={1} value={o.sa} min={5} max={20} onChange={(sa) => setShirt({ sa })} />
        </div>
      </Group>
      <button type="button" className="link" onClick={() => setShirt(DEFAULTS)}>{S.resetAll}</button>
    </>
  )
}
