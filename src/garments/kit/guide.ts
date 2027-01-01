import type { Lang, Machine } from '../../app/store'
import { nest, type Cut } from '../../draw/layout'
import type { Picture, Prim } from '../../draw/prims'
import { num, said, type Dict } from '../../i18n'
import { bounds, pt, type Pt } from '../../pattern/geom'
import { cutLine, outline, pieceName, unfold, type Cloth, type Piece } from '../../pattern/piece'
import { cuttingPicture, frame, grow, line, sew, shape } from '../drawing'
import type { Guide, Step } from '../types'
import type { Flat, KitDraft, Show } from './build'
import { CLOTHS, type Say } from './options'

const SHRINK = 1.05
/** Cloths that come from a second length of fabric, with the words for the shopping list. */
const SECOND: Partial<Record<Cloth, Say>> = {
  contrast: ['contrast fabric', 'Kontraststoff'], inner: ['lining fabric', 'Futterstoff'], lining: ['soft cotton jersey', 'weicher Baumwolljersey'], rib: ['ribbing', 'Bündchenstoff'],
  interfacing: ['iron-on interfacing', 'Vlieseline zum Aufbügeln'], wadding: ['wadding', 'Volumenvlies'],
}

/** The pieces a step works on, side by side, with the edges that are sewn now picked out. */
function pieces(d: KitDraft, show: Show): Picture | undefined {
  const list = show.pieces.map((id) => d.pieces.find((p) => p.id === id)).filter((p): p is Piece => !!p).slice(0, 4)
  if (!list.length) return
  const whole = list.map((p) => {
    const e = unfold(p), pts = p.fold ? e.flatMap((x) => x.pts.slice(0, -1)) : outline(p)
    return { p, e, pts, b: bounds(pts) }
  })
  // Long strips lie down, and very small pieces are drawn a little larger, so that everything can be made out.
  const items = whole.map((x) => ({ ...x, turn: x.b.x1 - x.b.x0 > 3 * (x.b.y1 - x.b.y0) && whole.length > 1 })), high = Math.max(...items.map((x) => (x.turn ? 0 : x.b.y1 - x.b.y0)), 60)
  const prims: Prim[] = [], gap = high * 0.12 + 10
  let at = 0, y1 = 0
  for (const { p, e, pts, b, turn } of items) {
    const w0 = turn ? b.y1 - b.y0 : b.x1 - b.x0, h0 = turn ? b.x1 - b.x0 : b.y1 - b.y0, k = Math.min(3, Math.max(1, (high * 0.34) / Math.max(w0, h0))) * Math.min(1, (high * 1.25) / h0)
    const m = (q: Pt) => (turn ? pt(at + (q.y - b.y0) * k, (b.x1 - q.x) * k) : pt(at + (q.x - b.x0) * k, (q.y - b.y0) * k))
    prims.push(shape(pts.map(m), p.cut[0].cloth === 'rib' ? 'rib' : p.cut[0].cloth === 'interfacing' ? 'iron' : 'right'))
    for (const q of p.marks) if (q.kind === 'dart') { prims.push(line([m(q.a), m(q.tip), m(q.b)], 'sew', 0.6, [2, 1.2])); if (p.fold) prims.push(line([q.a, q.tip, q.b].map((v) => m(pt(-v.x, v.y))), 'sew', 0.6, [2, 1.2])) } else if (q.kind === 'line') { prims.push(line([m(q.from), m(q.to)], 'soft', 0.4, [2, 1.2])); if (p.fold && Math.min(q.from.x, q.to.x) >= 0) prims.push(line([m(pt(-q.from.x, q.from.y)), m(pt(-q.to.x, q.to.y))], 'soft', 0.4, [2, 1.2])) }
    for (const x of e) if (show.edges?.some((n) => x.name === n || (p.fold && x.name.slice(0, -1) === n))) prims.push(sew(x.pts.map(m)))
    at += w0 * k + gap; y1 = Math.max(y1, h0 * k)
  }
  return capped(prims, { x0: 0, y0: 0, x1: Math.max(at - gap, 30), y1 })
}

/** Keeps tall, narrow drawings from growing taller than the page. */
function capped(prims: Prim[], b: { x0: number; y0: number; x1: number; y1: number }): Picture {
  const w = b.x1 - b.x0, h = b.y1 - b.y0, side = Math.max(0, h / 1.15 - w) / 2
  return frame(prims, grow(b, side, 0, side, 0), 7)
}

/** The garment as it lies on the table: also the picture in the catalogue. */
export function flatPicture(flat: Flat[]): Picture | undefined {
  if (!flat.length) return
  const prims: Prim[] = []
  for (const f of flat) {
    if (f.poly.length) prims.push(f.open ? { k: 'line', pts: f.poly, close: true, stroke: f.fill, w: 1 } : shape(f.poly, f.fill, 0.5))
    for (const l of f.lines ?? []) prims.push(line(l, 'ink', 0.35))
    for (const l of f.sewn ?? []) prims.push(sew(l))
  }
  const b = bounds(flat.flatMap((f) => f.poly)), k = Math.max(b.x1 - b.x0, (b.y1 - b.y0) / 1.15) / 106
  for (const f of flat) for (const q of f.dots ?? []) prims.push({ k: 'dot', at: q.at, r: Math.max(0.7, q.r / k), fill: 'ink' })
  return capped(prims, b)
}

export function buildKitGuide(d: KitDraft, t: Dict, lang: Lang, machine: Machine, fabricWidth: number): Guide {
  const o = d.options, cloth = CLOTHS[o.cloth], i = lang === 'de' ? 1 : 0, say = (s: Say) => said(lang, s), G = t.guide, S = t.sew, K = S.skirt, over = machine === 'overlocker'
  const name = (id: string) => pieceName(d.pieces.find((p) => p.id === id)!, t.piece, lang)
  const cutsOf = (c: Cloth): Cut[] => d.pieces.flatMap((p) => p.cut.filter((q) => q.cloth === c).map((q) => ({ id: p.id, no: p.no, poly: cutLine(p), grain: p.grain, label: p.labelAt, onFold: !!p.fold, count: q.count })))
  const plan = nest(cutsOf('main'), fabricWidth * 10), cutting = cuttingPicture(plan, name, S.fold)
  const steps: Step[] = [{ id: 'prepare', ...G.prepare() }]
  const stretch = cloth.knit && !over, raw: Say = cloth.knit ? ['Knit fabric does not fray, so raw edges may stay as they are.', 'Maschenstoff franst nicht, die Schnittkanten dürfen offen bleiben.'] : over ? ['Finish all raw edges with the overlocker before you start, without cutting anything off.', 'Vor dem Nähen alle Schnittkanten mit der Overlock versäubern, ohne etwas abzuschneiden.'] : ['Finish all raw edges with a zigzag stitch before you start. Edges that end up inside a band or a facing can be left out.', 'Vor dem Nähen alle Schnittkanten mit Zickzackstich versäubern. Kanten, die in einem Bund oder Beleg verschwinden, kannst du auslassen.']
  steps.push({ id: 'cut', title: i ? 'Stoff zuschneiden' : 'Cut out the fabric', picture: cutting, text: [
    i ? 'Die Teile wie im Schnittplan auflegen. Der Pfeil auf jedem Teil verläuft parallel zur Webkante.' : 'Lay the pieces on the fabric as in the cutting plan. The arrow on each piece runs parallel to the selvedge.',
    i ? 'Die Teile beschweren oder innerhalb der Zugabe feststecken und zuschneiden. Knipse 4 mm einschneiden, Linien und Punkte mit Kreide übertragen.' : 'Weigh the pieces down or pin inside the allowance, and cut. Snip the notches 4 mm deep and copy lines and dots with chalk.',
    say(raw),
  ] })
  const ironed = d.pieces.filter((p) => p.cut.some((q) => q.cloth === 'interfacing')), padded = d.pieces.filter((p) => p.cut.some((q) => q.cloth === 'wadding'))
  if (ironed.length) steps.push({ id: 'interface', title: i ? 'Vlieseline aufbügeln' : 'Iron on the interfacing', picture: pieces(d, { pieces: ironed.map((p) => p.id) }), text: [`${i ? 'Auf die linke Stoffseite bügeln' : 'Iron it to the wrong side of'}: ${[...new Set(ironed.map((p) => name(p.id)))].join(', ')}.`, i ? 'Das Bügeleisen aufsetzen, nicht schieben, und die Teile flach auskühlen lassen.' : 'Press the iron down instead of pushing it, and let the pieces cool flat.'] })
  if (padded.length && !d.steps.some((s) => /wadding|pad/i.test(s.text.map((x) => x[0]).join()))) steps.push({ id: 'wadding', title: i ? 'Volumenvlies aufbringen' : 'Add the wadding', picture: pieces(d, { pieces: padded.map((p) => p.id) }), text: [`${i ? 'Auf die linke Stoffseite heften oder bügeln' : 'Baste or iron it to the wrong side of'}: ${[...new Set(padded.map((p) => name(p.id)))].join(', ')}.`] })
  for (const s of d.steps) steps.push({ id: s.id, title: said(lang, s.title), text: s.text.map(say), tip: s.tip && say(s.tip), picture: s.show && pieces(d, s.show) })
  steps.push({ id: 'finish', ...G.finish(), picture: flatPicture(d.flat) })

  const metres = (v: number) => num(lang, Math.ceil(((v + 30) * SHRINK) / 100) / 10, 1), fabric = (v: number, c: string) => K.fabric(metres(v), num(lang, fabricWidth), c)
  const materials: Guide['materials'] = [{ text: fabric(plan.length, cloth.name[i]), more: cloth.knit ? S.fabricMore(num(lang, o.stretch)) : K.woven }]
  for (const c of Object.keys(SECOND) as Cloth[]) {
    const q = cutsOf(c)
    if (!q.length) continue
    const firm = c === 'interfacing', width = firm ? 900 : c === 'rib' ? 1000 : 1400, widest = Math.max(...q.map((x) => { const b = bounds(x.poly); return x.onFold ? 2 * b.x1 : b.x1 - b.x0 })), p = nest(q, Math.max(width, widest + 20))
    const big = p.length > 300, w = Math.ceil(Math.max(...p.placed.flatMap((x) => x.poly.map((v) => v.x))) * (p.open ? 1 : p.single ? 2 : 2) / 10), h = Math.ceil(p.length / 10 + 1)
    materials.push({ text: big ? K.fabric(metres(p.length), num(lang, Math.max(width, widest + 20) / 10, 0), SECOND[c]![i]) : `${SECOND[c]![i][0].toUpperCase()}${SECOND[c]![i].slice(1)}, ${num(lang, Math.min(w, Math.ceil(Math.max(width, widest + 20) / 10)), 0)} × ${num(lang, h, 0)} cm` })
  }
  for (const n of d.needs) materials.push({ text: say(n.text), more: n.more && say(n.more) })
  materials.push({ text: S.thread }, ...(over ? [{ text: S.overThread }] : []), { text: cloth.needle[i] })

  return {
    materials, steps, stitch: [cloth.knit ? (stretch ? S.stitch.sewing : S.stitch.overlocker) : K.stitch[machine]],
    list: d.pieces.map((p) => ({ no: p.no, name: name(p.id), cuts: p.cut.map((q) => t.cut(q.count, t.cloth[q.cloth], !!p.fold, !!q.pair)) })),
    cutting: { plan, picture: cutting, text: [plan.open ? K.open : plan.single ? K.single : K.double, ...(plan.turned ? [K.turned] : [])].join(' ') },
  }
}
