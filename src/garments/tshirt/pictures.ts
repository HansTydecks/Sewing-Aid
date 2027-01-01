import type { Cutting } from '../../draw/layout'
import { clearSpan } from '../../draw/piece'
import type { Picture, Prim, Tone } from '../../draw/prims'
import { add, along, bezier, bounds, length, lerp, mul, pt, sub, unit, type Box, type Pt } from '../../pattern/geom'
import type { Edge } from '../../pattern/piece'
import type { TshirtDraft } from './draft'

/** Drawing units across one picture. Line weights and text sizes are given in these units. */
const W = 120
const STITCH = { stroke: 'sew' as Tone, w: 0.9, dash: [2.4, 1.3] }

/** Fits shapes given in millimetres of cloth into a picture; weights stay as they are. */
function frame(prims: Prim[], b: Box, pad = 6): Picture {
  const s = (W - 2 * pad) / (b.x1 - b.x0), m = (p: Pt) => pt((p.x - b.x0) * s + pad, (p.y - b.y0) * s + pad)
  return { w: W, h: (b.y1 - b.y0) * s + 2 * pad, prims: prims.map((p) => (p.k === 'line' ? { ...p, pts: p.pts.map(m) } : { ...p, at: m(p.at) })) }
}
const shape = (pts: Pt[], fill: Tone, w = 0.5): Prim => ({ k: 'line', pts, close: true, fill, stroke: 'ink', w })
const line = (pts: Pt[], stroke: Tone = 'ink', w = 0.5, dash?: number[]): Prim => ({ k: 'line', pts, stroke, w, dash })
const sew = (pts: Pt[]): Prim => ({ k: 'line', pts, ...STITCH })
const text = (at: Pt, s: string, size = 4.2, anchor: 'start' | 'middle' | 'end' = 'middle'): Prim => ({ k: 'text', at, s, size, anchor })
const pin = (at: Pt): Prim[] => [{ k: 'dot', at, r: 1.5, fill: 'pin' }]
const arrow = (a: Pt, b: Pt, head = 12): Prim[] => {
  const d = unit(sub(b, a)), n = pt(-d.y, d.x)
  return [line([a, b], 'pin', 0.9), { k: 'line', pts: [b, add(b, add(mul(d, -head), mul(n, head * 0.45))), add(b, add(mul(d, -head), mul(n, -head * 0.45)))], close: true, fill: 'pin' }]
}
const poly = (e: Edge[]) => e.flatMap((x) => x.pts.slice(0, -1))
const mirror = (p: Pt[]) => p.map((q) => pt(-q.x, q.y)).reverse()
const shift = (p: Pt[], dx: number, dy: number) => p.map((q) => pt(q.x + dx, q.y + dy))
const grow = (b: Box, l: number, t: number, r: number, d: number): Box => ({ x0: b.x0 - l, y0: b.y0 - t, x1: b.x1 + r, y1: b.y1 + d })

/** The sewn shirt laid flat, as a technical drawing. */
function flat(d: TshirtDraft) {
  const E = (p: 'front' | 'back', n: string) => d.shell[p].find((e) => e.name === n)!.pts
  const front = poly(d.shell.front), back = poly(d.shell.back)
  const neckF = [...mirror(E('front', 'necklineR')), ...E('front', 'necklineR').slice(1)], neckB = [...mirror(E('back', 'necklineR')), ...E('back', 'necklineR').slice(1)]
  const hole = E('front', 'armholeR'), sh = hole[0], under = hole[hole.length - 1]
  // The arm is lifted until the lower end of the cuff clears the side seam.
  const bare = d.options.sleeve === 'none', len = bare ? 1 : d.finished.sleeve, cuff = d.finished.cuff / 2
  let a = 48, dir = pt(1, 0), top = sh, low = sh
  do { a -= 2; const r = (a * Math.PI) / 180; dir = pt(Math.cos(r), Math.sin(r)); top = add(sh, mul(dir, len)); low = add(top, mul(pt(-dir.y, dir.x), cuff)) } while (low.x < under.x + 30 && a > 8)
  const sleeve = [...bezier(sh, add(sh, mul(unit(sub(top, sh)), len * 0.3)), lerp(sh, top, 0.7), top, 12), low, ...[...hole].reverse()]
  const side = E('front', 'sideR'), hem = E('front', d.options.hemStyle === 'rib' ? 'ribR' : 'hemR')
  return { front, back, neckF, neckB, hole, sleeve, cuff: [top, low], underarm: [low, under], dir, side, hemY: hem[0].y, hemX: hem[0].x, bottom: [...hem, ...mirror(hem).slice(1)], E, bare, box: bounds([...front, ...back, ...(bare ? [] : [...sleeve, ...mirror(sleeve)]), pt(0, d.finished.length)]) }
}

/** Runs parallel to a line, moved by d to its left. */
const offset = (pts: Pt[], d: number) => pts.map((p, i) => { const t = unit(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)])); return pt(p.x + t.y * d, p.y - t.x * d) })

/** Band and collar on a worn neckline, back part first so that the front covers it. */
function neckTrim(d: TshirtDraft, f: ReturnType<typeof flat>, fill: Tone): Prim[] {
  const o = d.options, w = o.bandWidth
  if (o.collar) return collarWorn(d, f, fill)
  if (o.neckline === 'high' || o.neckline === 'roll') return standWorn(d, f, fill)
  const ring = (pts: Pt[]) => [...pts, ...offset(pts, w).reverse()]
  const pw = o.placket ? o.placketWidth / 2 : 0
  const right = f.neckF.filter((p) => p.x >= pw), left = mirror(right)
  return [shape(ring(f.neckB), fill), ...(o.placket ? [shape(ring(right), fill), shape(ring(left), fill)] : [shape(ring(f.neckF), fill)])]
}
/** A band that stands up round the neck. Folded over, it also covers its own seam. */
function standWorn(d: TshirtDraft, f: ReturnType<typeof flat>, fill: Tone): Prim[] {
  const w = d.options.bandWidth, roll = d.options.neckline === 'roll', n = f.neckF[f.neckF.length - 1], x = n.x - w * 0.12, y = n.y - w
  const rim = (dip: number) => bezier(pt(x, y), pt(x * 0.5, y + dip), pt(-x * 0.5, y + dip), pt(-x, y), 16)
  const low = roll ? offset(f.neckF, -7) : f.neckF
  return [shape([...rim(-9), ...[...rim(16)].reverse()], roll ? fill : 'wrong'), shape([...low, ...rim(16)], fill)]
}
function collarWorn(d: TshirtDraft, f: ReturnType<typeof flat>, fill: Tone): Prim[] {
  const o = d.options, c = pt(0, d.finished.neckDepth), p = f.E('front', 'necklineR'), n = p[p.length - 1]
  const roll = pt(n.x + 2, n.y - o.collarHeight * 0.42), fall = pt(n.x + o.collarHeight * 0.55, n.y + o.collarHeight * 0.34)
  const tip = add(c, pt(o.collarPoint * 0.62, o.collarPoint * 0.78))
  const leaf = [...bezier(c, lerp(c, roll, 0.35), pt(roll.x, lerp(c, roll, 0.7).y), roll, 12), ...bezier(roll, pt(roll.x + 8, roll.y + 4), pt(fall.x - 2, fall.y - 12), fall, 8).slice(1), tip]
  const inner = [...bezier(pt(-roll.x, roll.y), pt(-roll.x * 0.5, roll.y - 7), pt(roll.x * 0.5, roll.y - 7), roll, 12), ...[...f.neckB].reverse()]
  return [shape(inner, 'wrong'), shape(leaf, fill), shape(mirror(leaf), fill)]
}
function buttons(d: TshirtDraft): Prim[] {
  const o = d.options, top = d.finished.neckDepth, pw = o.placketWidth / 2
  if (!o.placket) return []
  return [shape([pt(-pw, top - 1), pt(pw, top - 1), pt(pw, top + o.placketLength), pt(-pw, top + o.placketLength)], 'rib'), ...d.buttons.map((y): Prim => ({ k: 'dot', at: pt(0, top + y), r: 1.3, fill: 'paper', stroke: 'ink', w: 0.4 }))]
}

/** Ribbing at hem, cuffs and armholes as it looks on the finished garment. */
function edging(d: TshirtDraft, f: ReturnType<typeof flat>, fill: Tone = 'rib'): { behind: Prim[]; front: Prim[] } {
  const o = d.options, out: Prim[] = [], behind: Prim[] = []
  if (o.hemStyle === 'rib') { const y = f.hemY, h = o.hemRib, x = d.finished.hemWidth / 4; const low = f.bottom.map((p) => pt((p.x / f.hemX) * x, p.y + h)); out.push(shape([...f.bottom, pt(-x, y + h * 0.25), ...[...low].reverse(), pt(x, y + h * 0.25)], fill)) }
  if (f.bare) {
    const w = d.finished.armBand, ring = (hole: Pt[]) => [...hole, ...offset(hole, w).reverse()], fr = ring(f.hole), ba = ring(f.E('back', 'armholeR'))
    behind.push(shape(ba, fill), shape(mirror(ba), fill)); out.push(shape(fr, fill), shape(mirror(fr), fill))
  } else if (o.cuffStyle === 'rib') {
    const c = [...f.cuff, ...f.cuff.map((p) => add(p, mul(f.dir, -o.cuffRib))).reverse()]
    out.push(shape(c, fill), shape(mirror(c), fill))
  }
  return { behind, front: out }
}

function worn(d: TshirtDraft, extra: (f: ReturnType<typeof flat>) => Prim[] = () => [], sleeves = true): Picture {
  const f = flat(d), edge = edging(d, f)
  return frame([
    shape(f.back, 'wrong'), ...edge.behind, ...(sleeves && !f.bare ? [shape(f.sleeve, 'right'), shape(mirror(f.sleeve), 'right')] : []), shape(f.front, 'right'),
    ...edge.front, ...buttons(d), ...neckTrim(d, f, 'rib'), ...extra(f),
  ], sleeves ? grow(f.box, f.bare ? 30 : 0, d.options.collar ? 30 : 15 + (d.options.neckline === 'high' || d.options.neckline === 'roll' ? d.options.bandWidth : 0), f.bare ? 30 : 0, 0) : grow(bounds([...f.front, ...f.back]), 0, 15, 0, 0), 5)
}

/** One picture per sewing step, drawn from this very pattern. */
export const pictures = {
  done: (d: TshirtDraft) => worn(d),

  interface: (d: TshirtDraft): Picture => {
    const w = d.options.placketWidth, L = d.options.placketLength, two = [0, w * 4.2]
    return frame(two.flatMap((x, i): Prim[] => i
      ? [shape([pt(x, 0), pt(x + w, 0), pt(x + w, L), pt(x, L)], 'right'), line([pt(x, 0), pt(x, L)], 'ink', 1)]
      : [shape([pt(x, 0), pt(x + 2 * w, 0), pt(x + 2 * w, L), pt(x, L)], 'wrong'), { k: 'line', pts: [pt(x + 3, 3), pt(x + 2 * w - 3, 3), pt(x + 2 * w - 3, L - 3), pt(x + 3, L - 3)], close: true, fill: 'iron' }, line([pt(x + w, 0), pt(x + w, L)], 'ink', 0.5, [3, 1.5])]
    ).concat(arrow(pt(w * 2.5, L / 2), pt(w * 3.7, L / 2), w * 0.3)), { x0: -w * 1.2, y0: 0, x1: w * 6.4, y1: L })
  },

  collarMake: (d: TshirtDraft): Picture => {
    const c = d.collarShell!, p = poly(c), E = (n: string) => c.find((e) => e.name === n)!.pts, b = bounds(p)
    return frame([shape(p, 'wrong'), sew([...E('outerR'), ...E('pointR').slice(1)]), sew([...E('pointL'), ...E('outerL').slice(1)])], b)
  },

  placket: (d: TshirtDraft, stage: 'cut' | 'sew' | 'turn'): Picture => {
    const f = flat(d), o = d.options, pw = o.placketWidth / 2, L = o.placketLength, top = d.finished.neckDepth, y1 = top + L, sa = Math.min(o.sa, pw - 4)
    const R = Math.max(95, L * 0.72), box: Box = { x0: -R, y0: top - 42, x1: R, y1: y1 + 32 }
    const opening = [pt(-pw, top), pt(pw, top), pt(pw, y1), pt(-pw, y1)], out: Prim[] = [shape(f.front, 'right')]
    if (stage === 'cut') {
      const slot = pw - sa
      out.push({ k: 'line', pts: opening, close: true, stroke: 'ink', w: 0.5, dash: [2, 1.2] }, shape([pt(-slot, top - 6), pt(slot, top - 6), pt(slot, y1 - sa), pt(-slot, y1 - sa)], 'paper', 0.4))
      for (const s of [-1, 1]) out.push(line([pt(s * slot, y1 - sa), pt(s * pw, y1)], 'pin', 1.3))
    } else if (stage === 'sew') {
      out.push({ k: 'line', pts: opening, close: true, fill: 'paper', stroke: 'ink', w: 0.4 })
      for (const s of [-1, 1]) {
        const a = s * (pw - sa), b = a + s * 2 * o.placketWidth
        out.push(shape([pt(a, top - 8), pt(b, top - 8), pt(b, y1 + 15), pt(a, y1 + 15)], 'wrong'), sew([pt(s * pw, top - 4), pt(s * pw, y1)]), { k: 'dot', at: pt(s * pw, y1), r: 1.2, fill: 'sew' })
      }
    } else {
      out.push(shape(opening, 'rib'), sew([pt(-pw + 2.5, top), pt(-pw + 2.5, y1 - 3), pt(pw - 2.5, y1 - 3), pt(pw - 2.5, top)]), line([pt(-pw + 2.5, y1 - 14), pt(pw - 2.5, y1 - 14)], 'sew', 0.9, [2.4, 1.3]))
    }
    return frame(out, box, 0)
  },

  shoulders: (d: TshirtDraft): Picture => {
    const f = flat(d), s = f.E('front', 'shoulderR')
    return frame([shape(shift(f.back, 0, -7), 'right'), shape(f.front, 'wrong'), sew(s), sew(mirror(s))], grow(bounds(f.front), 0, 10, 0, 0), 5)
  },

  band: (d: TshirtDraft): Picture => {
    const nb = d.shell.neckband, w = d.options.bandWidth, L = bounds(poly(nb)).x1, v = d.options.neckline === 'v', roll = d.options.neckline === 'roll' ? 2 : 1, open = d.options.placket
    const sa = d.options.sa, h = w * 2 * roll + 2 * sa, len = L * 0.9
    const nip = v ? nb.find((e) => e.name === 'endR')!.pts.reduce((m, p) => Math.max(m, L - p.x), 0) : 0
    const end = v ? [pt(len, 0), pt(len - nip, h / 2), pt(len, h)] : [pt(len, 0), pt(len, h)]
    const one: Prim[] = open
      ? [shape([pt(0, 0), pt(len, 0), pt(len, h / 2), pt(0, h / 2)], 'wrong'), line([pt(0, 0), pt(len, 0)], 'ink', 1.1), sew([pt(sa, 0), pt(sa, h / 2)]), sew([pt(len - sa, 0), pt(len - sa, h / 2)])]
      : [shape([pt(0, 0), ...end, pt(0, h)], 'wrong'), line([pt(0, 0), pt(0, h)], 'ink', 1.1), sew(end.map((p) => pt(p.x - sa, p.y)))]
    const y = (open ? h / 2 : h) + 34
    const two: Prim[] = open
      ? [shape([pt(sa, y), pt(len - sa, y), pt(len - sa, y + w + sa), pt(sa, y + w + sa)], 'right'), line([pt(sa, y), pt(len - sa, y)], 'ink', 1.1)]
      : [{ k: 'line', pts: oval(len / 2, y + 30, len * 0.36, 26), close: true, fill: 'wrong', stroke: 'ink', w: 0.5 }, { k: 'line', pts: [...arc(len / 2, y + 30, len * 0.36, 26), ...arc(len / 2, y + 30 + w, len * 0.36, 26).reverse()], close: true, fill: 'right', stroke: 'ink', w: 0.5 }, ...[0, 0.5, 1].flatMap((t) => pin(arc(len / 2, y + 30 + w, len * 0.36, 26)[Math.round(t * 24)]))]
    return frame([...one, ...two], { x0: 0, y0: 0, x1: len, y1: open ? y + w + sa : y + 30 + w + 26 })
  },

  neckline: (d: TshirtDraft): Picture => {
    const f = flat(d), o = d.options, sa = o.sa, low = d.finished.neckDepth + 70, R = Math.max(f.hole[0].x + 10, low * 0.9)
    const box: Box = { x0: -R, y0: -48, x1: R, y1: low }, pw = o.placket ? o.placketWidth / 2 : 0
    const out: Prim[] = [shape(f.back, 'wrong'), shape(f.front, 'right')]
    if (o.placket) out.push(...buttons(d).slice(0, 1))
    const front = o.placket && !o.collar ? [f.neckF.filter((p) => p.x <= -pw), f.neckF.filter((p) => p.x >= pw)] : [f.neckF]
    if (o.collar) out.push(...collarWorn(d, f, 'rib'), sew(offset(f.neckB, -2)))
    else {
      const ring = (pts: Pt[]) => shape([...pts, ...offset(pts, -(o.bandWidth + sa) * 0.9).reverse()], 'rib')
      out.push(ring(f.neckB), ...front.map(ring), ...[f.neckB, ...front].map((p) => sew(offset(p, -sa * 0.9))))
      const q = o.placket ? [f.neckF.find((p) => p.x >= pw)!, pt(-f.neckF.find((p) => p.x >= pw)!.x, f.neckF.find((p) => p.x >= pw)!.y)] : [f.neckF[(f.neckF.length - 1) / 2]]
      out.push(...[...q, f.neckB[(f.neckB.length - 1) / 2], f.neckF[0], f.neckF[f.neckF.length - 1]].flatMap(pin))
    }
    return frame(out, box, 0)
  },

  sleeve: (d: TshirtDraft): Picture => {
    const S = d.shell.sleeveR, f = flat(d), sh = f.E('front', 'shoulderR'), a = sh[0], b = sh[1], ax = unit(sub(b, a)), n = pt(-ax.y, ax.x)
    // Opened out at the shoulder: the front below the seam, the back above it, turned so that the seam lies level.
    const loc = (p: Pt, up: number): Pt => { const q = sub(p, a); return pt(q.x * ax.x + q.y * ax.y, (q.x * n.x + q.y * n.y) * up) }
    const fr = f.front.filter((p) => p.x >= 0).map((p) => loc(p, 1)), ba = f.back.filter((p) => p.x >= 0).map((p) => loc(p, -1))
    const L = length(sh), gap = 46, sl = poly(S).map((p) => pt(L + gap + p.y, p.x)), cap = [...S.find((e) => e.name === 'capBack')!.pts, ...S.find((e) => e.name === 'capFront')!.pts.slice(1)]
    const reach = d.finished.armholeDepth * 1.25, long = Math.min(d.finished.sleeve, d.finished.capHeight + 130), wide = d.finished.upperArm / 2 + 20
    const holeF = f.E('front', 'armholeR').map((p) => loc(p, 1)), holeB = f.E('back', 'armholeR').map((p) => loc(p, -1))
    const at = (h: Pt[], t: number) => along(h, length(h) * t).p
    const pinAt = (t: number, s: 1 | -1) => { const e = S.find((x) => x.name === (s > 0 ? 'capFront' : 'capBack'))!.pts, l = length(e), q = along(e, s > 0 ? l * t : l * (1 - t)).p; return pt(L + gap + q.y, q.x) }
    return frame([
      shape(fr, 'right'), shape(ba, 'right'), line([pt(0, 0), pt(L, 0)], 'ink', 0.8), shape(sl, 'wrong'),
      sew(offset(cap.map((p) => pt(L + gap + p.y, p.x)), 7)),
      ...arrow(pt(L + gap - 6, 0), pt(L + 6, 0), 14), ...arrow(add(pinAt(0.55, 1), pt(-4, 0)), add(at(holeF, 0.55), pt(6, 0)), 14), ...arrow(add(pinAt(0.55, -1), pt(-4, 0)), add(at(holeB, 0.55), pt(6, 0)), 14),
    ], { x0: -30, y0: -Math.max(reach, wide), x1: L + gap + long, y1: Math.max(reach, wide) }, 0)
  },

  sides: (d: TshirtDraft): Picture => {
    const f = flat(d), seam = f.bare ? f.side : [...f.underarm, ...f.side.slice(1)]
    return frame([shape(f.back, 'right'), ...(f.bare ? [] : [shape(f.sleeve, 'wrong'), shape(mirror(f.sleeve), 'wrong')]), shape(f.front, 'wrong'), sew(seam), sew(mirror(seam))], f.box, 5)
  },

  /** The armhole with its band pinned on, raw edges together. */
  armbands: (d: TshirtDraft): Picture => {
    const f = flat(d), w = d.finished.armBand + d.options.sa, ba = f.E('back', 'armholeR'), ring = (h: Pt[]) => [...h, ...offset(h, -w).reverse()]
    const deep = d.finished.armholeDepth, x = f.hole[0].x, box: Box = { x0: x - deep * 0.85, y0: -25, x1: x + deep * 0.75, y1: deep * 1.45 }
    return frame([shape(f.back, 'wrong'), shape(ring(ba), 'rib'), shape(f.front, 'right'), shape(ring(f.hole), 'rib'), sew(offset(f.hole, -d.options.sa * 0.9)), ...[f.hole[0], f.hole[f.hole.length - 1]].flatMap(pin)], box, 0)
  },

  ribs: (d: TshirtDraft) => worn(d, (f) => {
    const o = d.options, out: Prim[] = []
    if (o.hemStyle === 'rib') out.push(sew(f.bottom))
    if (!f.bare && o.cuffStyle === 'rib') { const c = f.cuff.map((p) => add(p, mul(f.dir, -o.cuffRib))); out.push(sew(c), sew(mirror(c))) }
    return out
  }),

  hems: (d: TshirtDraft) => worn(d, (f) => {
    const h = d.options.hemDepth - 3
    const c = f.cuff.map((p) => add(p, mul(f.dir, -h)))
    return [...(d.options.hemStyle === 'hem' ? [sew(f.bottom.map((p) => pt(p.x, p.y - h)))] : []), ...(!f.bare && d.options.cuffStyle === 'hem' ? [sew(c), sew(mirror(c))] : [])]
  }),

  buttons: (d: TshirtDraft, label: (mm: number) => string): Picture => {
    const o = d.options, f = flat(d), top = d.finished.neckDepth, pw = o.placketWidth / 2, y1 = top + o.placketLength, R = Math.max(95, o.placketLength * 0.72)
    const holes = d.buttons.flatMap((y): Prim[] => { const a = pt(0, top + y - d.buttonhole / 2), b = pt(0, top + y + d.buttonhole / 2); return [line([a, b], 'sew', 1.1), ...[a, b].map((q) => line([pt(q.x - 2.4, q.y), pt(q.x + 2.4, q.y)], 'sew', 1.1))] })
    const marks = [0, ...d.buttons].map((y) => top + y), x = pw + 16
    const dims = marks.slice(1).flatMap((y, i): Prim[] => [line([pt(x - 4, marks[i]), pt(x + 4, marks[i])], 'ink', 0.4), line([pt(x - 4, y), pt(x + 4, y)], 'ink', 0.4), line([pt(x, marks[i]), pt(x, y)], 'ink', 0.4), ...(y - marks[i] > 14 ? [text(pt(x + 6, (y + marks[i]) / 2 + 2.5), label(y - marks[i]), 4, 'start')] : [])])
    return frame([shape(f.front, 'right'), shape([pt(-pw, top), pt(pw, top), pt(pw, y1), pt(-pw, y1)], 'rib'), ...holes, ...dims], { x0: -R, y0: top - 30, x1: R, y1: y1 + 25 }, 0)
  },

  /** Cutting plan on the folded fabric. */
  cutting: (c: Cutting, names: (id: string) => string, fold: string): Picture => {
    const s = W / c.width, out: Prim[] = [shape([pt(0, 0), pt(c.width, 0), pt(c.width, c.length + 20), pt(0, c.length + 20)], 'wrong', 0.3)]
    out.push(line([pt(0, 0), pt(0, c.length + 20)], 'pin', 1.6))
    if (!c.single) out.push(line([pt(c.width, 0), pt(c.width, c.length + 20)], 'pin', 1.6))
    for (const p of c.placed) {
      const [l, r] = clearSpan(p.poly, { labelAt: p.at, grain: length(p.grain) > 90 ? p.grain : [p.at, p.at] }), full = Math.min(4.6, ((r - l) * s * 0.88) / (names(p.id).length * 0.56)), fits = full > 2.8, size = fits ? full : 4, [g0, g1] = p.grain
      out.push(shape(p.poly, 'paper', 0.4), { k: 'text', at: pt((l + r) / 2, p.at.y), s: fits ? names(p.id) : String(p.no), size, anchor: 'middle' })
      if (length([g0, g1]) > 90) out.push(line([g0, g1], 'soft', 0.4), ...[[g0, g1], [g1, g0]].map(([a, q]): Prim => { const d = unit(sub(q, a)); return { k: 'line', pts: [a, add(a, pt(d.x * 16 - d.y * 6, d.y * 16 + d.x * 6)), add(a, pt(d.x * 16 + d.y * 6, d.y * 16 - d.x * 6))], close: true, fill: 'soft' } }))
    }
    const pic = frame(out, { x0: 0, y0: 0, x1: c.width, y1: c.length + 20 }, 7), mid = pic.h / 2
    pic.prims.push({ k: 'text', at: pt(5.2, mid), s: fold, size: 3.8, angle: -90, anchor: 'middle', tone: 'pin' })
    if (!c.single) pic.prims.push({ k: 'text', at: pt(W - 5.2, mid), s: fold, size: 3.8, angle: 90, anchor: 'middle', tone: 'pin' })
    return pic
  },
}

const oval = (x: number, y: number, rx: number, ry: number) => Array.from({ length: 48 }, (_, i) => pt(x + rx * Math.cos((i / 48) * 2 * Math.PI), y + ry * Math.sin((i / 48) * 2 * Math.PI)))
const arc = (x: number, y: number, rx: number, ry: number) => Array.from({ length: 25 }, (_, i) => pt(x - rx * Math.cos((i / 24) * Math.PI), y + ry * Math.sin((i / 24) * Math.PI)))
