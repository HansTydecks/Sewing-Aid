import { describe, expect, it } from 'vitest'
import { measurementsOf } from '../src/body/measurements'
import { makeA0, makeGuide, makeSvg, makeTiled, plain, tiledPattern, type Job } from '../src/export/files'
import { entryOf } from '../src/garments/catalogue'
import { draftSkirt } from '../src/garments/skirt/draft'
import { SKIRT_DEFAULTS } from '../src/garments/skirt/options'
import { DEFAULTS, draftTshirt, type TshirtOptions } from '../src/garments/tshirt'
import { cutLine } from '../src/pattern/piece'
import { dicts } from '../src/i18n'
import { area } from '../src/pattern/geom'

const m = measurementsOf({ id: '', name: '', figure: 'female', measured: {}, required: { height: 1680, chest: 1100, waist: 960, hip: 1160 } })
const job = (o: Partial<TshirtOptions> = {}, x: Partial<Job> = {}): Job => ({
  name: 'T-Shirt', t: dicts.de, lang: 'de', draft: draftTshirt(m, { ...DEFAULTS, ...o }), m, owner: 'Żaneta Müller', date: '1.1.2027', paper: 'a4', machine: 'sewing', fabricWidth: 150, allowance: true, ...x,
})
const variants: Partial<TshirtOptions>[] = [{}, { neckline: 'v', sleeve: 'long' }, { placket: true }, { collar: true, fit: 'loose' }, { sleeve: 'none', neckline: 'roll', bandWidth: 60, hemStyle: 'rib' }, { cloth: 'sweat', sleeve: 'long', cuffStyle: 'rib', hemStyle: 'rib', lengthTo: 'knee', flare: 300 }]
// A shirt is described by its settings, a skirt by its name.
const skirts = ['Pencil skirt', 'Denim skirt', 'Circle skirt', 'Tiered skirt', 'Ruffled skirt', 'Handkerchief skirt']
const made = (v: Partial<TshirtOptions> | string, x: Partial<Job> = {}) => (typeof v === 'string' ? job({}, { name: v, draft: draftSkirt(m, { ...SKIRT_DEFAULTS, ...(entryOf(v).preset as object) }), ...x }) : job(v, x))

describe('print files', () => {
  it('pieces keep their true size, do not overlap, and every part lies on a printed page', () => {
    for (const o of [...variants, ...skirts]) for (const paper of ['a4', 'letter'] as const) {
      const j = made(o, { paper }), plan = tiledPattern(j)
      plan.placed.forEach((p, i) => {
        const cut = p.prims.find((q) => q.k === 'line' && q.close && q.stroke === 'ink')!
        if (cut.k !== 'line') throw new Error()
        expect(Math.abs(area(cut.pts))).toBeCloseTo(Math.abs(area(cutLine(j.draft.pieces.find((q) => q.id === p.id)!))), 0)
        for (const q of cut.pts) expect(plan.tiles.some((s) => s.col === Math.floor(q.x / plan.tw) && s.row === Math.floor(q.y / plan.th))).toBe(true)
        for (const r of plan.placed.slice(i + 1)) expect(p.x + p.w <= r.x || r.x + r.w <= p.x || p.y + p.h <= r.y || r.y + r.h <= p.y, `${p.id} on ${r.id}`).toBe(true)
      })
    }
  })
  it('makes all files in both languages', async () => {
    for (const lang of ['en', 'de'] as const) for (const o of [...variants, ...skirts]) {
      const j = made(o, { lang, t: dicts[lang], paper: lang === 'en' ? 'letter' : 'a4', machine: lang === 'en' ? 'overlocker' : 'sewing' })
      const plan = tiledPattern(j)
      expect((await makeTiled(j, plan)).getNumberOfPages()).toBe(plan.tiles.length + 1)
      expect((await makeA0(j)).getNumberOfPages()).toBeGreaterThan(0)
      expect((await makeGuide(j)).getNumberOfPages()).toBeGreaterThan(1)
      const svg = makeSvg(j)
      expect(svg).toMatch(/width="[\d.]+mm"/)
      expect(svg).not.toMatch(/NaN|undefined|Infinity/)
    }
  })
  it('keeps names printable', () => {
    expect(plain('Żaneta Müller łódź')).toBe('Zaneta Müller lódz')
    expect(plain('−2 cm „ok“')).toBe('-2 cm „ok“')
  })
})
