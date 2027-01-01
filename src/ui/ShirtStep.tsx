import type { Worn } from './useGarment'
import { BustFit } from './BustFit'
import type { Measurements } from '../body/measurements'
import { useApp } from '../app/store'
import type { LingerieDraft } from '../garments/lingerie/draft'
import type { TshirtDraft } from '../garments/tshirt'
import { Choice, Group, Length, useText } from './controls'
import { ButtonSettings, Checks, Colours, Frame, Picker } from './design'
import { LingeriePanel } from './Lingerie'

const clampTo = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export function ShirtStep({ draft, m, fit }: { fit: Worn['fit']; draft: TshirtDraft | LingerieDraft; m: Measurements }) {
  return 'cups' in draft ? <><Picker draft={draft} /><LingeriePanel d={draft} /><Checks draft={draft} /></> : <Shirt fit={fit} draft={draft} m={m} />
}

function Shirt({ draft, m, fit }: { fit: Worn['fit']; draft: TshirtDraft; m: Measurements }) {
  const { t, lang } = useText(), S = t.shirt, { setShirt } = useApp.getState(), o = draft.options, f = draft.finished
  // Lengths are shown as they end up on the shirt; the option behind them is the change from the standard.
  const shift = (key: 'lengthAdj' | 'sleeveAdj' | 'flare' | 'neckDepthAdj' | 'neckWidthAdj', now: number, lo: number, hi: number, k = 1) => ({
    value: now, min: now + (lo - o[key]) * k, max: now + (hi - o[key]) * k, onChange: (v: number) => setShirt({ [key]: clampTo(o[key] + (v - now) / k, lo, hi) }),
  })
  const bare = o.sleeve === 'none', standing = o.neckline === 'high' || o.neckline === 'roll'
  const edges = [{ id: 'hem', name: S.turned }, { id: 'rib', name: S.ribbed }] as const
  return (
    <Frame draft={draft} more={<button type="button" className="link" onClick={() => setShirt({ garment: 'Bra' })}>{lang === 'de' ? 'Unterwäsche und Dessous' : 'Underwear and lingerie'}</button>}>
      <Group title={S.fitGroup} open>
        <Choice label={S.fit} value={o.fit} onChange={(fit) => setShirt({ fit, chestEase: null })} options={[{ id: 'close', name: S.close }, { id: 'regular', name: S.regular }, { id: 'loose', name: S.loose }]} />
        <Length label={S.ease} hint={S.easeHint} plus value={f.chest - m.chest} min={-60} max={400} step={10} onChange={(chestEase) => setShirt({ chestEase })} />
        <BustFit fit={fit} m={m} draft={draft} />
        <Choice label={S.waistShape} value={o.waistShape < 0.2 ? 'straight' : o.waistShape < 0.7 ? 'light' : 'shaped'} onChange={(v) => setShirt({ waistShape: { straight: 0, light: 0.4, shaped: 1 }[v] })} options={[{ id: 'straight', name: S.straight }, { id: 'light', name: S.light }, { id: 'shaped', name: S.shaped }]} />
        <Choice label={S.lengthTo} value={o.lengthTo} onChange={(lengthTo) => setShirt({ lengthTo, lengthAdj: 0 })} options={[{ id: 'crop', name: S.crop }, { id: 'hip', name: S.hip }, { id: 'thigh', name: S.thigh }, { id: 'knee', name: S.knee }, { id: 'calf', name: S.calf }, { id: 'ankle', name: S.ankle }]} />
        <Length label={S.length} hint={S.lengthHint} step={10} {...shift('lengthAdj', f.length, -200, 400)} />
        {f.length > f.hipY + 40 && <Length label={S.flare} hint={S.flareHint} value={o.flare} min={0} max={1600} step={20} onChange={(flare) => setShirt({ flare })} />}
        <Choice label={S.sleeve} value={o.sleeve} onChange={(sleeve) => setShirt({ sleeve, sleeveAdj: 0 })} options={[{ id: 'none', name: S.none }, { id: 'short', name: S.short }, { id: 'elbow', name: S.elbow }, { id: 'threeQuarter', name: S.threeQuarter }, { id: 'long', name: S.long }]} />
        {!bare ? <Length label={S.sleeveLength} step={10} {...shift('sleeveAdj', f.sleeve, -100, 120)} /> : (
          <div className="pair">
            <Length label={S.strap} hint={S.strapHint} value={f.shoulder} min={20} max={160} onChange={(strap) => setShirt({ strap })} />
            <Length label={S.armhole} value={o.armholeAdj} min={-20} max={80} onChange={(armholeAdj) => setShirt({ armholeAdj })} />
          </div>
        )}
      </Group>

      <Group title={S.neckGroup} open>
        <Choice label={S.collar} value={o.collar ? 'polo' : 'none'} onChange={(v) => setShirt(v === 'polo' ? { collar: true, placket: true, neckline: 'crew' } : { collar: false })} options={[{ id: 'none', name: S.noCollar }, { id: 'polo', name: S.polo }]} />
        {o.collar ? (
          <div className="pair">
            <Length label={S.collarHeight} value={o.collarHeight} min={45} max={90} onChange={(collarHeight) => setShirt({ collarHeight })} />
            <Length label={S.collarPoint} value={o.collarPoint} min={50} max={110} onChange={(collarPoint) => setShirt({ collarPoint })} />
          </div>
        ) : (
          <>
            <Choice label={S.neckline} value={o.neckline} onChange={(neckline) => setShirt(neckline === 'high' || neckline === 'roll' ? { neckline, placket: false, bandWidth: neckline === 'roll' ? 55 : 45 } : { neckline, ...(standing && { bandWidth: 20 }), ...(neckline === 'v' && { placket: false }) })} options={[{ id: 'crew', name: S.crew }, { id: 'scoop', name: S.scoop }, { id: 'v', name: S.v }, { id: 'high', name: S.high }, { id: 'roll', name: S.roll }]} />
            <div className="pair">
              <Length label={standing ? S.bandHeight : S.bandWidth} value={o.bandWidth} min={10} max={standing ? 90 : 60} onChange={(bandWidth) => setShirt({ bandWidth })} />
              <Choice label={S.bandCloth} value={o.bandCloth} onChange={(bandCloth) => setShirt({ bandCloth })} options={[{ id: 'rib', name: S.rib }, { id: 'self', name: S.self }]} />
            </div>
          </>
        )}
        <div className="pair">
          <Length label={S.neckDepth} {...shift('neckDepthAdj', f.neckDepth, -30, 120)} />
          <Length label={S.neckWidth} {...shift('neckWidthAdj', f.neckWidth, -15, 60, 2)} />
        </div>
      </Group>

      <Group title={S.edgeGroup} open>
        <Choice label={S.hemStyle} value={o.hemStyle} onChange={(hemStyle) => setShirt({ hemStyle })} options={[...edges]} />
        {o.hemStyle === 'rib' && <Length label={S.hemRib} value={o.hemRib} min={30} max={120} onChange={(hemRib) => setShirt({ hemRib })} />}
        {!bare && <Choice label={S.cuffStyle} value={o.cuffStyle} onChange={(cuffStyle) => setShirt({ cuffStyle })} options={[...edges]} />}
        {!bare && o.cuffStyle === 'rib' && <Length label={S.cuffRib} value={o.cuffRib} min={25} max={120} onChange={(cuffRib) => setShirt({ cuffRib })} />}
      </Group>

      <Group title={S.buttonGroup} open>
        <Choice label={S.placket} value={o.placket ? 'on' : 'off'} disabled={o.collar ? ['off'] : []} onChange={(v) => setShirt(v === 'on' ? { placket: true, neckline: o.neckline === 'scoop' ? 'scoop' : 'crew', ...(standing && { bandWidth: 20 }) } : { placket: false })} options={[{ id: 'off', name: S.off }, { id: 'on', name: S.on }]} />
        {o.collar && <p className="hint">{S.collarNeeds}</p>}
        {!o.placket && o.neckline === 'v' && <p className="hint">{S.vNeeds}</p>}
        {standing && <p className="hint">{S.standNeeds}</p>}
        {o.placket && (
          <ButtonSettings o={o} buttons={draft.buttons} max={8} set={setShirt}>
            <Length label={S.placketLength} step={10} value={o.placketLength} min={50} max={400} onChange={(placketLength) => setShirt({ placketLength })} />
            <Length label={S.placketWidth} step={1} value={o.placketWidth} min={18} max={60} onChange={(placketWidth) => setShirt({ placketWidth })} />
          </ButtonSettings>
        )}
      </Group>

      <Group title={S.fabricGroup} open>
        <Choice label={S.cloth} value={o.cloth} onChange={(cloth) => setShirt({ cloth })} options={[{ id: 'jersey', name: S.jersey }, { id: 'sweat', name: S.sweat }]} />
        <Length label={S.stretch} hint={S.stretchHint} unit="%" value={o.stretch} min={5} max={100} onChange={(stretch) => setShirt({ stretch })} />
        <Colours trim buttons={o.placket} />
      </Group>

      <Group title={S.makeGroup}>
        <div className="pair">
          {(o.hemStyle === 'hem' || (!bare && o.cuffStyle === 'hem')) && <Length label={S.hem} value={o.hemDepth} min={10} max={60} onChange={(hemDepth) => setShirt({ hemDepth })} />}
          <Length label={S.sa} step={1} value={o.sa} min={5} max={20} onChange={(sa) => setShirt({ sa })} />
        </div>
      </Group>
    </Frame>
  )
}
