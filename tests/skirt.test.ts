import { describe, expect, it } from 'vitest'
import { measurementsOf, type Measurements } from '../src/body/measurements'
import { nest } from '../src/draw/layout'
import { BASES, guideOf } from '../src/garments'
import { entryOf } from '../src/garments/catalogue'
import { draftSkirt, type SkirtDraft } from '../src/garments/skirt/draft'
import { isPanel, isRound, SKIRT_DEFAULTS, type SkirtOptions } from '../src/garments/skirt/options'
import { dicts } from '../src/i18n'
import { bounds, length, type Pt } from '../src/pattern/geom'
import { cutLine } from '../src/pattern/piece'

/** Repeatable random numbers. */
function dice(seed: number) {
  let s = seed
  const next = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32 }
  return { between: (a: number, b: number) => a + (b - a) * next(), of: <T>(a: readonly T[]) => a[Math.floor(next() * a.length)] }
}
function sample(seed: number): { m: Measurements; o: SkirtOptions; width: number } {
  const d = dice(seed), waist = d.between(580, 1400), hip = waist * d.between(1.02, 1.42), c = BASES.skirt.choices
  const m = measurementsOf({ id: '', name: '', figure: d.of(['female', 'male']), measured: d.of([true, false]) ? { hipDepth: d.between(150, 260) } : {}, required: { height: d.between(1450, 2000), chest: waist * 1.15, waist, hip: Math.min(1650, hip) } })
  return {
    m, width: d.of([1100, 1400, 1500, 1600]), o: {
      ...SKIRT_DEFAULTS, cloth: d.of(c.cloth!), stretch: Math.round(d.between(0, 70)), shape: d.of(c.shape!), closing: d.of(c.closing!), fit: d.of(c.fit!), lengthTo: d.of(c.lengthTo!), lengthAdj: d.between(-200, 200),
      flare: d.between(-200, 900), shorter: d.of([0, d.between(50, 400)]), ruffle: d.of([0, d.between(60, 350)]), tiers: d.of([2, 3, 4]), fullness: d.between(20, 100), slit: d.of([0, d.between(50, 400)]),
      bandHeight: d.between(15, 80), hemDepth: d.between(10, 50), sa: d.between(6, 20), buttonCount: d.of([1, 2, 6, 10]),
    },
  }
}
const cases = Array.from({ length: 250 }, (_, i) => sample(i + 1))
const edge = (d: SkirtDraft, panel: string, name: string) => d.shell[panel].find((e) => e.name === name)!
/** Do any two sides of an outline cross? Shared corners do not count. */
function crosses(p: Pt[], q: Pt[] = p): boolean {
  const side = (a: Pt, b: Pt, c: Pt) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
  for (let i = 0; i < p.length; i++) for (let j = p === q ? i + 2 : 0; j < q.length; j++) {
    if (p === q && i === 0 && j === q.length - 1) continue
    const a = p[i], b = p[(i + 1) % p.length], c = q[j], e = q[(j + 1) % q.length]
    if (side(a, b, c) * side(a, b, e) < -1e-3 && side(c, e, a) * side(c, e, b) < -1e-3) return true
  }
  return false
}

describe('skirt pattern', () => {
  it('sewn edges are equally long, or gathered by the stated amount', () => {
    for (const { m, o, width } of cases) {
      const d = draftSkirt(m, o, width), k = 1 + d.options.fullness / 100
      for (const { a, b } of d.seams) {
        const la = length(edge(d, a.panel, a.edge).pts), lb = length(edge(d, b.panel, b.edge).pts), gathered = /^(low)/.test(a.edge)
        // An elastic waistband is drawn as it is worn; its cut length is checked below.
        if (b.panel === 'band' && a.panel !== 'band') { if (d.options.closing !== 'elastic') expect(lb).toBeCloseTo(la, 0); continue }
        expect(Math.abs(lb - la * (gathered ? k : 1)), `${o.shape} ${a.panel}.${a.edge} + ${b.panel}.${b.edge}`).toBeLessThan(1)
      }
    }
  })
  it('the waistband fits the waist edge, and waist and hips have the promised width', () => {
    for (const { m, o, width } of cases) {
      const d = draftSkirt(m, o, width), firm = d.options.closing !== 'elastic', band = d.pieces.find((p) => p.id === 'band')!, inner = band.edges[0].pts
      expect(length(inner) * 2).toBeCloseTo(d.finished.top + 2 * d.overlap, 0)
      if (firm) expect(Math.abs(d.finished.top - m.waist)).toBeLessThan(32)
      // Pulled on over the hips, or the app says that it cannot be.
      else if (!d.checks.some((c) => c.id === 'hipTight')) expect(d.finished.top * (1 + d.options.stretch / 100)).toBeGreaterThan(m.hip)
      if (isRound(d.options.shape)) expect(Math.abs(d.finished.top - 2 * Math.PI * d.finished.waistRadius * (o.shape === 'half' ? 0.5 : 1))).toBeLessThan(2)
      if (isPanel(d.options.shape)) {
        let at = 0
        for (const p of ['front', 'back'] as const) { const side = d.pieces.find((q) => q.id === p)!.edges.find((e) => e.name === 'side')!.pts; at += side.find((q) => q.y >= d.finished.hipY - 0.01)!.x }
        expect(at * 2).toBeCloseTo(d.finished.hip, 0)
        if (!d.checks.some((c) => c.id === 'needsStretch')) expect(d.finished.hip).toBeGreaterThan(m.hip * 0.95)
      }
    }
  })
  it('darts close to one line, and outlines never cross themselves', () => {
    let darts = 0
    for (const { m, o, width } of cases) for (const p of draftSkirt(m, o, width).pieces) {
      for (const k of p.marks) if (k.kind === 'dart') { darts++; expect(length([k.a, k.tip])).toBeCloseTo(length([k.b, k.tip]), 1); expect(k.b.x - k.a.x).toBeLessThan(40) }
      expect(crosses(cutLine(p)), `${o.shape} ${p.id}`).toBe(false)
      const b = bounds(cutLine(p))
      expect([b.x0, b.x1, b.y0, b.y1].every(Number.isFinite)).toBe(true)
    }
    expect(darts).toBeGreaterThan(100)
  })
  it('says when a piece is wider than the fabric, and the length it suggests does fit', () => {
    let seen = 0
    for (const { m, o } of cases.filter((c) => isRound(c.o.shape))) {
      const d = draftSkirt(m, { ...o, lengthTo: 'ankle' }, 1100), c = d.checks.find((x) => x.id === 'tooWide')
      if (!c || c.values!.max < 250) continue
      seen++
      const shorter = draftSkirt(m, { ...o, lengthTo: 'ankle', lengthAdj: o.lengthAdj - (d.finished.length - c.values!.max) - 5 }, 1100)
      if (shorter.finished.length <= c.values!.max) expect(shorter.checks.some((x) => x.id === 'tooWide')).toBe(false)
    }
    expect(seen).toBeGreaterThan(5)
  })
  it('the cutting plan holds every piece, inside the fabric and without overlaps', () => {
    for (const { m, o, width } of cases.slice(0, 120)) {
      const d = draftSkirt(m, o, width)
      if (d.checks.some((c) => c.id === 'tooWide')) continue
      const { plan } = guideOf(d, dicts.en, 'en', 'sewing', width / 10).cutting
      expect(new Set(plan.placed.map((p) => p.id)).size).toBe(d.pieces.length)
      for (const [i, p] of plan.placed.entries()) {
        const b = bounds(p.poly)
        expect(b.x0).toBeGreaterThan(-0.5); expect(b.x1).toBeLessThan(plan.width + 0.5); expect(b.y1).toBeLessThan(plan.length + 0.5)
        for (const q of plan.placed.slice(i + 1)) expect(crosses(p.poly, q.poly), `${o.shape} ${p.id} on ${q.id}`).toBe(false)
      }
    }
  })
  it('buttons: the checks speak up when they do not fit', () => {
    const { m } = cases[0], on = (x: Partial<SkirtOptions>) => draftSkirt(m, { ...SKIRT_DEFAULTS, ...(entryOf('Denim skirt').preset as object), ...x }).checks.map((c) => c.id)
    expect(on({ buttonCount: 14, buttonSize: 30, lengthTo: 'mini' })).toContain('buttonsTooClose')
    expect(on({ buttonCount: 10, buttonGap: 150 })).toContain('frontTooShort')
    expect(on({ buttonSize: 30, bandHeight: 30 })).toContain('bandNarrow')
  })
  it('wide pieces are laid flat when folded fabric is too narrow', () => {
    const box: Pt[] = [{ x: 0, y: 0 }, { x: 900, y: 0 }, { x: 900, y: 300 }, { x: 0, y: 300 }]
    const plan = nest([{ id: 'a', no: 1, poly: box, grain: [box[0], box[3]], label: box[0], onFold: false, count: 2 }], 1400)
    expect(plan.open).toBe(true)
    expect(plan.placed).toHaveLength(2)
  })
})
