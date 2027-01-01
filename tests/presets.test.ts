import { describe, expect, it } from 'vitest'
import { measurementsOf, type Figure } from '../src/body/measurements'
import { BASES, draftOf, guideOf } from '../src/garments'
import { GARMENTS, entryOf } from '../src/garments/catalogue'
import { dicts } from '../src/i18n'

const body = (figure: Figure, height: number, chest: number, waist: number, hip: number) => measurementsOf({ id: '', name: '', figure, measured: {}, required: { height, chest, waist, hip } })
const people = [body('female', 1680, 920, 760, 1000), body('male', 1800, 1000, 880, 1000), body('female', 1560, 800, 640, 880), body('female', 1700, 1340, 1220, 1400), body('male', 1900, 1200, 1160, 1180)]
const ready = GARMENTS.filter((i) => i.base !== 'kit' && !i.lingerie) // tests/kit.test.ts and tests/lingerie.test.ts look after the rest
const standard = { tshirt: BASES.tshirt.defaults, skirt: BASES.skirt.defaults, kit: BASES.kit.defaults }

describe('garments marked as ready', () => {
  it('every preset names an entry on the list', () => {
    expect(ready.filter((e) => e.base === 'tshirt').length).toBe(27)
    expect(ready.filter((e) => e.base === 'skirt').length).toBe(16)
  })
  it.each(ready.map((e) => [e.en, e] as const))('%s can be cut and sewn for different bodies', (_, e) => {
    for (const m of people) {
      const d = draftOf(e.base!, e.base === 'skirt' ? { ...standard, skirt: { ...standard.skirt, ...e.preset } } : { ...standard, tshirt: { ...standard.tshirt, ...(e.preset as object) } }, m, 150)
      expect(entryOf(d.options.garment)).toBe(e)
      expect(d.checks.filter((c) => c.level !== 'info' && c.id !== 'fullBust'), `${m.figure} ${m.chest}`).toEqual([])
      for (const lang of ['en', 'de'] as const) for (const machine of ['sewing', 'overlocker'] as const) {
        const g = guideOf(d, dicts[lang], lang, machine, 150), text = JSON.stringify([g.materials, g.list, g.cutting.text, g.stitch, g.steps.map((s) => [s.title, s.text, s.tip ?? ''])])
        expect(text).not.toMatch(/undefined|NaN|null|false/)
        expect(JSON.stringify(g.steps.map((s) => s.picture ?? 0))).not.toMatch(/null/)
        // Every piece that is cut out is also sewn on somewhere, and every cut piece is on the cutting plan.
        const steps = new Set(g.steps.map((s) => s.id)), ids = d.pieces.map((p) => p.id)
        expect(new Set(g.cutting.plan.placed.map((p) => p.id))).toEqual(new Set(d.pieces.filter((p) => p.cut.some((c) => c.cloth === 'main')).map((p) => p.id)))
        expect(steps.has('sleeves')).toBe(ids.includes('sleeve'))
        expect(steps.has('armbands')).toBe(ids.includes('armband'))
        expect(steps.has('ribs')).toBe(ids.includes('cuff') || ids.includes('waistband'))
        expect(steps.has('ruffle')).toBe(ids.includes('ruffle'))
        expect(steps.has('tierJoin')).toBe(ids.includes('tier1'))
        if (d.base === 'skirt') {
          expect(steps.has('elastic')).toBe(d.options.closing === 'elastic')
          expect(steps.has('zip')).toBe(d.options.closing === 'zip')
          expect(steps.has('buttons')).toBe(d.options.closing === 'buttons')
        }
      }
    }
  })
})
