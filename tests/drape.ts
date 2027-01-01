import { expect } from 'vitest'
import { measurementsOf, type Figure } from '../src/body/measurements'
import { solveBody } from '../src/body/solve'
import { drape, type Draped } from '../src/drape/drape'
import { draftTshirt, DEFAULTS, type TshirtOptions } from '../src/garments/tshirt'
import { drapeInput } from '../src/garments/tshirt/drapeInput'
import { entryOf } from '../src/garments/catalogue'
import { draftSkirt } from '../src/garments/skirt/draft'
import { skirtInput } from '../src/garments/skirt/drapeInput'
import { SKIRT_DEFAULTS, type SkirtOptions } from '../src/garments/skirt/options'
import { bodyData } from './load'

const d = bodyData()
export type Case = [string, Figure, number, number, number, number, Partial<TshirtOptions>]
export function run([, figure, height, chest, waist, hip, o]: Case) {
  const m = measurementsOf({ id: '', name: '', figure, measured: {}, required: { height, chest, waist, hip } })
  const body = solveBody(d, m), draft = draftTshirt(m, { ...DEFAULTS, ...o })
  return { body, draft, r: drape(drapeInput(draft), d, body) }
}

/** Counts the open rims of the sewn shirt. */
export function rims(r: Draped) {
  const count = new Map<string, number>(), collar = r.panels.find((p) => p.name === 'collar' || p.name === 'roll')
  const end = collar ? collar.triStart : r.triangles.length
  for (let t = 0; t < end; t += 3) for (let k = 0; k < 3; k++) {
    const a = r.sewn[r.triangles[t + k]], b = r.sewn[r.triangles[t + ((k + 1) % 3)]], key = a < b ? a + ',' + b : b + ',' + a
    count.set(key, (count.get(key) ?? 0) + 1)
  }
  expect(Math.max(...count.values()), 'no edge is shared by more than two triangles').toBe(2)
  const parent = new Map<string, string>(), find = (k: string): string => { const p = parent.get(k) ?? k; return p === k ? k : find(p) }
  for (const [k, n] of count) if (n === 1) { const [a, b] = k.split(',').map(find); if (a !== b) parent.set(a, b) }
  return new Set([...count].filter(([, n]) => n === 1).map(([k]) => find(k.split(',')[0]))).size
}

export function checkDrape(c: Case) {
  const { r, body, draft } = run(c)
  expect(r.positions.every(Number.isFinite)).toBe(true)
  // A sewn T-shirt has exactly four openings: neck, hem and two sleeves or armholes. A twisted or missed seam changes that.
  expect(rims(r)).toBe(4)
  expect(Math.min(...r.gap), 'cloth inside the body').toBeGreaterThan(-0.002)
  expect(r.stats.speed, 'still moving').toBeLessThan(0.02)
  // Triangles keep close to their pattern size: nothing is torn or blown up.
  const s = [...r.strain].sort((a, b) => a - b)
  expect(s[Math.floor(s.length * 0.98)]).toBeLessThan(0.35)
  // It hangs on the shoulders, not round the waist, and the hem is level with the pattern length.
  const ys = (k: string) => r.edges[k].map((i) => r.positions[i * 3 + 1])
  const at = draft.options.hemStyle === 'rib' ? 'waistband.openR' : 'back.hemR', hem = ys(at).reduce((a, b) => a + b, 0) / r.edges[at].length
  const top = Math.max(...ys('back.shoulderR')), nape = body.levels.nape / 1000
  expect(Math.abs(top - nape)).toBeLessThan(0.07)
  expect(top - hem).toBeGreaterThan((draft.finished.length / 1000) * 0.8) // a close shirt rides up a little over fuller hips
  expect(top - hem).toBeLessThan((draft.finished.length / 1000) * 1.06)
}

export type SkirtCase = [string, Figure, number, number, number, number]
export const WOMAN = ['female', 1680, 920, 760, 1000] as const, MAN = ['male', 1800, 1000, 880, 1000] as const, FULLER = ['female', 1700, 1340, 1220, 1400] as const
export function runSkirt([garment, figure, height, chest, waist, hip]: SkirtCase, change: Partial<SkirtOptions> = {}) {
  const m = measurementsOf({ id: '', name: '', figure, measured: {}, required: { height, chest, waist, hip } }), t = performance.now()
  const body = solveBody(d, m), draft = draftSkirt(m, { ...SKIRT_DEFAULTS, ...(entryOf(garment).preset as object), ...change }), t1 = performance.now()
  const r = drape(skirtInput(draft), d, body)
  return { body, draft, r, ms: performance.now() - t1, bodyMs: t1 - t }
}
export function checkSkirt(c: SkirtCase) {
  const { r, body, draft, ms } = runSkirt(c), y = (ids: number[]) => ids.map((i) => r.positions[i * 3 + 1]), mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length
  const edges = (name: RegExp) => Object.entries(r.edges).filter(([k]) => name.test(k)).flatMap(([, v]) => v)
  const s = [...r.strain].sort((a, b) => a - b), waist = body.levels.waist / 1000, hem = mean(y(edges(/^(back|backR|ruffleback|back\d)\.hem/))), want = draft.finished.length / 1000
  const got = { speed: r.stats.speed, gap: Math.min(...r.gap), strain: s[Math.floor(s.length * 0.98)], band: mean(y(edges(/^band\.[fb]\d/))) - waist, hem: waist - hem - want, ms }
  if (process.env.SHOW) console.log(c[0], c[1], c[4], Object.entries(got).map(([k, v]) => k + ' ' + v.toFixed(k === 'ms' ? 0 : 3)).join(', '), 'rims', rims(r))
  expect(r.positions.every(Number.isFinite)).toBe(true)
  // Waist and hem; a missed or twisted seam would change that. A slit belongs to the hem.
  expect(rims(r)).toBe(2)
  expect(got.gap, 'cloth inside the body').toBeGreaterThan(-0.002)
  expect(got.strain).toBeLessThan(0.35)
  expect(Math.abs(got.band), 'waistband at the waist').toBeLessThan(0.02)
  // Wide folds go on swaying a little: 0.1 m/s is less than 0.2 mm in the last step, which no picture shows.
  expect(got.speed, 'still moving').toBeLessThan(0.1)
  // The hem hangs where the pattern says. The pattern gives the length at centre back, and a handkerchief skirt also has points.
  expect(got.hem, 'hem too high').toBeGreaterThan(-0.05)
  expect(got.hem, 'hem too low').toBeLessThan(c[0] === 'Handkerchief skirt' ? 0.16 : 0.06)
  return got
}
