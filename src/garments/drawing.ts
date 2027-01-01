import type { Cutting } from '../draw/layout'
import { clearSpan } from '../draw/piece'
import type { Picture, Prim, Tone } from '../draw/prims'
import { add, length, mul, pt, sub, unit, type Box, type Pt } from '../pattern/geom'
import type { Edge } from '../pattern/piece'

/** Drawing units across one picture. Line weights and text sizes are given in these units. */
export const W = 120
export const STITCH = { stroke: 'sew' as Tone, w: 0.9, dash: [2.4, 1.3] }

/** Fits shapes given in millimetres of cloth into a picture; weights stay as they are. */
export function frame(prims: Prim[], b: Box, pad = 6): Picture {
  const s = (W - 2 * pad) / (b.x1 - b.x0), m = (p: Pt) => pt((p.x - b.x0) * s + pad, (p.y - b.y0) * s + pad)
  return { w: W, h: (b.y1 - b.y0) * s + 2 * pad, prims: prims.map((p) => (p.k === 'line' ? { ...p, pts: p.pts.map(m) } : { ...p, at: m(p.at) })) }
}
export const shape = (pts: Pt[], fill: Tone, w = 0.5): Prim => ({ k: 'line', pts, close: true, fill, stroke: 'ink', w })
export const line = (pts: Pt[], stroke: Tone = 'ink', w = 0.5, dash?: number[]): Prim => ({ k: 'line', pts, stroke, w, dash })
export const sew = (pts: Pt[]): Prim => ({ k: 'line', pts, ...STITCH })
export const text = (at: Pt, s: string, size = 4.2, anchor: 'start' | 'middle' | 'end' = 'middle'): Prim => ({ k: 'text', at, s, size, anchor })
export const pin = (at: Pt): Prim[] => [{ k: 'dot', at, r: 1.5, fill: 'pin' }]
export const arrow = (a: Pt, b: Pt, head = 12): Prim[] => {
  const d = unit(sub(b, a)), n = pt(-d.y, d.x)
  return [line([a, b], 'pin', 0.9), { k: 'line', pts: [b, add(b, add(mul(d, -head), mul(n, head * 0.45))), add(b, add(mul(d, -head), mul(n, -head * 0.45)))], close: true, fill: 'pin' }]
}
export const poly = (e: Edge[]) => e.flatMap((x) => x.pts.slice(0, -1))
export const mirror = (p: Pt[]) => p.map((q) => pt(-q.x, q.y)).reverse()
export const shift = (p: Pt[], dx: number, dy: number) => p.map((q) => pt(q.x + dx, q.y + dy))
export const grow = (b: Box, l: number, t: number, r: number, d: number): Box => ({ x0: b.x0 - l, y0: b.y0 - t, x1: b.x1 + r, y1: b.y1 + d })

/** Runs parallel to a line, moved by d to its left. */
export const offset = (pts: Pt[], d: number) => pts.map((p, i) => { const t = unit(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)])); return pt(p.x + t.y * d, p.y - t.x * d) })

export const oval = (x: number, y: number, rx: number, ry: number) => Array.from({ length: 48 }, (_, i) => pt(x + rx * Math.cos((i / 48) * 2 * Math.PI), y + ry * Math.sin((i / 48) * 2 * Math.PI)))
export const arc = (x: number, y: number, rx: number, ry: number) => Array.from({ length: 25 }, (_, i) => pt(x - rx * Math.cos((i / 24) * Math.PI), y + ry * Math.sin((i / 24) * Math.PI)))

/** Cutting plan on the folded fabric. */
export function cuttingPicture(c: Cutting, names: (id: string) => string, fold: string): Picture {
  const s = W / c.width, out: Prim[] = [shape([pt(0, 0), pt(c.width, 0), pt(c.width, c.length + 20), pt(0, c.length + 20)], 'wrong', 0.3)]
  if (!c.open) out.push(line([pt(0, 0), pt(0, c.length + 20)], 'pin', 1.6))
  if (!c.single && !c.open) out.push(line([pt(c.width, 0), pt(c.width, c.length + 20)], 'pin', 1.6))
  for (const p of c.placed) {
    const [l, r] = clearSpan(p.poly, { labelAt: p.at, grain: length(p.grain) > 90 ? p.grain : [p.at, p.at] }), full = Math.min(4.6, ((r - l) * s * 0.88) / (names(p.id).length * 0.56)), fits = full > 2.8, size = fits ? full : 4, [g0, g1] = p.grain
    out.push(shape(p.poly, 'paper', 0.4), { k: 'text', at: pt((l + r) / 2, p.at.y), s: fits ? names(p.id) : String(p.no), size, anchor: 'middle' })
    if (length([g0, g1]) > 90) out.push(line([g0, g1], 'soft', 0.4), ...[[g0, g1], [g1, g0]].map(([a, q]): Prim => { const d = unit(sub(q, a)); return { k: 'line', pts: [a, add(a, pt(d.x * 16 - d.y * 6, d.y * 16 + d.x * 6)), add(a, pt(d.x * 16 + d.y * 6, d.y * 16 - d.x * 6))], close: true, fill: 'soft' } }))
  }
  const pic = frame(out, { x0: 0, y0: 0, x1: c.width, y1: c.length + 20 }, 7), mid = pic.h / 2
  if (!c.open) pic.prims.push({ k: 'text', at: pt(5.2, mid), s: fold, size: 3.8, angle: -90, anchor: 'middle', tone: 'pin' })
  if (!c.single && !c.open) pic.prims.push({ k: 'text', at: pt(W - 5.2, mid), s: fold, size: 3.8, angle: 90, anchor: 'middle', tone: 'pin' })
  return pic
}
