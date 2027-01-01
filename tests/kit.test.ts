import { describe, expect, it } from 'vitest'
import { measurementsOf, type Figure } from '../src/body/measurements'
import { draftOf, BASES, guideOf } from '../src/garments'
import { CATALOGUE, GARMENTS, entryOf, itemsOf } from '../src/garments/catalogue'
import type { KitDraft } from '../src/garments/kit/build'
import { dicts } from '../src/i18n'
import { area, bounds, firstCrossing } from '../src/pattern/geom'
import { cutLine, outline } from '../src/pattern/piece'

const body = (figure: Figure, height: number, chest: number, waist: number, hip: number) => measurementsOf({ id: '', name: '', figure, measured: {}, required: { height, chest, waist, hip } })
const people = [body('female', 1680, 920, 760, 1000), body('male', 1800, 1000, 880, 1000), body('female', 1560, 800, 640, 880), body('female', 1700, 1340, 1220, 1400), body('male', 1900, 1200, 1160, 1180)]
const kit = GARMENTS.filter((e) => e.base === 'kit')

/** What would make a pattern impossible to cut out or to look at. */
export function faults(d: KitDraft): string[] {
  const out: string[] = []
  for (const p of d.pieces) {
    const o = outline(p), b = bounds(o)
    if (o.some((q) => !Number.isFinite(q.x + q.y))) { out.push(`${p.id}: not a number`); continue }
    if (firstCrossing(o)) out.push(`${p.id}: seam line crosses itself`)
    else {
      // A sharp point on the fold keeps its full allowance, which reaches further.
      const c = cutLine(p), k = bounds(c), far = p.fold ? 90 : Math.max(...p.edges.map((e) => e.sa)) * 3 + 1
      if (firstCrossing(c)) out.push(`${p.id}: cutting line crosses itself`)
      if (b.x0 - k.x0 > far || b.y0 - k.y0 > far || k.x1 - b.x1 > far || k.y1 - b.y1 > far) out.push(`${p.id}: cutting line runs away`)
    }
    if (Math.abs(area(o)) < 200) out.push(`${p.id}: tiny`)
    if (p.labelAt.x < b.x0 - 1 || p.labelAt.x > b.x1 + 1 || p.labelAt.y < b.y0 - 1 || p.labelAt.y > b.y1 + 1) out.push(`${p.id}: name outside the piece`)
    p.edges.forEach((e, i) => { const n = p.edges[(i + 1) % p.edges.length], a = e.pts.at(-1)!, z = n.pts[0]; if (Math.hypot(a.x - z.x, a.y - z.y) > 0.5) out.push(`${p.id}: open corner ${e.name}-${n.name}`) })
  }
  const s = d.scene
  if (!d.pieces.length) out.push('no pieces')
  if (!d.flat.length) out.push('no drawing')
  if (!s.drapes.length && !s.skins.length && !s.hulls.length && !s.form && !s.extras.length) out.push('nothing to show in 3D')
  return out
}

describe('the list of garments', () => {
  it('is complete and sorted', () => {
    expect(CATALOGUE.length).toBe(17)
    expect(GARMENTS.length).toBe(398)
    expect(kit.length).toBe(351)
    for (const c of CATALOGUE) {
      const names = itemsOf(c).map((e) => e.en)
      expect(new Set(names).size, c.en).toBe(names.length)
      for (const g of c.groups) expect(g.items.length, `${c.en}: ${g.en}`).toBeGreaterThan(0)
    }
  })
})

describe('garments of the construction kit', () => {
  it.each(kit.map((e) => [e.en, e] as const))('%s can be cut and sewn for different bodies', (_, e) => {
    people.forEach((m, i) => {
      const d = draftOf('kit', { tshirt: BASES.tshirt.defaults, skirt: BASES.skirt.defaults, kit: { ...BASES.kit.defaults, ...(e.preset as object) } }, m, 150) as KitDraft, who = `${m.figure} ${m.chest}`
      expect(entryOf(d.options.garment)?.en).toBe(e.en)
      expect(d.checks.filter((c) => c.level !== 'info'), who).toEqual([])
      expect(faults(d), who).toEqual([])
      for (const [lang, machine] of i ? [(['en', 'sewing'] as const)] : [(['en', 'sewing'] as const), (['de', 'sewing'] as const), (['en', 'overlocker'] as const), (['de', 'overlocker'] as const)]) {
        const g = guideOf(d, dicts[lang], lang, machine, 150), text = JSON.stringify([g.materials, g.list, g.cutting.text, g.stitch, g.steps.map((s) => [s.title, s.text, s.tip ?? ''])])
        expect(text).not.toMatch(/undefined|NaN|null|false|⟦/)
        expect(JSON.stringify(g.steps.map((s) => s.picture ?? 0))).not.toMatch(/null/)
        expect(g.steps.length).toBeGreaterThan(3)
        expect(new Set(g.cutting.plan.placed.map((p) => p.id)), who).toEqual(new Set(d.pieces.filter((p) => p.cut.some((c) => c.cloth === 'main')).map((p) => p.id)))
      }
    })
  })
})
