import type { BodyData } from '../body/mesh'
import type { Measurements } from '../body/measurements'
import { solveBody, type Body } from '../body/solve'
import { drape, LIVE_POINTS, type Draped, type DrapeInput } from './drape'

/** One or two garments draped one after the other. Without sew they are separate pieces of an outfit. */
export interface KitInput {
  kit: true
  parts: DrapeInput[]
  /** The second part is sewn to the lower edge of the first. */
  sewn: boolean
  /** For children there is no figure: the garment is fitted on an unseen form of their size. */
  ghost?: { m: Measurements; scale: number }
}

export const NOTHING: Draped = { panels: [], positions: new Float32Array(0), normals: new Float32Array(0), uv: new Float32Array(0), triangles: new Uint32Array(0), strain: new Float32Array(0), gap: new Float32Array(0), edges: {}, sewn: new Uint32Array(0), stats: { vertices: 0, steps: 0, speed: 0 } }

const scaled = (b: Body, k: number): Body => ({ ...b, positions: b.positions.map((v) => v * k) as Float32Array, levels: Object.fromEntries(Object.entries(b.levels).map(([n, v]) => [n, v * k])) as Body['levels'], measured: Object.fromEntries(Object.entries(b.measured).map(([n, v]) => [n, typeof v === 'number' ? v * k : v])) as Body['measured'] })

export function drapeKit(input: KitInput, d: BodyData, person: Body, onStage?: (r: Draped) => void): Draped {
  const body = input.ghost ? scaled(solveBody(d, input.ghost.m), input.ghost.scale) : person
  let all: Draped | null = null
  input.parts.forEach((part, i) => {
    const light = input.parts.length > 1 ? { ...part, live: LIVE_POINTS * 0.62 } : part, use = i && input.sewn && all ? { ...light, pins: pinsFrom(all, part) } : light
    const one = drape(use, d, body, !i && !part.collar && !input.ghost ? onStage : undefined)
    all = all ? join(all, input.sewn ? one : covered(one, all)) : one
    if (i < input.parts.length - 1 && !input.ghost) onStage?.(all)
  })
  // Children's clothes are shown without a figure, so nothing will move.
  const done: Draped = { ...(all ?? NOTHING), form: input.ghost && body.positions }
  return input.ghost ? { ...done, sim: undefined } : done
}

/** The lower edge of the bodice, from the middle to the side, for every edge of the skirt or trousers that is sewn to it. */
function pinsFrom(up: Draped, part: DrapeInput): Record<string, number[][]> {
  const pins: Record<string, number[][]> = {}
  for (const [panel, edges] of Object.entries(part.shell)) for (const e of edges) {
    const k = e.name.match(/^waist([RL]?)$/)
    if (!k) continue
    const side = k[1] || panel.slice(-1), part_ = /back/i.test(panel) ? 'back' : 'front', ids = up.edges[`${part_}.join${side}`] ?? up.edges[`${part_}${side}.join${side}`]
    if (!ids) continue
    const x = (i: number) => Math.abs(up.uv[i * 2]), run = x(ids[0]) <= x(ids[ids.length - 1]) ? ids : [...ids].reverse()
    pins[`${panel}.${e.name}`] = run.map((i) => [up.positions[i * 3], up.positions[i * 3 + 1], up.positions[i * 3 + 2]])
  }
  return pins
}

/** Leaves out what lies hidden under the first part, where two layers would only show through each other. */
function covered(low: Draped, up: Draped): Draped {
  const ys = Object.entries(up.edges).filter(([k]) => /^(front|back)[RL]?\.(hem|rib)/.test(k)).flatMap(([, v]) => v.map((i) => up.positions[i * 3 + 1]))
  if (!ys.length || up.panels.some((p) => p.name === 'frontR')) return low
  const from = Math.max(...ys) + 0.02, tris: number[] = [], panels = low.panels.map((p) => {
    const start = tris.length
    for (let t = p.triStart; t < p.triStart + p.triCount; t += 3) { const q = [0, 1, 2].map((k) => low.triangles[t + k]); if (q.some((v) => low.positions[v * 3 + 1] < from)) tris.push(...q) }
    return { ...p, triStart: start, triCount: tris.length - start }
  })
  return { ...low, panels, triangles: Uint32Array.from(tris) }
}

function join(a: Draped, b: Draped): Draped {
  const n = a.positions.length / 3, t = a.triangles.length, sewn = Math.max(...a.sewn) + 1
  const two = (x: Float32Array, y: Float32Array) => { const r = new Float32Array(x.length + y.length); r.set(x); r.set(y, x.length); return r }
  return {
    panels: [...a.panels, ...b.panels.map((p) => ({ ...p, start: p.start + n, triStart: p.triStart + t }))],
    positions: two(a.positions, b.positions), normals: two(a.normals, b.normals), uv: two(a.uv, b.uv), strain: two(a.strain, b.strain), gap: two(a.gap, b.gap),
    triangles: Uint32Array.from([...a.triangles, ...b.triangles.map((v) => v + n)]), sewn: Uint32Array.from([...a.sewn, ...b.sewn.map((v) => v + sewn)]),
    edges: { ...a.edges, ...Object.fromEntries(Object.entries(b.edges).map(([k, v]) => [k, v.map((i) => i + n)])) },
    sim: a.sim && b.sim && [...a.sim, ...b.sim.map((s) => ({ ...s, start: s.start + n }))],
    stats: { vertices: a.stats.vertices + b.stats.vertices, steps: a.stats.steps + b.stats.steps, speed: Math.max(a.stats.speed, b.stats.speed) },
  }
}
