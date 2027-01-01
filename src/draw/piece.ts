import { cm, type Dict } from '../i18n'
import type { Lang } from '../app/store'
import { add, along, area, length, lineX, mul, pt, sub, unit, type Box, type Pt } from '../pattern/geom'
import { bounds } from '../pattern/geom'
import { cutLine, notchMarks, outline, pieceName, type Piece } from '../pattern/piece'
import { textWidth, wrap, type Prim } from './prims'

export interface PieceContext {
  t: Dict; lang: Lang
  /** Draw cutting lines with the allowance, or only the sewing lines. */
  allowance: boolean
  owner: string
  date: string
  /** Line weight multiplier for small views. */
  line?: number
  fill?: boolean
  /** Lettering size multiplier for the screen. */
  text?: number
  /** Overview: one large name per piece instead of the small print. */
  brief?: boolean
}

/** One pattern piece as it is printed, in mm, in the piece's own coordinates. */
export function drawPiece(p: Piece, c: PieceContext): { prims: Prim[]; box: Box } {
  const { t } = c, k = c.line ?? 1, big = p.id === 'front' || p.id === 'back' || p.id === 'sleeve', z = big ? c.text ?? 1 : 1, out: Prim[] = []
  const sewn = outline(p), cut = c.allowance ? cutLine(p) : sewn
  const box = bounds([...cut, ...sewn])
  out.push({ k: 'line', pts: cut, close: true, stroke: 'ink', w: 0.5 * k, fill: c.fill ? 'paper' : undefined })
  if (c.allowance) for (const e of p.edges) if (e.sa > 0) out.push({ k: 'line', pts: e.pts, stroke: e.hem ? 'soft' : 'ink', w: 0.3 * k, dash: e.hem ? [10, 2, 2, 2] : [4, 2.5] })

  // Names along the edges help to find what belongs together.
  const sign = area(sewn) > 0 ? 1 : -1
  const names = t.sheet.edges as Record<string, string>
  const small = Math.min(box.x1 - box.x0, box.y1 - box.y0) < 105
  const beside = (pts: Pt[], s: string, size: number, off: number, at = 0.5) => {
    const q = along(pts, length(pts) * at)
    if (textWidth(s, size) > length(pts) * 0.95) return
    const inward = pt(-q.t.y * sign, q.t.x * sign)
    let angle = (Math.atan2(q.t.y, q.t.x) * 180) / Math.PI
    const flip = angle > 90 || angle <= -90
    if (flip) angle += 180
    // Text stands on its baseline, so keep the same clear distance on either side.
    const down = flip ? pt(q.t.y, -q.t.x) : pt(-q.t.y, q.t.x)
    const pos = add(add(q.p, mul(inward, off + size / 2)), mul(down, size * 0.35))
    out.push({ k: 'text', at: pos, s, size, angle, anchor: 'middle', tone: 'soft' })
  }
  for (const e of p.edges) {
    if (e.hem) beside(e.pts, t.sheet.hem, 4.5 * z, 3)
    // Only strips are gathered along their top.
    else if (names[e.name] && (e.name !== 'top' || /tier|ruffle/.test(p.id)) && (!small || p.id === 'collar')) beside(e.pts, names[e.name], small ? 3.4 : 4.5 * z, p.gathered && e.name === 'top' ? 5 : 3, e.name === 'side' || e.name === 'armhole' ? 0.42 : e.name === 'centre' ? 0.35 : 0.5)
  }

  // Gathering: a wavy line along the edge.
  if (p.gathered) {
    const e = p.edges.find((q) => q.name === 'top')!, L = length(e.pts), n = Math.max(6, Math.round(L / 4))
    out.push({ k: 'line', pts: Array.from({ length: n + 1 }, (_, i) => { const q = along(e.pts, (L * i) / n); return add(q.p, mul(pt(-q.t.y * sign, q.t.x * sign), i % 2 ? 3.6 : 1.8)) }), stroke: 'ink', w: 0.3 * k })
  }

  // Fold: a bracket with arrows pointing at the edge.
  if (p.fold) {
    const f = p.edges.find((e) => e.name === p.fold)!, a = f.pts[0], b = f.pts[f.pts.length - 1]
    const d = unit(sub(b, a)), inn = pt(-d.y * sign, d.x * sign), L = length([a, b]), m = Math.min(28, L * 0.16), off = Math.min(11, L * 0.16)
    const A = add(a, mul(d, m)), B = add(b, mul(d, -m))
    const bar = [A, add(A, mul(inn, off)), add(B, mul(inn, off)), B]
    out.push({ k: 'line', pts: bar, stroke: 'ink', w: 0.45 * k })
    for (const q of [A, B]) out.push({ k: 'line', pts: [q, add(q, add(mul(inn, 4), mul(d, 1.6))), add(q, add(mul(inn, 4), mul(d, -1.6)))], close: true, fill: 'ink' })
    const size = Math.min(5 * z, L * 0.09)
    if (textWidth(t.sheet.fold, size) < L - 2 * m) beside(f.pts, t.sheet.fold, size, off + 1.5)
    else beside(f.pts, t.sheet.fold, Math.max(2.6, size * 0.75), off + 1)
  }

  // Grainline
  const [g0, g1] = p.grain, gd = unit(sub(g1, g0)), gn = pt(-gd.y, gd.x), gl = length([g0, g1]), ah = Math.min(5, gl * 0.2)
  out.push({ k: 'line', pts: [g0, g1], stroke: 'ink', w: 0.4 * k })
  for (const [q, s] of [[g0, 1], [g1, -1]] as const) out.push({ k: 'line', pts: [q, add(q, add(mul(gd, ah * s), mul(gn, ah * 0.36))), add(q, add(mul(gd, ah * s), mul(gn, -ah * 0.36)))], close: true, fill: 'ink' })
  if (gl > 60) { const at = add(add(g0, mul(gd, gl * 0.5)), pt(-2.2, 0)); out.push({ k: 'text', at, s: t.sheet.grain, size: 4 * z, angle: -90, anchor: 'middle', tone: 'soft' }) }

  for (const n of notchMarks(p)) {
    const side = pt(-n.out.y, n.out.x), len = c.allowance && n.sa > 0 ? n.sa : 5
    if (n.note) { const r = Math.abs(n.out.x) > Math.abs(n.out.y); if (r) out.push({ k: 'text', at: add(n.at, pt(-Math.sign(n.out.x) * 3, 1.3)), s: t.sheet.zipEnd, size: 3.8 * z, anchor: n.out.x < 0 ? 'start' : 'end', tone: 'soft' }) }
    for (const s of n.double ? [-2, 2] : [0]) { const a = add(n.at, mul(side, s)); out.push({ k: 'line', pts: [a, add(a, mul(n.out, len))], stroke: 'ink', w: 0.6 * k }) }
  }
  for (const m of p.marks) {
    if (m.kind === 'button') out.push({ k: 'dot', at: m.at, r: m.d / 2, stroke: 'soft', w: 0.3 * k })
    else if (m.kind === 'buttonhole') {
      const d = m.vertical ? pt(0, m.len / 2) : pt(m.len / 2, 0), e = m.vertical ? pt(1.6, 0) : pt(0, 1.6)
      out.push({ k: 'line', pts: [sub(m.at, d), add(m.at, d)], stroke: 'ink', w: 0.5 * k })
      for (const q of [sub(m.at, d), add(m.at, d)]) out.push({ k: 'line', pts: [sub(q, e), add(q, e)], stroke: 'ink', w: 0.5 * k })
    } else if (m.kind === 'dart') {
      out.push({ k: 'line', pts: [m.a, m.tip, m.b], stroke: 'ink', w: 0.35 * k, dash: [4, 2.5] }, { k: 'line', pts: [mul(add(m.a, m.b), 0.5), m.tip], stroke: 'soft', w: 0.25 * k, dash: [10, 2, 2, 2] }, { k: 'dot', at: m.tip, r: 1.2, stroke: 'ink', w: 0.3 * k })
    } else {
      out.push({ k: 'line', pts: [m.from, m.to], stroke: 'soft', w: 0.35 * k, dash: [10, 2, 2, 2] })
      const mid = mul(add(m.from, m.to), 0.5), up = Math.abs(m.to.y - m.from.y) > Math.abs(m.to.x - m.from.x)
      // The label sits near the end, clear of the title in the middle.
      const q = up ? pt(m.from.x - 1.6, m.from.y + (m.to.y - m.from.y) * 0.82) : pt(m.from.x + Math.abs(m.to.x - m.from.x) * 0.16, mid.y - 1.2)
      const s = m.label === 'centre' ? t.sheet.centreLine : m.label === 'foldLine' ? t.sheet.foldLine : m.label === 'pocket' ? t.sheet.pocket : ''
      if (s) out.push({ k: 'text', at: q, s, size: 2.8, angle: up ? -90 : 0, anchor: 'middle', tone: 'soft' })
    }
  }

  if (c.brief) {
    const s = `${p.no} ${pieceName(p, t.piece, c.lang)}`, upright = p.id === 'placket', [l, r] = clearSpan(sewn, p), across = upright ? box.y1 - box.y0 : r - l
    const size = Math.min(30, (across * 0.86) / textWidth(s, 1), freeHeight(sewn, p.labelAt, upright ? -90 : 0) * 0.5)
    const at = upright ? pt(p.labelAt.x + size * 0.35, (box.y0 + box.y1) / 2) : pt((l + r) / 2, p.labelAt.y + size * 0.35)
    return { prims: [...out.filter((q) => q.k !== 'text'), { k: 'text', at, s, size, bold: true, anchor: 'middle', angle: upright ? -90 : 0 }], box }
  }

  // ---- Title block, sized to the room the piece offers
  const name = `${p.no}  ${pieceName(p, t.piece, c.lang)}`
  const cuts = p.cut.map((q) => t.cut(q.count, t.cloth[q.cloth], !!p.fold, !!q.pair))
  const sa = p.edges.find((e) => e.sa > 0 && !e.hem)?.sa ?? 0
  const note = c.allowance && sa === 6 && p.edges.some(e => !e.sa && e.name !== p.fold) ? t.sheet.bound : c.allowance ? t.sheet.allowanceIn(cm(c.lang, sa) + ' cm') : t.sheet.allowanceOut
  const [left, right] = clearSpan(sewn, p), mid = p.id === 'placket' ? p.labelAt.x : (left + right) / 2
  const most = ({ innerCup: 110, outerCup: 110, gusset: 90, front: 150, back: 150, sleeve: 220 + (z - 1) * 40, collar: 130, neckband: 150, placket: 120, waistband: 220, cuff: 130, armband: 200, band: 220, ruffle: 220, tier1: 220, tier2: 220, tier3: 220, tier4: 220 } as Record<string, number>)[p.id] ?? 170, room = p.id === 'placket' ? most : Math.min(most, (right - left) * 0.94)
  const title = big ? 9 * z : 4.2, body = big ? 4.6 * z : 2.9, angle = p.id === 'placket' ? -90 : 0
  const who = [c.owner, c.date].filter(Boolean).join(', ')
  const lines: { s: string; size: number; bold?: boolean }[] = p.id === 'placket' || /band|cuff|ruffle|tier/.test(p.id)
    ? [{ s: name, size: title, bold: true }, ...wrap(cuts.join(', '), body, room).map((s) => ({ s, size: body })), ...wrap([note, who].filter(Boolean).join('. '), body, room).map((s) => ({ s, size: body }))]
    : [{ s: name, size: title, bold: true }, ...cuts.flatMap((s) => wrap(s, body, room)).map((s) => ({ s, size: body })), ...wrap(note, body, room).map((s) => ({ s, size: body })), ...(who ? wrap(who, body, room).map((s) => ({ s, size: body })) : [])]
  const H = lines.reduce((s, l) => s + l.size * 1.35, 0), free = freeHeight(sewn, p.labelAt, angle)
  const fit = Math.min(1, (free * 0.86) / H, room / textWidth(name, title))
  let y = -(H * fit) / 2
  for (const l of lines) {
    y += l.size * 1.35 * fit
    const r = angle ? pt(p.labelAt.x + y - l.size * 0.3 * fit, p.labelAt.y) : pt(mid, p.labelAt.y + y - l.size * 0.3 * fit)
    out.push({ k: 'text', at: r, s: l.s, size: l.size * fit, bold: l.bold, anchor: 'middle', angle })
  }
  return { prims: out, box }
}

/** Clear height through the label position, square to the writing. */
function freeHeight(poly: Pt[], at: Pt, angle: number): number {
  const d = angle ? pt(1, 0) : pt(0, 1)
  let lo = Infinity, hi = Infinity
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], x = lineX(at, d, a, sub(b, a))
    if (!x) continue
    const u = Math.abs(b.x - a.x) > Math.abs(b.y - a.y) ? (x.x - a.x) / (b.x - a.x) : (x.y - a.y) / (b.y - a.y)
    if (u < 0 || u > 1) continue
    const s = (x.x - at.x) * d.x + (x.y - at.y) * d.y
    if (s < 0) lo = Math.min(lo, -s); else hi = Math.min(hi, s)
  }
  return Number.isFinite(lo + hi) ? 2 * Math.min(lo, hi) : 30
}

/** Room for the title across the piece: between the grainline and the seam, also where the seam curves in. */
export function clearSpan(poly: Pt[], p: Pick<Piece, 'labelAt' | 'grain'>): [number, number] {
  const { x, y } = p.labelAt, tall = Math.min(22, freeHeight(poly, p.labelAt, 0) * 0.3)
  let lo = -Infinity, hi = Infinity
  for (const h of [y - tall, y, y + tall]) for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length]
    if (a.y === b.y || (a.y - h) * (b.y - h) > 0) continue
    const at = a.x + ((h - a.y) / (b.y - a.y)) * (b.x - a.x)
    if (at < x) lo = Math.max(lo, at); else hi = Math.min(hi, at)
  }
  const [g0, g1] = p.grain
  if (Math.abs(g0.x - g1.x) < 1 && Math.min(g0.y, g1.y) < y + tall && Math.max(g0.y, g1.y) > y - tall) { if (g0.x < x) lo = Math.max(lo, g0.x + 5); else hi = Math.min(hi, g0.x - 9) }
  return Number.isFinite(hi - lo) ? [lo, hi] : [x - 50, x + 50]
}
