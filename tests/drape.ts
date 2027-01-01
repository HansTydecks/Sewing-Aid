import { expect } from 'vitest'
import { measurementsOf, type Figure } from '../src/body/measurements'
import { solveBody } from '../src/body/solve'
import { drape, type Draped } from '../src/drape/drape'
import { draftTshirt, DEFAULTS, type TshirtOptions } from '../src/garments/tshirt'
import { drapeInput } from '../src/garments/tshirt/drapeInput'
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
