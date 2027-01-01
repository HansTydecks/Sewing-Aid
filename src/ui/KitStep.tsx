import type { ReactNode } from 'react'
import { useApp } from '../app/store'
import type { KitDraft } from '../garments/kit/build'
import { CHILD_SIZES } from '../garments/kit/body'
import { RECIPES } from '../garments/kit/items'
import { CLOTHS, has, type KitCloth, type KitOptions, type Say } from '../garments/kit/options'
import { NAMES, POCKETS, TRIMS, W } from '../garments/kit/words'
import { Choice, Group, Length, useText } from './controls'
import { ButtonSettings, Colours, Frame } from './design'

type Num = { [K in keyof KitOptions]-?: KitOptions[K] extends number ? K : never }[keyof KitOptions]

/** The design screen of all garments from the kit: shows the settings that matter for the kind at hand. */
export function KitStep({ draft }: { draft: KitDraft }) {
  const { lang, t } = useText(), { setKit } = useApp.getState(), o = draft.options, i = lang === 'en' ? 0 : 1, w = (s: Say) => s[i], S = t.shirt
  const set = (p: Partial<KitOptions>) => setKit(p)
  const len = (k: Num, name: Say, min: number, max: number, x: { step?: number; unit?: '%' | '' | 'mm'; hint?: Say; plus?: boolean } = {}) =>
    <Length key={k} label={w(name)} value={o[k]} min={Math.min(min, o[k])} max={Math.max(max, o[k])} step={x.step ?? 5} unit={x.unit} plus={x.plus} hint={x.hint && w(x.hint)} onChange={(v) => set({ [k]: v })} />
  const pct = (k: Num, name: Say, min: number, max: number, hint?: Say) => len(k, name, min, max, { step: 1, unit: '%', hint })
  const pick = <K extends keyof typeof NAMES>(k: K, name: Say, ids?: string[], also?: (v: string) => Partial<KitOptions>) => {
    const all = NAMES[k] as unknown as Record<string, Say>
    return <Choice key={k} label={w(name)} value={o[k] as string} onChange={(v) => set({ [k]: v, ...also?.(v) })} options={Object.keys(all).filter((id) => !ids || ids.includes(id) || id === o[k]).map((id) => ({ id, name: w(all[id]) }))} />
  }
  const flag = (k: 'yoke' | 'lining', name: Say) => <Choice key={k} label={w(name)} value={o[k] ? 'yes' : 'no'} onChange={(v) => set({ [k]: v === 'yes' })} options={[{ id: 'no', name: w(W.no) }, { id: 'yes', name: w(W.yes) }]} />
  /** Any number of details from a list, each on or off. */
  const several = (k: 'pockets' | 'trim', name: Say, all: Record<string, Say>, ids: string[]) => (
    <div key={k} className="field" role="group" aria-label={w(name)}>
      <span className="label">{w(name)}</span>
      <div className="chips">{ids.map((id) => { const on = has(o[k], id); return <button key={id} type="button" className={on ? 'chip on' : 'chip'} aria-pressed={on} onClick={() => set({ [k]: on ? o[k].split(' ').filter((x) => x && x !== id).join(' ') : `${o[k]} ${id}`.trim() })}>{w(all[id])}</button> })}</div>
    </div>
  )
  const pair = (...c: ReactNode[]) => <div className="pair">{c}</div>
  const top = o.kind === 'top', legs = o.kind === 'legs' || (top && o.lower === 'legs'), skirt = o.kind === 'skirt' || (top && o.lower === 'skirt'), joined = top && o.lower !== 'none' && !o.apart
  const buttons = (top && ['placket', 'buttons', 'double'].includes(o.front)) || (o.kind === 'corset' && o.front === 'buttons') || (o.kind === 'cape' && o.front === 'buttons')
  const at = draft.scene.extras.flatMap((e) => (e.k === 'buttons' && e.panel === 'front' ? [...new Set(e.at.map((p) => p.y))] : []))

  const waist = !joined && (legs || skirt) && (
    <Group key="waist" title={w(W.waistGroup)} open={!top}>
      {!(skirt && ['wrap', 'kilt'].includes(o.skirt)) && pick('waistEnd', W.waistEnd, skirt ? ['elastic', 'drawstring', 'zip', 'tie'] : undefined)}
      {pair(len('bandH', W.bandH, 15, 120), legs && len('riseAdj', W.riseAdj, -80, 60, { plus: true }))}
    </Group>
  )
  return (
    <Frame draft={draft}>
      {o.child > 0 && <Group title={w(W.sizeGroup)} open>
        <div className="field"><label className="label" htmlFor="child">{w(W.child)}</label><select id="child" className="text" value={o.child} onChange={(e) => set({ child: Number(e.target.value) })}>{CHILD_SIZES.map((c) => <option key={c} value={c}>{c} cm</option>)}</select><p className="hint">{w(W.childHint)}</p></div>
      </Group>}

      {top && <>
        <Group title={S.fitGroup} open>
          {pick('cut', W.cut)}
          {len('ease', W.ease, -120, 800, { step: 10, plus: true, hint: W.easeHint })}
          {o.cut !== 'square' && pct('waistFit', W.waistFit, 0, 100)}
          {!joined && <>{pct('len', W.length, -25, 99, W.lengthHint)}{pair(len('flare', W.flare, 0, 1500, { step: 20 }), len('slit', W.slit, 0, 700, { step: 10 }))}{pick('hem', W.hem)}{o.hem === 'rib' || o.hem === 'band' ? len('hemH', W.hemH, 20, 120) : null}</>}
          {pick('belt', W.belt)}
          {flag('lining', W.lining)}{o.cut !== 'square' && o.sleeve !== 'none' && flag('yoke', W.yoke)}
        </Group>
        <Group title={w(W.neckGroup)} open>
          {pick('collar', W.collar)}
          {o.collar !== 'none' && o.collar !== 'hood' && len('collarH', W.collarH, 15, 150)}
          {o.front !== 'wrap' && o.collar !== 'lapel' && o.collar !== 'shawl' && pick('neck', W.neck, o.collar === 'flat' || o.collar === 'sailor' ? Object.keys(NAMES.neck).filter((n) => n !== 'square') : undefined)}
          {pair(len('neckDrop', W.neckDrop, -20, 250, { plus: true }), len('neckWide', W.neckWide, 0, 120, { plus: true }))}
        </Group>
        <Group title={w(W.openGroup)} open>
          {pick('front', W.front)}
          {(o.front === 'placket' || o.front === 'lace') && len('placketLen', W.placketLen, 60, 800, { step: 10 })}
          {buttons && <ButtonSettings o={o} buttons={at} max={24} set={set} />}
          {(o.front === 'plain' || o.front === 'lace') && pick('back', W.back)}
        </Group>
        <Group title={w(W.sleeveGroup)} open>
          {pick('sleeve', W.sleeve, o.cut === 'square' ? ['none', 'square', 'bag', 'bell'] : ['none', 'set', 'puff', 'bishop', 'bell'])}
          {o.sleeve === 'none' ? len('strap', W.strap, 12, 160) : <>{pair(pct('sleeveLen', W.sleeveLen, 10, 115, W.sleeveLenHint), len('sleeveWide', W.sleeveWide, 0, 600, { step: 10 }))}{pick('cuff', W.cuff)}{(o.cuff === 'rib' || o.cuff === 'band') && len('cuffH', W.cuffH, 15, 150)}</>}
        </Group>
      </>}

      {skirt && <Group title={w(W.skirtGroup)} open>
        {pick('skirt', W.skirt, joined ? Object.keys(NAMES.skirt).filter((s) => s !== 'wrap' && s !== 'kilt') : undefined)}
        {pct('skirtLen', W.skirtLen, 15, 99, W.waistLength)}
        {joined && len('seamUp', W.seamUp, 0, 180)}
        {['gather', 'tiers', 'bubble'].includes(o.skirt) && pct('full', W.full, 10, o.skirt === 'tiers' ? 90 : 200)}
        {['aline', 'gather', 'gores', 'godets', 'mermaid'].includes(o.skirt) && len('skirtFlare', W.skirtFlare, 0, 2400, { step: 20 })}
        {['tiers', 'pleats', 'gores', 'kilt'].includes(o.skirt) && len('parts', W.parts, 2, 32, { step: 1, unit: '' })}
        {['straight', 'aline', 'wrap', 'kilt'].includes(o.skirt) && len('hipEase', W.hipEase, 0, 200, { plus: true })}
      </Group>}
      {legs && <Group title={w(W.legGroup)} open>
        {pct('legLen', W.legLen, 5, 99, W.legLenHint)}
        {len('hipEase', W.hipEase, -120, 450, { step: 10, plus: true })}
        {pair(o.legLen > 50 && len('kneeEase', W.kneeEase, -80, 600, { step: 10, plus: true }), len('hemEase', W.hemEase, -40, 800, { step: 10, plus: true }))}
        {!joined && len('pleats', W.pleats, 0, 3, { step: 1, unit: '' })}
        {pick('legEnd', W.legEnd)}{o.legEnd !== 'hem' && o.legEnd !== 'elastic' && len('legEndH', W.legEndH, 20, 120)}
      </Group>}
      {waist}
      {(top || o.kind === 'legs') && <Group title={w(W.extraGroup)}>
        {several('pockets', W.pockets, POCKETS, top ? ['chest', 'chest2', 'flap', 'hip', 'hipflap', 'welt', 'seam', ...(o.front === 'plain' || o.front === 'placket' ? ['kangaroo'] : []), ...(legs ? ['slant', 'back', 'cargo'] : [])] : ['slant', 'scoop', 'side', 'patch', 'back', 'cargo'])}
        {several('trim', W.trims, TRIMS, top ? ['braid', 'embroidery', 'epaulettes', 'bow', ...(o.collar === 'hood' ? ['cord', 'deepHood'] : []), ...(o.collar === 'shirt' ? ['necktie'] : []), ...(o.front === 'buttons' ? ['toggles', 'frogs'] : []), ...(joined ? (o.lower === 'skirt' ? ['peplum', 'dirndlApron'] : []) : ['curved']), ...(!joined && o.front === 'open' && o.len > 20 ? ['tails', 'cutaway'] : [])] : ['creases', 'stripe', 'knees'])}
      </Group>}

      {o.kind === 'close' && <Group title={S.fitGroup} open>
        {o.top !== 'none' && pick('top', W.top, Object.keys(NAMES.top).filter((x) => x !== 'none'))}
        {len('ease', W.tight, -80, 120, { step: 5, plus: true, hint: W.easeHint })}
        {['tank', 'halter', 'bustStraps', 'strapless', 'straps', 'offShoulder'].includes(o.top) && pair(len('neckDrop', W.neckDrop, -20, 120, { plus: true }), len('p2', W.backLow, 0, 250))}
        {o.top === 'tank' && len('strap', W.strap, 15, 90)}
        {(o.low === 'brief' || o.low === 'thong') && pair(len('p1', W.legHigh, -30, 90, { plus: true }), (o.top === 'none' || o.apart) && len('riseAdj', W.riseAdj, -80, 0, { plus: true }))}
        {(o.top === 'tank' || o.top === 'high') && <>{pick('sleeve', W.sleeve, ['none', 'set'])}{o.sleeve !== 'none' && pct('sleeveLen', W.sleeveLen, 10, 105, W.sleeveLenHint)}</>}
        {o.low === 'skirt' && pct('skirtLen', W.length, 15, 100, W.waistLength)}{flag('lining', W.lining)}{several('trim', W.trims, TRIMS, o.low === 'skirt' ? ['panels'] : ['panels', 'skirt'])}
      </Group>}

      {o.kind === 'corset' && <Group title={S.fitGroup} open>
        {len('p1', W.reduce, 0, 120)}{pair(len('p2', W.up, 40, 280), len('p3', W.down, 15, 200))}{pair(len('hemH', W.point, 0, 180), len('parts', W.boning, 4, 7, { step: 1, unit: '' }))}{o.back === 'lace' || o.front === 'lace' ? len('p4', W.laceGap, 0, 100) : null}
        {pick('top', W.top, ['strapless', 'straps'])}{pick('front', W.front, ['plain', 'buttons', 'lace'])}{pick('back', W.back, ['zip', 'lace'])}
      </Group>}

      {o.kind === 'cape' && <Group title={w(W.kind)} open>
        {pct('len', W.length, 10, 96, ['circle', 'square'].includes(o.item) ? W.neckLength : W.waistLength)}
        {o.item === 'circle' && <Length label={w(W.sweep)} unit="%" step={5} value={Math.round(o.p1 / 3.6)} min={33} max={100} onChange={(v) => set({ p1: Math.round(v * 3.6) })} />}
        {(o.item === 'apron' || o.item === 'bibapron') && pct('p1', W.apronWide, 30, 90)}
        {o.item === 'wrap' && pct('p1', W.clothWide, 110, 200)}
        {(o.item === 'circle' || o.item === 'square') && <>{pick('collar', W.collar, ['none', 'stand', 'hood'])}{o.collar === 'stand' && len('collarH', W.collarH, 20, 160)}{pick('front', W.front, o.item === 'circle' ? ['plain', 'open', 'buttons'] : ['plain', 'open'])}{flag('lining', W.lining)}{several('trim', W.trims, TRIMS, ['bow', 'fur', 'armslits', ...(o.collar === 'hood' ? ['deepHood'] : [])])}</>}
        {buttons && <ButtonSettings o={o} buttons={[]} max={8} set={set} />}
      </Group>}

      {o.kind === 'item' && !!RECIPES[o.item].params.length && <Group title={w(W.kind)} open>
        {RECIPES[o.item].params.map((p) => len(p.key, p.name, p.min, p.max, { step: p.step, unit: p.unit }))}
      </Group>}

      <Group title={S.fabricGroup} open>
        <div className="field"><label className="label" htmlFor="cloth">{S.cloth}</label><select id="cloth" className="text" value={o.cloth} onChange={(e) => { const cloth = e.target.value as KitCloth; set({ cloth, stretch: CLOTHS[cloth].stretch }) }}>{(Object.keys(CLOTHS) as KitCloth[]).map((c) => <option key={c} value={c}>{w(CLOTHS[c].name)}</option>)}</select></div>
        {CLOTHS[o.cloth].knit && <Length label={S.stretch} hint={t.skirt.stretchHint} unit="%" value={o.stretch} min={5} max={100} onChange={(stretch) => set({ stretch })} />}
        <Colours buttons={draft.scene.extras.some((e) => e.k === 'buttons')} trim={w(W.trimColour)} />
      </Group>
      <Group title={S.makeGroup}>{pair(len('hemDepth', [S.hem, S.hem], 10, 60), len('sa', [S.sa, S.sa], 5, 20, { step: 1 }))}</Group>
    </Frame>
  )
}
