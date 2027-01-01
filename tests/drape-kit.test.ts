import { expect, it } from 'vitest'
import { measurementsOf } from '../src/body/measurements'
import { solveBody } from '../src/body/solve'
import { drapeKit } from '../src/drape/kit'
import { entryOf } from '../src/garments/catalogue'
import { draftKit, kitInput } from '../src/garments/kit/draft'
import { KIT_DEFAULTS } from '../src/garments/kit/options'
import { FULLER, MAN, WOMAN } from './drape'
import { bodyData } from './load'

const d = bodyData()
/** Garment, body, and between which shares of the body height the lowest point has to lie. */
const cases = [
  ['Dress shirt', MAN, 0.36, 0.56], ['Blazer', WOMAN, 0.36, 0.56], ['Jeans', MAN, 0, 0.08], ['Sundress', FULLER, 0.15, 0.4], ['Jumpsuit', WOMAN, 0, 0.12],
] as const

it.each(cases)('%s comes to rest on the body', (name, [figure, height, chest, waist, hip], from, to) => {
  const m = measurementsOf({ id: '', name: '', figure, measured: {}, required: { height, chest, waist, hip } })
  const draft = draftKit(m, { ...KIT_DEFAULTS, ...(entryOf(name)!.preset as object), garment: name }, 150), r = drapeKit(kitInput(draft)!, d, solveBody(d, m))!
  const s = [...r.strain].sort((a, b) => a - b), ys = Array.from({ length: r.positions.length / 3 }, (_, i) => r.positions[i * 3 + 1])
  const got = { speed: r.stats.speed, gap: Math.min(...r.gap), strain: s[Math.floor(s.length * 0.98)], low: Math.min(...ys) / (height / 1000) }
  if (process.env.SHOW) console.log(name, got)
  expect(r.positions.every(Number.isFinite)).toBe(true)
  expect(got.speed, 'still moving').toBeLessThan(0.03)
  expect(got.gap, 'cloth inside the body').toBeGreaterThan(-0.004)
  expect(got.strain, 'torn or blown up').toBeLessThan(0.35)
  expect(got.low).toBeGreaterThan(from)
  expect(got.low).toBeLessThan(to)
})
