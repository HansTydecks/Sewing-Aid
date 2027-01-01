import { pt, type Extra, type Flat, type Pt } from './build'

const FRONT = /^(front[RL]?|legFront[RL]|skirtFront(0|R|L)?)$/

/** Half the width of a drawing at a height. */
export function wideAt(f: Flat[], y: number): number {
  let x = 0
  for (const { poly } of f) poly.forEach((a, i) => { const c = poly[(i + 1) % poly.length]; if (a.y !== c.y && Math.min(a.y, c.y) <= y && Math.max(a.y, c.y) >= y) x = Math.max(x, Math.abs(a.x + ((c.x - a.x) * (y - a.y)) / (c.y - a.y))) })
  return x
}

/** Adds what is sewn on to the drawing of the garment: pockets, trimmings, seams, buttons and belts of the front. */
export function dressFlat(flats: Flat[], extras: Extra[], part: 'upper' | 'lower'): Flat[] {
  const out = [...flats], lines: Pt[][] = [], dots: NonNullable<Flat['dots']> = []
  // The trunk is the tallest shape that lies on both sides of the middle; trousers are two halves.
  const tall = (f: Flat) => Math.max(...f.poly.map((p) => p.y)) - Math.min(...f.poly.map((p) => p.y)), both = flats.filter((f) => f.fill === 'right' && f.poly.some((p) => p.x > 5) && f.poly.some((p) => p.x < -5))
  const body = both.length ? [both.reduce((a, c) => (tall(c) > tall(a) ? c : a))] : flats.filter((f) => f.fill === 'right')
  const mine = (p: string) => FRONT.test(p) && /^front/.test(p) === (part === 'upper')
  // Gathered panels are wider than the drawing: nothing is laid on them there.
  const fits = (pts: Pt[]) => pts.every((p) => Math.abs(p.x) <= wideAt(body, p.y) + 14)
  for (const e of extras) {
    if (e.k === 'patch' && mine(e.panel) && fits(e.poly)) out.push({ poly: e.poly, fill: e.tint === 'trim' ? 'rib' : 'right' })
    else if (e.k === 'line' && mine(e.panel) && fits(e.pts)) lines.push(e.pts)
    else if (e.k === 'buttons' && mine(e.panel)) dots.push(...e.at.map((at) => ({ at, r: e.size / 2 })))
    else if (e.k === 'lacing' && mine(e.panel)) { const n = Math.round((e.y1 - e.y0) / e.gap); for (const s of [1, -1]) lines.push(Array.from({ length: n + 1 }, (_, i) => pt(e.x * s * (i % 2 ? 1 : -1), e.y0 + ((e.y1 - e.y0) * i) / n))) }
    else if (e.k === 'belt' && (e.from === 'neck') === (part === 'upper')) { const w = wideAt(body, e.y + e.h / 2); if (w) out.push({ poly: [pt(-w, e.y), pt(w, e.y), pt(w, e.y + e.h), pt(-w, e.y + e.h)], fill: e.tint === 'main' ? 'right' : 'rib' }) }
  }
  if (lines.length || dots.length) out.push({ poly: [], fill: 'right', lines, dots })
  return out
}
export const lower = (f: Flat[], y: number): Flat[] => f.map((g) => { const m = (p: Pt) => pt(p.x, p.y + y); return { ...g, poly: g.poly.map(m), lines: g.lines?.map((l) => l.map(m)), sewn: g.sewn?.map((l) => l.map(m)), dots: g.dots?.map((d) => ({ ...d, at: m(d.at) })) } })
