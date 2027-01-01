import { describe, expect, it } from 'vitest'
import { measurementsOf, type Figure } from '../src/body/measurements'
import { CATALOGUE, entryOf } from '../src/garments/catalogue'
import { DEFAULTS, draftTshirt } from '../src/garments/tshirt'
import { buildGuide } from '../src/garments/tshirt/guide'
import { dicts } from '../src/i18n'

const body = (figure: Figure, height: number, chest: number, waist: number, hip: number) => measurementsOf({ id: '', name: '', figure, measured: {}, required: { height, chest, waist, hip } })
const people = [body('female', 1680, 920, 760, 1000), body('male', 1800, 1000, 880, 1000), body('female', 1560, 800, 640, 880), body('female', 1700, 1340, 1220, 1400), body('male', 1900, 1200, 1160, 1180)]
const ready = CATALOGUE.flatMap((c) => c.items).filter((i) => i.preset)

describe('garments marked as ready', () => {
  it('every preset names an entry on the list', () => expect(ready.length).toBeGreaterThan(25))
  it.each(ready.map((e) => [e.en, e] as const))('%s can be cut and sewn for different bodies', (_, e) => {
    for (const m of people) {
      const d = draftTshirt(m, { ...DEFAULTS, ...e.preset })
      expect(entryOf(d.options.garment)).toBe(e)
      expect(d.checks.filter((c) => c.level !== 'info' && c.id !== 'fullBust'), `${m.figure} ${m.chest}`).toEqual([])
      for (const lang of ['en', 'de'] as const) for (const machine of ['sewing', 'overlocker'] as const) {
        const g = buildGuide(d, dicts[lang], lang, machine, 150), text = JSON.stringify([g.materials, g.list, g.stitch, g.steps.map((s) => [s.title, s.text, s.tip ?? ''])])
        expect(text).not.toMatch(/undefined|NaN|null|false/)
        // Every piece that is cut out is also sewn on somewhere.
        const steps = new Set(g.steps.map((s) => s.id)), ids = d.pieces.map((p) => p.id)
        expect(steps.has('sleeves')).toBe(ids.includes('sleeve'))
        expect(steps.has('armbands')).toBe(ids.includes('armband'))
        expect(steps.has('ribs')).toBe(ids.includes('cuff') || ids.includes('waistband'))
      }
    }
  })
})
