import type { Measurements } from '../body/measurements'
import { useApp } from '../app/store'
import type { SkirtDraft } from '../garments/skirt/draft'
import { isKnit, isPanel, type SkirtCloth } from '../garments/skirt/options'
import { Choice, Group, Length, useText } from './controls'
import { ButtonSettings, Colours, Frame } from './design'

/** A strip or slit below this size makes no sense, so the first step up from none goes straight there. */
const LEAST = 50
const jump = (v: number, was: number) => (v >= LEAST ? v : v < was ? 0 : v > 0 ? LEAST : 0)

/** Typical stretch in percent, taken over when the fabric changes. */
const STRETCH: Record<SkirtCloth, number> = { jersey: 50, sweat: 20, cotton: 2, denim: 2, viscose: 3 }

export function SkirtStep({ draft, m }: { draft: SkirtDraft; m: Measurements }) {
  const { t } = useText(), S = t.shirt, K = t.skirt, { setSkirt } = useApp.getState(), o = draft.options, f = draft.finished, panel = isPanel(o.shape)
  // The length is shown as it ends up on the skirt; the option behind it is the change from the standard.
  const standard = f.length - o.lengthAdj
  return (
    <Frame draft={draft}>
      <Group title={K.shapeGroup} open>
        <Choice label={K.shape} value={o.shape} onChange={(shape) => setSkirt({ shape, flare: shape === 'aline' ? 260 : 0 })} options={[{ id: 'straight', name: K.straight }, { id: 'aline', name: K.aline }, { id: 'half', name: K.half }, { id: 'circle', name: K.circle }, { id: 'square', name: K.square }, { id: 'tiers', name: K.tiers }]} />
        {panel && <Choice label={K.fit} value={o.fit} onChange={(fit) => setSkirt({ fit, hipEase: null })} options={[{ id: 'close', name: S.close }, { id: 'regular', name: S.regular }, { id: 'loose', name: S.loose }]} />}
        {panel && <Length label={K.hipEase} hint={K.hipEaseHint} plus value={f.hip - m.hip} min={-40} max={300} step={10} onChange={(hipEase) => setSkirt({ hipEase })} />}
        <Choice label={S.lengthTo} value={o.lengthTo} onChange={(lengthTo) => setSkirt({ lengthTo, lengthAdj: 0 })} options={[{ id: 'mini', name: K.mini }, { id: 'knee', name: K.knee }, { id: 'midi', name: K.midi }, { id: 'ankle', name: K.ankle }]} />
        <Length label={S.length} hint={o.shorter ? K.lengthHintBack : K.lengthHint} step={10} value={f.length} min={Math.max(200, standard - 300)} max={standard + 400} onChange={(v) => setSkirt({ lengthAdj: v - standard })} />
        {o.shape === 'aline' && <Length label={K.flare} value={o.flare} min={0} max={1200} step={20} onChange={(flare) => setSkirt({ flare })} />}
        {o.shape === 'straight' && <Length label={K.flare} hint={K.taper} plus value={o.flare} min={-200} max={0} step={10} onChange={(flare) => setSkirt({ flare })} />}
        {o.shape === 'tiers' && (
          <div className="pair">
            <Length label={K.tierCount} unit="" step={1} value={o.tiers} min={2} max={4} onChange={(v) => setSkirt({ tiers: Math.round(v) })} />
            <Length label={K.fullness} hint={K.fullnessHint} unit="%" value={o.fullness} min={20} max={100} step={10} onChange={(fullness) => setSkirt({ fullness })} />
          </div>
        )}
        {panel && o.closing !== 'buttons' && !o.ruffle && <Length label={K.slit} hint={K.slitHint} value={o.slit} min={0} max={400} step={10} onChange={(v) => setSkirt({ slit: jump(v, o.slit) })} />}
        {panel && !o.slit && (
          <div className="pair">
            <Length label={K.ruffle} hint={K.ruffleHint} value={o.ruffle} min={0} max={400} step={10} onChange={(v) => setSkirt({ ruffle: jump(v, o.ruffle) })} />
            {o.ruffle > 0 && <Length label={K.fullness} unit="%" value={o.fullness} min={20} max={100} step={10} onChange={(fullness) => setSkirt({ fullness })} />}
          </div>
        )}
        {o.shape !== 'square' && o.shape !== 'tiers' && o.closing !== 'buttons' && <Length label={K.shorter} value={o.shorter} min={0} max={500} step={10} onChange={(shorter) => setSkirt({ shorter })} />}
      </Group>

      <Group title={K.waistGroup} open>
        <Choice label={K.closing} value={o.closing} disabled={o.shape === 'tiers' ? ['zip', 'buttons'] : panel ? [] : ['buttons']} onChange={(closing) => setSkirt({ closing })} options={[{ id: 'elastic', name: K.elastic }, { id: 'zip', name: K.zip }, { id: 'buttons', name: K.buttons }]} />
        {o.shape === 'tiers' ? <p className="hint">{K.onlyElastic}</p> : !panel && <p className="hint">{K.onlyPanel}</p>}
        <Length label={K.bandHeight} value={o.bandHeight} min={15} max={80} onChange={(bandHeight) => setSkirt({ bandHeight })} />
        {o.closing === 'buttons' && <ButtonSettings o={o} buttons={draft.buttons} max={14} spaced={2} hint={K.bandButton} set={setSkirt} />}
      </Group>

      <Group title={S.fabricGroup} open>
        <Choice label={S.cloth} value={o.cloth} onChange={(cloth) => setSkirt({ cloth, stretch: STRETCH[cloth] })} options={[{ id: 'jersey', name: S.jersey }, { id: 'sweat', name: S.sweat }, { id: 'cotton', name: K.cotton }, { id: 'denim', name: K.denim }, { id: 'viscose', name: K.viscose }]} />
        <Length label={S.stretch} hint={K.stretchHint} unit="%" step={isKnit(o.cloth) ? 5 : 1} value={o.stretch} min={0} max={100} onChange={(stretch) => setSkirt({ stretch })} />
        <Colours buttons={o.closing === 'buttons'} />
      </Group>

      <Group title={S.makeGroup}>
        <div className="pair">
          <Length label={S.hem} value={o.hemDepth} min={10} max={60} onChange={(hemDepth) => setSkirt({ hemDepth })} />
          <Length label={S.sa} step={1} value={o.sa} min={5} max={20} onChange={(sa) => setSkirt({ sa })} />
        </div>
      </Group>
    </Frame>
  )
}
