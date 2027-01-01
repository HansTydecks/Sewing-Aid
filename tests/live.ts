import { readFileSync } from 'node:fs'
import { expect } from 'vitest'
import { measurementsOf, type Figure } from '../src/body/measurements'
import { Mover, Player, type Move } from '../src/body/moves'
import { decodeRig, joints } from '../src/body/rig'
import { solveBody } from '../src/body/solve'
import { worn } from '../src/body/worn'
import { drape } from '../src/drape/drape'
import { drapeKit } from '../src/drape/kit'
import { LiveCloth } from '../src/drape/live'
import { BASES, draftOf, drapeOf, type Drapable } from '../src/garments'
import { entryOf } from '../src/garments/catalogue'
import { bodyData } from './load'

const f = readFileSync('public/rig.bin')
export const d = bodyData(), rig = decodeRig(f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength) as ArrayBuffer, d.vertices)
const SIZE = { female: { height: 1680, chest: 920, waist: 760, hip: 1000 }, male: { height: 1800, chest: 1000, waist: 880, hip: 1000 } }

export function figure(who: Figure = 'female') {
  const m = measurementsOf({ id: '', name: '', figure: who, measured: {}, required: SIZE[who] }), body = solveBody(d, m)
  return { m, body, points: Float32Array.from(worn(d, body).subarray(0, d.vertices * 3), (v) => v / 1000) }
}

/** A garment on the figure, ready to move. */
export function live(name: string, who: Figure = 'female', change: object = {}, stiffness = 1) {
  const { m, body, points } = figure(who), e = entryOf(name)
  const all = Object.fromEntries(Object.entries(BASES).map(([k, v]) => [k, { ...v.defaults, ...(k === e.base ? { ...e.preset, ...change } : {}), garment: name }])) as unknown as Parameters<typeof draftOf>[1]
  const input = drapeOf(draftOf(e.base, all, m, 150) as Drapable)!, firm = <T extends { body: number }>(p: T): T => ({ ...p, body: p.body * stiffness })
  const r = 'kit' in input ? drapeKit({ ...input, parts: input.parts.map(firm) }, d, body) : drape(firm(input), d, body)
  const cloth = new LiveCloth(d, points, rig, r), player = new Player(new Mover(rig, joints(rig, body.positions)))
  cloth.orient(); cloth.settle(player.peek(0))
  const run = (move: Move, seconds: number, every?: () => void) => { player.go(move); for (let i = 0; i < seconds * 30; i++) { cloth.step(player.peek(1 / 30), 1 / 30); player.keep(); every?.() } }
  return { cloth, run }
}

/** Ten seconds of each movement: nothing tears, flies off, or sinks into the skin. */
export function checkMoves(name: string, who: Figure = 'female') {
  const { cloth, run } = live(name, who), n = cloth.n, top0 = top(cloth)
  for (const move of ['stand', 'walk', 'turn', 'twist', 'reach'] as const) {
    let inside = 0, worst = 0
    run(move, 10, () => { let c = 0; for (let i = 0; i < n; i++) if (cloth.gap(i) < -0.003) c++; inside = Math.max(inside, c); worst = Math.max(worst, cloth.speed()) })
    const at = `${name}, ${move}`, s = [...cloth.strain()].sort((a, b) => a - b)
    expect(cloth.x.every(Number.isFinite), at).toBe(true)
    expect(inside / n, `${at}: cloth inside the body`).toBeLessThan(0.004)
    expect(s[Math.floor(n * 0.98)], `${at}: stretch`).toBeLessThan(0.45)
    expect(worst, `${at}: speed`).toBeLessThan(4)
  }
  // Back in the measuring pose it comes to rest, still worn where it belongs.
  run('measure', 5)
  expect(cloth.speed(), `${name}: still moving`).toBeLessThan(0.12)
  expect(Math.abs(top(cloth) - top0), `${name}: slipped`).toBeLessThan(0.06)
}
const top = (c: LiveCloth) => { const y = Array.from({ length: c.n }, (_, i) => c.x[i * 3 + 1]).sort((a, b) => b - a); return y[Math.floor(c.n * 0.02)] }
