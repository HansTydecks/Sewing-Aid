import { describe, expect, it } from 'vitest'
import { measurementsOf, type Measurements } from '../src/body/measurements'
import { CAP_EASE, draftTshirt } from '../src/garments/tshirt/draft'
import { DEFAULTS, type TshirtOptions } from '../src/garments/tshirt/options'
import { area, dist, inside, length, selfIntersects } from '../src/pattern/geom'
import { cutLine, edge, edgeLength, outline } from '../src/pattern/piece'

/** Small seeded generator, so a failure can be repeated. */
function rng(seed: number) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646 }

function bodies(n: number): Measurements[] {
  const r = rng(42)
  return Array.from({ length: n }, (_, i) => {
    const figure = i % 2 ? 'male' : 'female'
    const chest = 760 + r() * 660
    return measurementsOf({
      id: '' + i, name: '', figure, measured: i % 3 ? {} : { upperArm: chest * (0.27 + r() * 0.1), shoulder: 360 + r() * 110 },
      required: { height: 1480 + r() * 550, chest, waist: chest * (0.68 + r() * 0.42), hip: chest * (0.9 + r() * 0.25) },
    })
  })
}
function options(n: number): TshirtOptions[] {
  const r = rng(7), pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)]
  return Array.from({ length: n }, () => ({
    ...DEFAULTS, fit: pick(['close', 'regular', 'loose'] as const), waistShape: r(), lengthAdj: -100 + r() * 250, lengthTo: pick(['crop', 'hip', 'hip', 'thigh', 'knee', 'calf', 'ankle'] as const), flare: r() > 0.5 ? r() * 500 : 0,
    hemStyle: pick(['hem', 'rib'] as const), cuffStyle: pick(['hem', 'rib'] as const), hemRib: 30 + r() * 60, cuffRib: 30 + r() * 60, strap: 30 + r() * 70, armholeAdj: -10 + r() * 50,
    sleeve: pick(['none', 'none', 'short', 'elbow', 'threeQuarter', 'long'] as const), sleeveAdj: -30 + r() * 60,
    neckline: pick(['crew', 'scoop', 'v', 'high', 'roll'] as const), neckDepthAdj: -15 + r() * 50, neckWidthAdj: -10 + r() * 40,
    bandWidth: 10 + r() * 30, bandCloth: pick(['rib', 'self'] as const), hemDepth: 15 + r() * 25, sa: pick([6, 7, 10, 15]),
    placket: r() > 0.5, collar: r() > 0.6, buttonCount: 1 + Math.floor(r() * 5), buttonSize: 9 + r() * 9,
  }))
}

const N = 200
const cases = bodies(N).map((m, i) => ({ m, o: options(N)[i], i }))

describe('T-shirt draft over many bodies and options', () => {
  const drafts = cases.map((c) => ({ ...c, d: draftTshirt(c.m, c.o) }))

  it('sewn edges have matching lengths', () => {
    for (const { d, i } of drafts) for (const s of d.seams) {
      const get = (x: { panel: string; edge: string }) => length(d.shell[x.panel].find((e) => e.name === x.edge)!.pts)
      const a = get(s.a), b = get(s.b)
      if (s.b.edge.startsWith('cap')) expect(b / a, `case ${i} cap`).toBeCloseTo(1 + CAP_EASE, 3)
      else if (/band|cuff/.test(s.b.panel) && s.a.panel !== s.b.panel) expect(b / a, `case ${i} ${s.b.panel}`).toBeGreaterThan(s.b.panel === 'neckband' ? 0.84 : 0.7), expect(b / a).toBeLessThan(1)
      else expect(Math.abs(a - b), `case ${i} ${s.a.panel}.${s.a.edge}`).toBeLessThan(0.5)
    }
  })

  it('the sleeve goes round the arm', () => {
    for (const { d, m, o, i } of drafts) if (o.sleeve !== 'none') expect(d.finished.upperArm / m.upperArm, `case ${i}`).toBeGreaterThan(0.995)
  })

  it('piece widths add up to the finished chest', () => {
    for (const { d } of drafts) {
      const w = (k: number) => edge(d.pieces[k], 'side').pts[0].x
      expect(2 * (w(0) + w(1))).toBeCloseTo(d.finished.chest, 1)
    }
  })

  it('finished chest is body plus ease, and the waist is never below the chosen fit', () => {
    for (const { d, m, o } of drafts) {
      expect(d.finished.chest / m.chest).toBeCloseTo({ close: 1, regular: 1.08, loose: 1.18 }[o.fit], 4)
      expect(d.finished.waist).toBeGreaterThan(m.waist)
    }
  })

  it('outlines and cutting lines never cross themselves', () => {
    for (const { d, i } of drafts) for (const p of d.pieces) {
      expect(selfIntersects(outline(p)), `case ${i} ${p.id} outline`).toBe(false)
      expect(selfIntersects(cutLine(p)), `case ${i} ${p.id} cut`).toBe(false)
    }
  })

  it('edges join up into a closed outline', () => {
    for (const { d, i } of drafts) for (const p of d.pieces) p.edges.forEach((e, k) => {
      const n = p.edges[(k + 1) % p.edges.length]
      expect(dist(e.pts[e.pts.length - 1], n.pts[0]), `case ${i} ${p.id} ${e.name}->${n.name}`).toBeLessThan(1e-3)
    })
  })

  it('the cutting line lies outside the stitching line at the allowance distance', () => {
    for (const { d, i } of drafts) for (const p of d.pieces) {
      const cut = cutLine(p)
      expect(Math.abs(area(cut))).toBeGreaterThan(Math.abs(area(outline(p))))
      for (const e of p.edges.filter((x) => x.sa && !x.hem)) {
        if (p.id === 'neckband' && e.name === 'front' && e.pts.length === 3) continue // the V notch is its own shape
        const mid = e.pts[Math.floor(e.pts.length / 2)], a = e.pts[Math.floor(e.pts.length / 2) - 1]
        const q = { x: (mid.x + a.x) / 2, y: (mid.y + a.y) / 2 }
        // The fold itself is part of the closed line and can be nearer than the allowance.
        const gap = Math.min(...cut.map((c, k) => { const n = cut[(k + 1) % cut.length]; return p.fold && c.x < 0.01 && n.x < 0.01 ? Infinity : segDist(q, c, n) }))
        expect(Math.abs(gap - e.sa), `case ${i} ${p.id}.${e.name}`).toBeLessThan(0.6)
        expect(inside(q, cut)).toBe(true)
      }
    }
  })

  it('collar and placket match what they are sewn to', () => {
    for (const { d } of drafts) {
      const collar = d.pieces.find((p) => p.id === 'collar')
      if (collar) expect(2 * edgeLength(collar, 'neck')).toBeCloseTo(d.neckSeam, 0)
      const placket = d.pieces.find((p) => p.id === 'placket')
      if (placket) {
        expect(edgeLength(placket, 'left')).toBe(d.options.placketLength)
        const bad = d.checks.some((c) => c.id.startsWith('buttons'))
        if (!bad) for (const y of d.buttons) expect(y + d.options.buttonSize / 2).toBeLessThan(d.options.placketLength)
      }
    }
  })
})

function segDist(p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) {
  const l = (b.x - a.x) ** 2 + (b.y - a.y) ** 2
  const t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l)) : 0
  return Math.hypot(p.x - a.x - t * (b.x - a.x), p.y - a.y - t * (b.y - a.y))
}

describe('side seams', () => {
  it('straight sides stay between chest and hips, shaped ones come in, and nothing crosses the fold', () => {
    for (const m of bodies(40)) for (const fit of ['close', 'regular', 'loose'] as const) {
      const [a, b, c] = [0, 0.4, 1].map((waistShape) => draftTshirt(m, { ...DEFAULTS, fit, waistShape }))
      const { chest, hip } = a.finished
      expect(a.finished.waist).toBeLessThanOrEqual(Math.max(chest, hip, m.waist * 1.25) + 1)
      expect(b.finished.waist).toBeLessThanOrEqual(a.finished.waist + 0.01)
      expect(c.finished.waist).toBeLessThanOrEqual(b.finished.waist + 0.01)
      for (const p of a.pieces) if (p.fold) for (const q of cutLine(p)) expect(q.x).toBeGreaterThan(-0.01)
    }
  })
  it('numbers the pieces without gaps', () => {
    for (const o of [{}, { placket: true }, { collar: true }]) expect(draftTshirt(anna, { ...DEFAULTS, ...o }).pieces.map((p) => p.no)).toEqual(draftTshirt(anna, { ...DEFAULTS, ...o }).pieces.map((_, i) => i + 1))
  })
})

const anna = measurementsOf({ id: 'a', name: 'Anna', figure: 'female', measured: {}, required: { height: 1680, chest: 920, waist: 760, hip: 1000 } })

describe('checks', () => {
  const ids = (o: Partial<TshirtOptions>, m = anna) => draftTshirt(m, { ...DEFAULTS, ...o }).checks.map((c) => c.id)
  it('an ordinary shirt raises nothing', () => expect(ids({})).toEqual([]))
  it('a collar brings its own opening', () => {
    const d = draftTshirt(anna, { ...DEFAULTS, collar: true, neckline: 'v' })
    expect(d.options.placket).toBe(true)
    expect(d.options.neckline).toBe('crew')
    expect(d.pieces.map((p) => p.id)).toEqual(['front', 'back', 'sleeve', 'placket', 'collar'])
  })
  it('a stiff fabric with a small neck will not go over the head', () => expect(ids({ stretch: 5, bandCloth: 'self' })).toContain('headTight'))
  it('too many buttons are reported', () => expect(ids({ placket: true, buttonCount: 5, buttonGap: 50 })).toContain('buttonsTooLong'))
  it('a big button needs a wider placket', () => expect(ids({ placket: true, buttonSize: 25 })).toContain('placketNarrow'))
  it('a large bust difference is pointed out', () => expect(ids({}, { ...anna, highBust: 800 })).toContain('fullBust'))
})
