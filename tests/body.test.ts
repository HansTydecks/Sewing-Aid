import { describe, expect, it } from 'vitest'
import { measurementsOf, type Figure } from '../src/body/measurements'
import { baseLayer, solveBody } from '../src/body/solve'
import { bodyData } from './load'

const d = bodyData()
const people: [string, Figure, number, number, number, number][] = [
  ['small woman', 'female', 1580, 800, 640, 880], ['average woman', 'female', 1680, 920, 760, 1000], ['tall woman', 'female', 1820, 960, 780, 1040],
  ['curvy woman', 'female', 1650, 1120, 960, 1220], ['plus-size woman', 'female', 1650, 1240, 1120, 1300],
  ['slim man', 'male', 1750, 900, 760, 920], ['average man', 'male', 1800, 1000, 880, 1000], ['tall man', 'male', 1950, 1080, 920, 1060],
  ['broad man', 'male', 1850, 1160, 1100, 1120], ['plus-size man', 'male', 1780, 1260, 1240, 1220],
]

describe('the 3D body matches the person', () => {
  it.each(people)('%s', (_n, figure, height, chest, waist, hip) => {
    const m = measurementsOf({ id: '', name: '', figure, measured: {}, required: { height, chest, waist, hip } })
    const b = solveBody(d, m)
    for (const k of ['height', 'chest', 'waist', 'hip'] as const) expect(Math.abs(b.measured[k] - m[k]), k).toBeLessThan(5)
    for (const k of ['neck', 'shoulder', 'backLength', 'armLength', 'upperArm', 'wrist'] as const) {
      const off = Math.abs(b.measured[k] - m[k])
      expect(off < 10 || b.missed[k] !== undefined, `${k} off by ${off.toFixed(0)}`).toBe(true)
    }
    expect(Object.keys(b.missed).length).toBeLessThanOrEqual(2)
    expect(b.positions.every(Number.isFinite)).toBe(true)
    expect(Math.min(...b.positions.filter((_, i) => i % 3 === 1))).toBeCloseTo(0, 2)
  })

  it('single measurements can be overridden on their own', () => {
    const base = { id: '', name: '', figure: 'male' as const, required: { height: 1800, chest: 1000, waist: 880, hip: 1000 } }
    const m = measurementsOf({ ...base, measured: { upperArm: 380, shoulder: 480 } })
    const b = solveBody(d, m)
    expect(Math.abs(b.measured.upperArm - 380)).toBeLessThan(10)
    expect(Math.abs(b.measured.shoulder - 480)).toBeLessThan(10)
    expect(Math.abs(b.measured.chest - 1000)).toBeLessThan(5)
  })

  it('reports what it cannot reach', () => {
    const m = measurementsOf({ id: '', name: '', figure: 'female', measured: { neck: 560 }, required: { height: 1600, chest: 800, waist: 620, hip: 880 } })
    expect(solveBody(d, m).missed.neck).toBeLessThan(-10)
  })

  it('the base layer covers the trunk and not the head, hands or feet', () => {
    for (const f of ['female', 'male'] as const) {
      const e = baseLayer(d, f).edge, p = d.figures[f].base
      const on = [...e].filter((v) => v > 0).length
      expect(on).toBeGreaterThan(300)
      for (let i = 0; i < d.vertices; i++) if (Math.abs(p[i * 3]) > 380) expect(e[i]).toBeLessThan(0)
    }
  })
})
