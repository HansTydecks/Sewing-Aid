import { initialLace, readLace, trimRun } from '../src/garments/lingerie/lace'
import { expect, it } from 'vitest'
import { measurementsOf } from '../src/body/measurements'
import { makeA0, makeGuide, makeSvg, makeTiled, type Job } from '../src/export/files'
import { entryOf, itemsOf, search } from '../src/garments/catalogue'
import { draftLingerie, readAdjustments, styles } from '../src/garments/lingerie/draft'
import { buildGuide } from '../src/garments/tshirt/guide'
import { dicts } from '../src/i18n'
import { area, firstCrossing } from '../src/pattern/geom'
import { cutLine, edgeLength, outline } from '../src/pattern/piece'
import { lingerieModel } from '../src/ui/lingerieModel'
import { Mesh } from 'three'

const body = (height = 1680, chest = 920, waist = 760, hip = 1000) =>
  measurementsOf({ id: '', name: '', figure: 'female', required: { height, chest, waist, hip }, measured: {} })
it.each(styles)('%s is selectable and has matching joins', (name) => {
  expect(search('Dessous').some((c) => itemsOf(c).includes(entryOf(name)))).toBe(true)
  expect(entryOf(name).lingerie).toBe(true)
  for (const m of [body(), body(1550, 770, 670, 860), body(1880, 1340, 1220, 1400)]) {
    const d = draftLingerie(m, name)
    expect(d.checks).toEqual([])
    for (const piece of d.pieces) {
      const cut = cutLine(piece)
      expect(Math.abs(area(cut))).toBeGreaterThan(Math.abs(area(outline(piece))))
      expect(firstCrossing(cut)).toBeFalsy()
    }
    const [a, b, g] = d.pieces
    if (d.cups) {
      expect(edgeLength(a, 'cup')).toBeCloseTo(edgeLength(b, 'cup'))
      expect(edgeLength(a, 'base') + edgeLength(b, 'base')).toBeCloseTo(d.options.base)
    } else {
      expect(edgeLength(a, 'side')).toBeCloseTo(edgeLength(b, 'side'))
      expect(edgeLength(a, 'join') * 2).toBeCloseTo(edgeLength(g, 'front'))
      expect(edgeLength(b, 'join') * 2).toBeCloseTo(edgeLength(g, 'back'))
      expect(edgeLength(a, 'fold') + edgeLength(b, 'fold') + g.edges[2].pts[0].y).toBeCloseTo(d.options.rise)
    }
    const model = lingerieModel(d, { fabric: '#ffffff', trim: '#331122', button: '#ffffff' })
    model.traverse((obj) => {
      if (obj instanceof Mesh) expect(obj.geometry.attributes.position.array.every(Number.isFinite)).toBe(true)
    })
  }
})
it.each(styles)('%s prints in both languages', async (name) => {
  const m = body(),
    draft = draftLingerie(m, name)
  for (const lang of ['en', 'de'] as const) {
    const t = dicts[lang],
      machine = lang === 'en' ? 'overlocker' : 'sewing'
    const guide = buildGuide(draft, t, lang, machine, 90)
    expect(guide.cutting.plan.placed).toHaveLength(draft.pieces.length)
    expect(JSON.stringify(guide)).not.toMatch(/undefined|NaN|null/)
    const j: Job = {
      lang,
      t,
      m,
      name,
      draft,
      machine,
      paper: lang === 'en' ? 'letter' : 'a4',
      owner: 'Test',
      date: '',
      fabricWidth: 90,
      allowance: lang === 'en',
    }
    expect(makeSvg(j)).not.toMatch(/NaN|undefined|Infinity/)
    for (const make of [makeA0, makeTiled, makeGuide])
      expect((await make(j)).output('arraybuffer').byteLength).toBeGreaterThan(1000)
  }
})
it('guards fit and filters malformed saved measurements', () => {
  expect(draftLingerie(body(), 'Bra', { under: 1050 }).checks[0].id).toBe('cupSpace')
  expect(draftLingerie(body(), 'Briefs', { stretch: 5 }).checks[0].id).toBe('hipStretch')
  expect(readAdjustments({ Bra: { under: 780, gap: -4 }, Panties: { rise: Infinity } })).toEqual({
    Bra: { under: 780 },
    Panties: {},
  })
})

it('restores valid design choices and rejects invalid stored values', () => {
  const lace = { ...initialLace, motif: 'deco' as const, repeat: 72, pair: true, thread: '#123abc' }
  expect(readLace(lace)).toEqual(lace)
  expect(readLace({ repeat: -1, thread: 'red' })).toEqual(initialLace)
})
it.each(styles)('%s places mirrored embroidery on the outer panels only', name => {
  const draft = draftLingerie(body(), name)
  const model = lingerieModel(draft,{ fabric: '#463349', trim: '#110823', button: '#ffffff', lace: initialLace })
  const panels = model.children.filter(m=>m instanceof Mesh && m.geometry.attributes.stitchMM) as Mesh[]
  expect(panels).toHaveLength(draft.cups ? 4 : 2)
  for(const p of panels){
    const a=p.geometry.attributes.stitchMM
    expect(a.count).toBe(p.geometry.attributes.position.count)
    expect(a.array.every(Number.isFinite)).toBe(true)
  }
  if(draft.cups) expect(panels[0].geometry.attributes.stitchMM.array).toEqual(panels[2].geometry.attributes.stitchMM.array)
})
it.each(styles)('%s measures uncontracted trim before elastic reduction', name=>{
  const d=draftLingerie(body(),name,{binding:8})
  expect(trimRun(d)).toBeCloseTo(trimRun(draftLingerie(body(),name,{binding:0})))
  expect(trimRun(d)).toBeGreaterThan(300)
})
