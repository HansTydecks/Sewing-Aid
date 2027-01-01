import type { Edge } from '../pattern/piece'
import { Cloth } from './cloth'
import type { Draped } from './drape'
import { vertexNormals, type BodyField } from './sdf'

const ROWS = { stand: 3, fold: 4, fall: 8 }

/**
 * Builds the collar on the finished neckline: up the stand, over the fold and down along the shirt.
 * Each line from neck edge to outer edge keeps its pattern length. Then the fall alone is relaxed as cloth;
 * the shirt stays still meanwhile, because a collar is far lighter than the shirt below it.
 */
export function withCollar(shirt: Draped, collar: { edges: Edge[]; height: number }, field: BodyField): Draped {
  const H = collar.height / 1000, E = (n: string) => shirt.edges[n]
  // The neckline from the left centre front round the back to the right centre front.
  const right = [...E('back.necklineR'), ...[...E('front.necklineR')].reverse().slice(1)]
  const left = [...[...E('back.necklineL')].reverse(), ...E('front.necklineL').slice(1)]
  let line = [...left.slice(1).reverse(), ...right].map((i) => [0, 1, 2].map((k) => shirt.positions[i * 3 + k]))
  // Small waves in the jersey would show as notches in the firmer collar.
  for (let n = 0; n < 30; n++) line = line.map((q, i) => (i === 0 || i === line.length - 1 ? q : q.map((v, k) => v * 0.5 + (line[i - 1][k] + line[i + 1][k]) * 0.25)))
  const lines = { R: walk(line.slice(left.length - 1)), L: walk(line.slice(0, left.length).reverse()) }
  const flat = (n: string) => walk(collar.edges.find((e) => e.name === n)!.pts.slice().sort((a, b) => a.x - b.x).map((p) => [p.x, p.y]))
  const neck = flat('neckR'), outer = flat('outerR')

  // ---- A regular grid: columns from the left point to the right one, rows from the neck seam to the outer edge.
  const half = 36, cols = half * 2 + 1, rows = ROWS.stand + ROWS.fold + ROWS.fall, n = cols * rows
  const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), fixed = new Uint8Array(n)
  const base: number[][] = [], outward: number[][] = []
  const near: number[] = []
  const top = Math.max(...E('back.necklineR').map((i) => shirt.positions[i * 3 + 1]))
  for (let i = 0; i < shirt.positions.length / 3; i++) if (shirt.positions[i * 3 + 1] > top - 0.24) near.push(i)

  for (let c = 0; c < cols; c++) {
    const side = c < half ? -1 : 1, f = Math.abs(c - half) / half
    const { p, dir } = (side > 0 ? lines.R : lines.L)(f), a = neck(f), b = outer(f)
    const ruling = [b.p[0] - a.p[0], b.p[1] - a.p[1]], mm = Math.hypot(ruling[0], ruling[1]), len = mm / 1000
    const along = (ruling[0] * a.dir[0] + ruling[1] * a.dir[1]) / mm, across = Math.sqrt(1 - along * along)
    const o = Math.hypot(p[0], p[2] + 0.01) || 1, out = c === half ? [0, 0, -1] : [p[0] / o, 0, (p[2] + 0.01) / o]
    const stand = H * (0.34 - 0.24 * Math.max(0, (f - 0.45) / 0.55) ** 1.2), r = Math.min(0.0025, stand / 4)
    const fold = Math.PI * r, fall = len - stand - fold
    const q = [...p]
    const go = (d: number[], l: number) => { for (let k = 0; k < 3; k++) q[k] += (d[k] * across + dir[k] * along) * l }
    for (let i = 0, done = 0; i < rows; i++) {
      const j = i - ROWS.stand, m = j - ROWS.fold
      const at = i < ROWS.stand ? (stand * i) / (ROWS.stand - 1) : m < 0 ? stand + (fold * (j + 1)) / ROWS.fold : stand + fold + (fall * (m + 1)) / ROWS.fall
      const l = at - done
      done = at
      const id = c * rows + i
      if (l > 0) {
        if (i < ROWS.stand) {
          go([-out[0] * 0.12, 0.99, -out[2] * 0.12], l)
          for (let t = 0; t < 8 && field.sample(q[0], q[1], q[2]) < 0.003; t++) { q[0] += out[0] * 0.0015; q[2] += out[2] * 0.0015 }
        } else if (m < 0) {
          const w = ((j + 0.5) / ROWS.fold) * Math.PI
          go([out[0] * Math.sin(w), Math.cos(w), out[2] * Math.sin(w)], l)
        } else {
          const was = [...q]
          go([out[0] * 0.35, -0.94, out[2] * 0.35], l)
          for (let t = 0; t < 4; t++) {
            lift(q, near, shirt)
            const g = Math.hypot(...q.map((v, k) => v - was[k])) || 1
            for (let k = 0; k < 3; k++) q[k] = was[k] + ((q[k] - was[k]) * l) / g
          }
          lift(q, near, shirt)
        }
      }
      for (let k = 0; k < 3; k++) pos[id * 3 + k] = q[k]
      const s = Math.min(1, at / len)
      uv[id * 2] = side * (a.p[0] + ruling[0] * s); uv[id * 2 + 1] = a.p[1] + ruling[1] * s
      fixed[id] = m < 0 ? 1 : 0
      base.push(p); outward.push(out)
    }
  }
  const tris: [number, number, number][] = []
  for (let c = 0; c < cols - 1; c++) for (let i = 0; i < rows - 1; i++) {
    const a = c * rows + i, b = a + rows
    tris.push([a, b, a + 1], [b, b + 1, a + 1])
  }

  // ---- Let the fall settle
  const rest = Float32Array.from(tris.flatMap((t) => t.flatMap((v) => [uv[v * 2] / 1000, uv[v * 2 + 1] / 1000])))
  const cloth = new Cloth(pos, Uint32Array.from(tris.flat()), rest, { weight: 0.4, stiffness: 18, bend: 0.6 })
  cloth.push = 1
  fixed.forEach((v, i) => { if (v) cloth.w[i] = 0 })
  cloth.damping = 14; cloth.gravity = 4; cloth.thickness = 0.006; cloth.friction = 0.1
  const q = [0, 0, 0]
  const clear = () => {
    for (let v = 0; v < n; v++) {
      if (!cloth.w[v]) continue
      const i = v * 3
      for (let k = 0; k < 3; k++) q[k] = pos[i + k]
      lift(q, near, shirt)
      // The fall lies outside the stand.
      const o = outward[v], b = base[v], h = (q[0] - b[0]) * o[0] + (q[2] - b[2]) * o[2]
      if (q[1] > b[1] && h < 0.004) { q[0] += o[0] * (0.004 - h); q[2] += o[2] * (0.004 - h) }
      for (let k = 0; k < 3; k++) { cloth.prev[i + k] += q[k] - pos[i + k]; pos[i + k] = q[k] }
    }
  }
  for (let s = 0; s < 120; s++) { cloth.step(1 / 500, field); if (s % 6 === 5) clear() }
  return append(shirt, uv, cloth, tris, field, {
    outer: Array.from({ length: cols }, (_, c) => c * rows + rows - 1),
    pointL: Array.from({ length: rows }, (_, i) => i), pointR: Array.from({ length: rows }, (_, i) => (cols - 1) * rows + i),
  })
}

/** Position and direction along a polyline, by fraction of its length. */
function walk(P: number[][]) {
  const at = [0], dist = (a: number[], b: number[]) => Math.hypot(...a.map((v, k) => v - b[k]))
  for (let i = 1; i < P.length; i++) at.push(at[i - 1] + dist(P[i], P[i - 1]))
  return (f: number) => {
    const d = f * at[at.length - 1]
    let i = at.findIndex((v) => v >= d - 1e-9)
    if (i < 1) i = i === 0 ? 1 : P.length - 1
    const l = at[i] - at[i - 1] || 1, t = (d - at[i - 1]) / l
    return { p: P[i].map((v, k) => P[i - 1][k] + (v - P[i - 1][k]) * t), dir: P[i].map((v, k) => (v - P[i - 1][k]) / l) }
  }
}

/** Keeps a point of the collar on the outside of the shirt, judged by the few shirt points around it. */
function lift(q: number[], near: number[], s: Draped) {
  const P = s.positions, N = s.normals, R = 0.022 ** 2
  let sum = 0, h = 0, nx = 0, ny = 0, nz = 0
  for (const v of near) {
    const i = v * 3, x = q[0] - P[i], y = q[1] - P[i + 1], z = q[2] - P[i + 2], d = x * x + y * y + z * z
    if (d >= R) continue
    const w = (1 - d / R) ** 3
    sum += w; h += w * (x * N[i] + y * N[i + 1] + z * N[i + 2]); nx += w * N[i]; ny += w * N[i + 1]; nz += w * N[i + 2]
  }
  if (sum < 1e-6) return
  const want = 0.004, l = Math.hypot(nx, ny, nz) || 1
  h /= sum
  if (h < want) { q[0] += (nx / l) * (want - h); q[1] += (ny / l) * (want - h); q[2] += (nz / l) * (want - h) }
}

function append(s: Draped, uv: ArrayLike<number>, c: Cloth, t: [number, number, number][], field: BodyField, edges: Record<string, number[]>): Draped {
  const o = s.positions.length / 3, n = c.n
  // Outside of the fall is the side to show: turn the triangles so that they face away from the body there.
  const nrm = vertexNormals(c.pos, c.tris, n), g = new Float64Array(3)
  let face = 0
  for (let v = 0; v < n; v++) { field.sample(c.pos[v * 3], c.pos[v * 3 + 1], c.pos[v * 3 + 2], g); face += nrm[v * 3] * g[0] + nrm[v * 3 + 1] * g[1] + nrm[v * 3 + 2] * g[2] }
  const tri = face >= 0 ? t : t.map(([a, b, q]) => [a, q, b])
  const cat = (a: Float32Array, b: ArrayLike<number>) => { const r = new Float32Array(a.length + b.length); r.set(a); r.set(b, a.length); return r }
  return {
    ...s,
    panels: [...s.panels, { name: 'collar', start: o, count: n, triStart: s.triangles.length, triCount: t.length * 3 }],
    positions: cat(s.positions, c.pos), normals: cat(s.normals, face >= 0 ? nrm : nrm.map((v) => -v)), uv: cat(s.uv, uv),
    triangles: Uint32Array.from([...s.triangles, ...tri.flat().map((v) => v + o)]),
    sewn: Uint32Array.from([...s.sewn, ...c.w.map((_, i) => s.stats.vertices + i)]),
    strain: cat(s.strain, new Float32Array(n)), gap: cat(s.gap, new Float32Array(n).fill(0.01)),
    edges: { ...s.edges, ...Object.fromEntries(Object.entries(edges).map(([k, v]) => ['collar.' + k, v.map((q) => q + o)])) },
  }
}
