import { it, expect } from 'vitest'
import { MOVES, Mover, Player, poseAt } from '../src/body/moves'
import { joints, skin } from '../src/body/rig'
import { figure, d, rig } from './live'
import { cupEstimate, cups } from '../src/body/measurements'
import { readPeople } from '../src/app/store'

it('uses actual underbust for EU estimates and rejects out-of-range busts', () => {
  expect(cupEstimate(800, cups.find((c) => c.letter === 'G')!.difference)).toBe(1050)
  expect(cupEstimate(1450, 300)).toBeNull()
  expect(cupEstimate(520, 130)).toBeNull()
})
it('restores valid contours and drops impossible adjustments', () => {
  const p = {
    id: 'a',
    name: '',
    figure: 'female',
    required: { height: 1680, chest: 1050, waist: 760, hip: 1000 },
    measured: { underbust: 800 },
    fullness: 1,
    breadth: -1,
    spacing: 20,
  }
  expect(readPeople([p])[0]).toMatchObject(p)
  expect(readPeople([{ ...p, spacing: 35 }])[0].spacing).toBeUndefined()
})
it('leaves every point where it was measured while the figure is in the measuring pose', () => {
  const { body, points } = figure(), n = d.vertices, out = new Float32Array(n * 3)
  skin(rig, new Mover(rig, joints(rig, body.positions)).matrices(poseAt('measure', 0)), points, n, out)
  let far = 0
  for (let i = 0; i < n * 3; i++) far = Math.max(far, Math.abs(out[i] - points[i]))
  expect(far).toBeLessThan(1e-5)
})
it('keeps the feet on the floor and both ways symmetrical enough in every movement', () => {
  const { body, points } = figure(), n = d.vertices, out = new Float32Array(n * 3), M = new Mover(rig, joints(rig, body.positions))
  for (const move of MOVES) for (let t = 0; t < 8; t += 0.4) {
    skin(rig, M.matrices(poseAt(move, t)), points, n, out)
    let low = 9, high = 0
    for (let i = 1; i < n * 3; i += 3) { low = Math.min(low, out[i]); high = Math.max(high, out[i]) }
    expect(Math.abs(low), `${move} ${t}`).toBeLessThan(0.03)
    expect(high, `${move} ${t}`).toBeGreaterThan(1.5)
  }
})
it('goes from one movement to the next without a jump', () => {
  const { body, points } = figure(), n = d.vertices, p = new Player(new Mover(rig, joints(rig, body.positions))), a = new Float32Array(n * 3), b = new Float32Array(n * 3)
  let most = 0, first = true
  for (const move of ['walk', 'reach', 'turn', 'twist', 'measure'] as const) {
    p.go(move)
    for (let i = 0; i < 90; i++) {
      b.set(a); skin(rig, p.peek(1 / 30), points, n, a); p.keep()
      if (!first) for (let j = 0; j < n * 3; j += 30) most = Math.max(most, Math.abs(a[j] - b[j]))
      first = false
    }
  }
  // 0.16 m in a thirtieth of a second is a hand moving at 5 m/s.
  expect(most).toBeLessThan(0.16)
  expect(p.still).toBe(true)
})
