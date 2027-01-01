import type { BodyData } from './mesh'
import type { Body } from './solve'

const kept = new WeakMap<Body, Float32Array>()
/** The body as it is under clothes: a bra rounds the bust off. Measurements and the draft keep the original. Millimetres. */
export function worn(d: BodyData, b: Body): Float32Array {
  const known = kept.get(b)
  if (known) return known
  const p = Float32Array.from(b.positions), T = d.triangles, y0 = b.levels.chest, R = 92
  kept.set(b, p)
  for (const side of [1, -1]) {
    // The foremost point of this side at bust height.
    let top = -1
    for (let i = 0; i < d.vertices; i++) if (Math.abs(p[i * 3 + 1] - y0) < 45 && p[i * 3] * side > 35 && p[i * 3] * side < 170 && (top < 0 || p[i * 3 + 2] > p[top * 3 + 2])) top = i
    if (top < 0) continue
    const at = [p[top * 3], p[top * 3 + 1] - 8, p[top * 3 + 2]], near: number[] = [], spot = new Map<number, number>()
    for (let i = 0; i < d.vertices; i++) if (Math.hypot(p[i * 3] - at[0], p[i * 3 + 1] - at[1], (p[i * 3 + 2] - at[2]) * 0.8) < R + 50 && p[i * 3] * side > -25) { spot.set(i, near.length); near.push(i) }
    // Seen from outside, the chest is a landscape: heights h over a plane. Large meshes count for more than the dense ones at the tip.
    const D = [0, 0, 0], area = new Float32Array(near.length)
    for (let t = 0; t < T.length; t += 3) {
      const c = [T[t], T[t + 1], T[t + 2]]
      if (!c.every((v) => spot.has(v))) continue
      const [A, B, C] = c.map((v) => [p[v * 3], p[v * 3 + 1], p[v * 3 + 2]]), u = B.map((v, k) => v - A[k]), v = C.map((q, k) => q - A[k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n)
      for (const q of c) area[spot.get(q)!] += l
      for (let k = 0; k < 3; k++) D[k] += n[k]
    }
    const l = Math.hypot(...D); for (let k = 0; k < 3; k++) D[k] /= l
    const X = [D[2], 0, -D[0]].map((v) => v / Math.hypot(D[0], D[2])), Y = [D[1] * X[2] - D[2] * X[1], D[2] * X[0] - D[0] * X[2], D[0] * X[1] - D[1] * X[0]], dot = (i: number, q: number[]) => (p[i * 3] - at[0]) * q[0] + (p[i * 3 + 1] - at[1]) * q[1] + (p[i * 3 + 2] - at[2]) * q[2]
    const x = near.map((i) => dot(i, X)), y = near.map((i) => dot(i, Y)), h = near.map((i) => dot(i, D)), S = 2 * 19 ** 2
    const calm = near.map((_, i) => { let s = 0, w = 0; for (let j = 0; j < near.length; j++) { const q = (x[i] - x[j]) ** 2 + (y[i] - y[j]) ** 2; if (q > 3600) continue; const g = Math.exp(-q / S) * area[j]; s += g * h[j]; w += g } return w ? s / w : h[i] })
    // Calming flattens; a round cushion brings the fullness back.
    let peak = -1e9
    near.forEach((_, i) => { if (Math.hypot(x[i], y[i]) < 25) peak = Math.max(peak, calm[i]) })
    near.forEach((v, i) => {
      const r = Math.hypot(x[i], y[i]) / R, w = Math.max(0, Math.min(1, 2.2 * (1 - r))), up = (calm[i] + Math.max(0, -5 - peak) * Math.max(0, 1 - r * r) ** 2 - h[i]) * w * w * (3 - 2 * w)
      for (let k = 0; k < 3; k++) p[v * 3 + k] += D[k] * up
    })
  }
  return p
}
