import type { BodyData } from '../body/mesh'
import type { Rig } from '../body/rig'
import type { Draped } from './drape'
import { LiveCloth } from './live'
import { Surface } from './near'

/** One picture of the moving garment: points and directions of the drawing, and what the fit map needs. */
export interface Picture { positions: Float32Array<ArrayBuffer>; normals: Float32Array<ArrayBuffer>; strain: Float32Array<ArrayBuffer>; gap: Float32Array<ArrayBuffer> }

/** Carries the light moving mesh over to the fine drawing of the same garment. */
export class Shown {
  readonly cloth: LiveCloth
  private tri: Uint32Array; private bary: Float32Array; private done: Uint8Array
  /** Collars are built onto the finished drape and follow the cloth next to them: triangle, place and offset. */
  private ride: { i: number; t: number; u: number; v: number; o: number[]; n: number[] }[] = []
  /** 1 shows the finished drape, 0 the moving cloth. */
  private rest = 1
  /** Milliseconds per second of movement, and how finely time is cut. */
  private load = 0
  /** Points of the upper edge of a seam and the piece of the lower edge they are sewn to. */
  private seam: { i: number; a: number; b: number; f: number }[] = []
  constructor(d: BodyData, body: Float32Array, rig: Rig, private draped: Draped, belts: [number, number][] = []) {
    this.cloth = new LiveCloth(d, body, rig, draped)
    this.cloth.orient()
    for (const [a, b] of belts) this.cloth.belt(a, b)
    const n = draped.positions.length / 3
    this.tri = new Uint32Array(n * 3); this.bary = new Float32Array(n * 3); this.done = new Uint8Array(n)
    let at = 0
    for (const s of draped.sim!) {
      for (let i = 0; i < s.tri.length; i++) { this.tri[s.start * 3 + i] = s.tri[i] + at; this.bary[s.start * 3 + i] = s.bary[i] }
      this.done.fill(1, s.start, s.start + s.tri.length / 3); at += s.positions.length / 3
    }
    if (draped.sim!.length > 1 && draped.sim![1].pinned.length) this.seam = seamOf(draped, draped.sim![1].start)
    if (this.done.includes(0)) {
      const T = draped.triangles, own = new Surface(draped.positions, T, 0.03, (c) => !this.done[c])
      for (let i = 0; i < n; i++) if (!this.done[i]) {
        const f = own.find(draped.positions[i * 3], draped.positions[i * 3 + 1], draped.positions[i * 3 + 2], 0.25)
        if (!f) continue
        const B = basis(draped.positions, draped.normals, T, f.t, f.u, f.v), p = draped.positions, q = draped.normals
        this.ride.push({ i, t: f.t, u: f.u, v: f.v, o: [0, 1, 2].map((k) => [0, 1, 2].reduce((s, c) => s + (p[i * 3 + c] - B[9 + c]) * B[k * 3 + c], 0)), n: [0, 1, 2].map((k) => [0, 1, 2].reduce((s, c) => s + q[i * 3 + c] * B[k * 3 + c], 0)) })
      }
    }
  }

  /** still: the figure has come to rest in the measuring pose, so the finished drape may come back. Tells whether it has. */
  step(M: Float32Array, dt: number, still: boolean, out: Picture): boolean {
    const t = performance.now()
    this.cloth.step(M, dt)
    // Slow devices cut time less finely, which costs a little firmness.
    const ms = (performance.now() - t) / dt / 1000, c = this.cloth.tuning
    this.load += (ms - this.load) * 0.08
    if (dt > 0.032 && this.load > 1 && c.substeps < 1 / 320) { c.substeps *= 1.06; this.load *= 0.9 }
    this.rest = still ? Math.min(1, this.rest + dt / 0.9) : Math.max(0, this.rest - dt / 0.9)
    this.draw(out)
    return still && this.rest >= 1
  }

  draw(out: Picture) {
    const { tri, bary, done, draped } = this, x = this.cloth.x, N = this.cloth.refresh(), n = done.length, { positions: P, normals: Q } = out, w = this.rest * this.rest * (3 - 2 * this.rest), v = 1 - w
    const strain = this.cloth.strain(), gap = Float32Array.from({ length: this.cloth.n }, (_, i) => this.cloth.gap(i))
    for (let i = 0; i < n; i++) {
      if (!done[i]) continue
      const o = i * 3, a = tri[o] * 3, b = tri[o + 1] * 3, c = tri[o + 2] * 3, s = bary[o], t = bary[o + 1], u = bary[o + 2]
      const X = x[a] * s + x[b] * t + x[c] * u, Y = x[a + 1] * s + x[b + 1] * t + x[c + 1] * u, Z = x[a + 2] * s + x[b + 2] * t + x[c + 2] * u
      // Rounds the flat triangles off: each corner's tangent plane pulls a little.
      const da = ((x[a] - X) * N[a] + (x[a + 1] - Y) * N[a + 1] + (x[a + 2] - Z) * N[a + 2]) * s, db = ((x[b] - X) * N[b] + (x[b + 1] - Y) * N[b + 1] + (x[b + 2] - Z) * N[b + 2]) * t, dc = ((x[c] - X) * N[c] + (x[c + 1] - Y) * N[c + 1] + (x[c + 2] - Z) * N[c + 2]) * u
      for (let k = 0; k < 3; k++) {
        const r = k === 0 ? X : k === 1 ? Y : Z
        P[o + k] = (r + (N[a + k] * da + N[b + k] * db + N[c + k] * dc) * 0.7) * v + draped.positions[o + k] * w
        Q[o + k] = (N[a + k] * s + N[b + k] * t + N[c + k] * u) * v + draped.normals[o + k] * w
      }
      out.strain[i] = (strain[a / 3] * s + strain[b / 3] * t + strain[c / 3] * u) * v + draped.strain[i] * w
      out.gap[i] = (gap[a / 3] * s + gap[b / 3] * t + gap[c / 3] * u) * v + draped.gap[i] * w
    }
    for (const { i, a, b, f } of this.seam) for (let k = 0; k < 3; k++) P[i * 3 + k] = P[a * 3 + k] * (1 - f) + P[b * 3 + k] * f
    const T = draped.triangles
    for (const r of this.ride) {
      const B = basis(P, Q, T, r.t, r.u, r.v)
      for (let k = 0; k < 3; k++) { P[r.i * 3 + k] = B[9 + k] + B[k] * r.o[0] + B[3 + k] * r.o[1] + B[6 + k] * r.o[2]; Q[r.i * 3 + k] = B[k] * r.n[0] + B[3 + k] * r.n[1] + B[6 + k] * r.n[2] }
      out.strain[r.i] = 0; out.gap[r.i] = 0
    }
  }
}

/** Matches the open edge of the part before this point with the open edge of the part after it. */
function seamOf(d: Draped, from: number) {
  const T = d.triangles, S = d.sewn, P = d.positions, count = new Map<number, number>(), key = (a: number, b: number) => Math.min(S[a], S[b]) * 1048576 + Math.max(S[a], S[b]), next = (t: number) => T[t - (t % 3) + ((t + 1) % 3)]
  for (let t = 0; t < T.length; t++) { const k = key(T[t], next(t)); count.set(k, (count.get(k) ?? 0) + 1) }
  const up = new Set<number>(), low: [number, number][] = []
  for (let t = 0; t < T.length; t++) { const a = T[t], b = next(t); if (count.get(key(a, b)) !== 1) continue; if (a < from) up.add(a).add(b); else low.push([a, b]) }
  const out: { i: number; a: number; b: number; f: number }[] = []
  for (const i of up) {
    let best = 0.006 ** 2, hit: (typeof out)[0] | null = null
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]
    for (const [a, b] of low) {
      const ex = P[b * 3] - P[a * 3], ey = P[b * 3 + 1] - P[a * 3 + 1], ez = P[b * 3 + 2] - P[a * 3 + 2], dx = x - P[a * 3], dy = y - P[a * 3 + 1], dz = z - P[a * 3 + 2]
      const f = Math.max(0, Math.min(1, (ex * dx + ey * dy + ez * dz) / (ex * ex + ey * ey + ez * ez || 1))), g = (ex * f - dx) ** 2 + (ey * f - dy) ** 2 + (ez * f - dz) ** 2
      if (g < best) { best = g; hit = { i, a, b, f } }
    }
    if (hit) out.push(hit)
  }
  return out
}

const F = new Float64Array(12)
/** Axes and place of a spot on the cloth: along its first edge, across, outwards, and where it is. */
export function basis(P: ArrayLike<number>, N: ArrayLike<number>, T: ArrayLike<number>, t: number, u: number, v: number) {
  const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3, w = 1 - u - v
  let nx = N[a] * w + N[b] * u + N[c] * v, ny = N[a + 1] * w + N[b + 1] * u + N[c + 1] * v, nz = N[a + 2] * w + N[b + 2] * u + N[c + 2] * v, l = 1 / (Math.hypot(nx, ny, nz) || 1)
  nx *= l; ny *= l; nz *= l
  let x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2]
  const d = x * nx + y * ny + z * nz
  x -= d * nx; y -= d * ny; z -= d * nz; l = 1 / (Math.hypot(x, y, z) || 1); x *= l; y *= l; z *= l
  F[0] = x; F[1] = y; F[2] = z; F[3] = ny * z - nz * y; F[4] = nz * x - nx * z; F[5] = nx * y - ny * x; F[6] = nx; F[7] = ny; F[8] = nz
  for (let k = 0; k < 3; k++) F[9 + k] = P[a + k] * w + P[b + k] * u + P[c + k] * v
  return F
}
