import type { Draped } from './drape'
import type { BodyField } from './sdf'

/** A standing band is a double layer and keeps its shape: straight up from its seam, closing in on the neck. */
export function standUp(s: Draped, field: BodyField) {
  const p = s.panels.find((x) => x.name === 'neckband')
  if (!p) return
  // The seam once round, in order of its place on the band.
  const rim: number[] = []
  for (let v = p.start; v < p.start + p.count; v++) if (Math.abs(s.uv[v * 2 + 1]) < 1e-6) rim.push(v)
  rim.sort((a, b) => s.uv[a * 2] - s.uv[b * 2])
  let ring = rim.map((v) => [0, 1, 2].map((k) => s.positions[v * 3 + k]))
  const last = ring.length - 1, H = Math.max(...Array.from({ length: p.count }, (_, i) => -s.uv[(p.start + i) * 2 + 1])), g = new Float64Array(3)
  for (let n = 0; n < 12; n++) ring = ring.map((q, i) => { const a = ring[i ? i - 1 : last - 1], b = ring[i < last ? i + 1 : 1]; return q.map((v, k) => v * 0.5 + (a[k] + b[k]) * 0.25) })
  const from = s.positions.slice()
  for (let v = p.start; v < p.start + p.count; v++) {
    const x = s.uv[v * 2], h = -s.uv[v * 2 + 1] / H
    if (h < 1e-6) continue
    let k = rim.findIndex((r) => s.uv[r * 2] >= x - 1e-6)
    if (k < 1) k = k === 0 ? 1 : last
    const a = s.uv[rim[k - 1] * 2], b = s.uv[rim[k] * 2], t = Math.max(0, Math.min(1, (x - a) / (b - a || 1)))
    const q = [0, 1, 2].map((c) => {
      const seam = from[rim[k - 1] * 3 + c] * (1 - t) + from[rim[k] * 3 + c] * t, even = ring[k - 1][c] * (1 - t) + ring[k][c] * t
      return seam + (even - seam) * Math.min(1, h * 4)
    })
    const steps = Math.ceil(h * 12)
    for (let i = 0; i < steps; i++) {
      q[1] += (h * H) / 1000 / steps
      const d = field.sample(q[0], q[1], q[2], g), l = Math.hypot(g[0], g[2]) || 1
      const move = d < 0.006 ? 0.006 - d : -Math.max(0, d - 0.01) * 0.09
      q[0] += (g[0] / l) * move; q[2] += (g[2] / l) * move
    }
    field.sample(q[0], q[1], q[2], g)
    const l = Math.hypot(g[0], g[1], g[2]) || 1
    for (let c = 0; c < 3; c++) { s.positions[v * 3 + c] = q[c]; s.normals[v * 3 + c] = g[c] / l }
  }
}

/** Folds a roll collar down: a second layer that runs from the top of the neckband back to its seam, just outside the first. */
export function withRoll(shirt: Draped, height: number): Draped {
  const p = shirt.panels.find((x) => x.name === 'neckband')
  if (!p) return shirt
  const o = shirt.positions.length / 3, n = p.count
  const positions = new Float32Array(n * 3), normals = new Float32Array(n * 3), uv = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) {
    const v = p.start + i, down = Math.min(1, Math.max(0, 1 + shirt.uv[v * 2 + 1] / height))
    // Round over the fold, then hang a little away from the neck.
    const out = 0.0055 * Math.sqrt(1 - (1 - Math.min(1, down / 0.18)) ** 2) + 0.004 * down
    for (let k = 0; k < 3; k++) {
      const N = shirt.normals[v * 3 + k]
      positions[i * 3 + k] = shirt.positions[v * 3 + k] + N * out
      normals[i * 3 + k] = N
    }
    uv[i * 2] = shirt.uv[v * 2]; uv[i * 2 + 1] = -shirt.uv[v * 2 + 1]
  }
  const cat = (a: Float32Array, b: ArrayLike<number>) => { const r = new Float32Array(a.length + b.length); r.set(a); r.set(b, a.length); return r }
  const tris = Array.from(shirt.triangles.slice(p.triStart, p.triStart + p.triCount), (v) => v - p.start + o)
  return {
    ...shirt,
    panels: [...shirt.panels, { name: 'roll', start: o, count: n, triStart: shirt.triangles.length, triCount: p.triCount }],
    positions: cat(shirt.positions, positions), normals: cat(shirt.normals, normals), uv: cat(shirt.uv, uv),
    triangles: Uint32Array.from([...shirt.triangles, ...tris]),
    sewn: Uint32Array.from([...shirt.sewn, ...Array.from({ length: n }, (_, i) => shirt.stats.vertices + i)]),
    strain: cat(shirt.strain, new Float32Array(n)), gap: cat(shirt.gap, new Float32Array(n).fill(0.01)),
  }
}
