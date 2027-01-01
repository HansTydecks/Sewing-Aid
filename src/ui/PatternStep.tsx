import { useEffect, useMemo, useState } from 'react'
import type { KitDraft } from '../garments/kit/build'
import { sheets } from '../draw/layout'
import { drawPiece } from '../draw/piece'
import { toSvg } from '../draw/prims'
import { pieceName, type PieceId } from '../pattern/piece'
import { cm } from '../i18n'
import { useText } from './controls'
import { Checks } from './design'
import type { Worn } from './useGarment'

export type Focus = PieceId | 'all'
export const today = (lang: string) => new Date().toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-GB')

export function PatternPanel({ worn, focus, setFocus, allowance, setAllowance }: { worn: Worn; focus: Focus; setFocus: (f: Focus) => void; allowance: boolean; setAllowance: (v: boolean) => void }) {
  const { t, lang } = useText(), P = t.pattern, { draft, m } = worn, f = draft.finished, size = draft.base === 'kit' ? (draft as KitDraft).wearer : m
  const body: Record<string, number> = { chest: size.chest, waist: size.waist, hip: size.hip, upperArm: size.upperArm }
  const rows = (Object.keys(P.size) as (keyof typeof P.size)[]).filter((k) => f[k] > 0)
  if ('cups' in draft) Object.assign(body, { band: draft.options.under, topEdge: draft.options.top })
  return (
    <>
      <h1>{P.title}</h1>
      <p className="lead">{P.hint}</p>
      <div className="field">
        <div className="pieces">
          <button type="button" className="chip" aria-pressed={focus === 'all'} onClick={() => setFocus('all')}>{P.all}</button>
          {draft.pieces.map((p) => <button key={p.id} type="button" className="chip" aria-pressed={focus === p.id} onClick={() => setFocus(p.id)}>{p.no} {pieceName(p, t.piece, lang)}</button>)}
        </div>
      </div>
      <label className="check"><input type="checkbox" checked={allowance} onChange={(e) => setAllowance(e.target.checked)} /><span>{P.allowance}</span></label>
      <p className="hint">{allowance ? P.allowanceOnly : P.sewOnly}</p>
      {'cups' in draft && <p className="note">{lang === 'de' ? '6 mm nur an Nähten. Keine Zugabe an Einfassungen, Trägerspitzen und Stoffbruch.' : 'Use 6 mm at joins only. Leave bound edges, strap tips and folds without allowance.'}</p>}
      <Checks draft={draft} />
      {rows.length > 0 && <table className="sizes">
        <caption>{P.sizes} ({t.cm})</caption>
        <thead><tr><td /><th scope="col">{P.bodyCol}</th><th scope="col">{P.shirtCol}</th></tr></thead>
        <tbody>
          {rows.map((k) => <tr key={k}><th scope="row">{P.size[k]}</th><td>{body[k] ? cm(lang, body[k]) : ''}</td><td>{cm(lang, f[k])}</td></tr>)}
        </tbody>
      </table>}
    </>
  )
}

const PAD = 50
export function PatternSheet({ worn, focus, setFocus, allowance }: { worn: Worn; focus: Focus; setFocus: (f: Focus) => void; allowance: boolean }) {
  const { t, lang } = useText(), { draft, person } = worn
  const [wide, setWide] = useState(() => matchMedia('(min-width: 900px)').matches)
  useEffect(() => { const q = matchMedia('(min-width: 900px)'), f = () => setWide(q.matches); q.addEventListener('change', f); return () => q.removeEventListener('change', f) }, [])
  const view = useMemo(() => {
    const one = draft.pieces.filter((p) => focus === 'all' || p.id === focus), pieces = one.length ? one : draft.pieces
    const items = pieces.map((p) => ({ id: p.id, ...drawPiece(p, { t, lang, allowance, owner: person.name, date: today(lang), line: focus === 'all' ? 3 : 1.8, fill: true, brief: focus === 'all', text: 2 }) }))
    const widest = Math.max(...items.map((i) => i.box.x1 - i.box.x0))
    const placed = sheets(items, Math.max(widest, wide ? 1350 : 700), Infinity)[0]
    return { placed, w: Math.max(...placed.map((p) => p.x + p.w)) + 2 * PAD, h: Math.max(...placed.map((p) => p.y + p.h)) + 2 * PAD }
  }, [draft, focus, allowance, t, lang, person.name, wide])
  return (
    <section className="mat" aria-label={t.pattern.title}>
      <svg viewBox={`${-PAD} ${-PAD} ${view.w} ${view.h}`} role="img" aria-label={draft.pieces.map((p) => pieceName(p, t.piece, lang)).join(', ')}>
        <defs><pattern id="grid" width="50" height="50" patternUnits="userSpaceOnUse"><path d="M50 0H0V50" className="gridline" /></pattern></defs>
        <rect x={-4000} y={-4000} width={9000} height={9000} fill="url(#grid)" />
        {view.placed.map((p) => <g key={p.id} className="piece" onClick={() => setFocus(focus === 'all' ? p.id as PieceId : 'all')} dangerouslySetInnerHTML={{ __html: toSvg(p.prims, undefined, 'Figtree Variable, Helvetica, sans-serif') }} />)}
      </svg>
    </section>
  )
}
