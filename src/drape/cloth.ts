import type { BodyField } from './sdf'

/** SI units throughout: metres, kilograms, seconds. */
export interface Fabric {
  /** kg per square metre */
  weight: number
  /** N per metre width for 100 % stretch */
  stiffness: number
  bend: number
}

export interface Seamed { a: number; b: number }

/** Position-based cloth (XPBD with many small steps). */
export class Cloth {
  readonly n: number
  readonly prev: Float32Array
  readonly vel: Float32Array
  readonly w: Float32Array
  private ea: Uint32Array; private eb: Uint32Array; private el: Float32Array; private ek: Float32Array
  private ba: Uint32Array; private bb: Uint32Array; private bl: Float32Array; private bk: Float32Array
  seams: Seamed[] = []
  seamGap: Float32Array = new Float32Array(0)
  damping = 3
  thickness = 0.004
  friction = 0.25
  gravity = 9.81
  /** How strongly the cloth resists being squashed, compared with being stretched. Knit buckles instead; an interfaced collar does not. */
  push = 0.05
  /** Vertices that keep their height: the waistband of a skirt. */
  hold: { v: number; y: number }[] = []
  /** Which half of the body a vertex belongs to (1, -1, or 0 for the middle), so that two trouser legs stay apart. */
  half: Int8Array | null = null

  /** rest: flat pattern position of each triangle corner (6 numbers per triangle, metres). */
  constructor(readonly pos: Float32Array, readonly tris: Uint32Array, rest: Float32Array, readonly fabric: Fabric, soft?: Float32Array, hem?: Uint8Array, gathered = false) {
    this.n = pos.length / 3
    this.prev = Float32Array.from(pos)
    this.vel = new Float32Array(pos.length)
    const mass = new Float32Array(this.n)
    const edges = new Map<number, { l: number; c: number; opp: { v: number; along: number; high: number }[]; k: number; hem: number }>()
    for (let t = 0; t < tris.length; t += 3) {
      const r = t * 2, q = [[rest[r], rest[r + 1]], [rest[r + 2], rest[r + 3]], [rest[r + 4], rest[r + 5]]]
      const area = Math.abs((q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1])) / 2
      for (let k = 0; k < 3; k++) {
        mass[tris[t + k]] += (area * fabric.weight * (hem?.[t / 3] ? 2 : 1)) / 3
        const i = tris[t + k], j = tris[t + ((k + 1) % 3)], o = tris[t + ((k + 2) % 3)]
        if (i === j) continue
        const key = i < j ? i * 2097152 + j : j * 2097152 + i
        const l = Math.hypot(q[k][0] - q[(k + 1) % 3][0], q[k][1] - q[(k + 1) % 3][1])
        const e = edges.get(key)
        const s = soft ? soft[t / 3] : 1, h = hem ? hem[t / 3] : 0
        // Where the far corner sits relative to this edge, measured from the lower-numbered end.
        const from = i < j ? q[k] : q[(k + 1) % 3], to = i < j ? q[(k + 1) % 3] : q[k], far = q[(k + 2) % 3]
        const along = l ? ((far[0] - from[0]) * (to[0] - from[0]) + (far[1] - from[1]) * (to[1] - from[1])) / l : 0
        const opp = { v: o, along, high: l ? (2 * area) / l : 0 }
        if (e) { if (gathered) e.l = Math.min(e.l, l); else { e.l += l; e.c++ } e.opp.push(opp); e.k = Math.max(e.k, s); e.hem = Math.max(e.hem, h) } else edges.set(key, { l, c: 1, opp: [opp], k: s, hem: h })
      }
    }
    this.w = Float32Array.from(mass, (m) => 1 / Math.max(m, 1e-7))
    const E = [...edges.entries()].map(([key, e]) => ({ i: Math.floor(key / 2097152), j: key % 2097152, l: e.l / e.c, opp: e.opp, k: e.k, hem: e.hem }))
    this.ea = Uint32Array.from(E, (e) => e.i); this.eb = Uint32Array.from(E, (e) => e.j)
    this.el = Float32Array.from(E, (e) => e.l); this.ek = Float32Array.from(E, (e) => e.k)
    // Bending: hold the two far corners of neighbouring triangles apart at their flat distance.
    const B = E.filter((e) => e.opp.length === 2 && e.opp[0].v !== e.opp[1].v)
      .map((e) => ({ a: e.opp[0].v, b: e.opp[1].v, l: Math.hypot(e.opp[0].along - e.opp[1].along, e.opp[0].high + e.opp[1].high), k: e.hem ? 5 : 1 }))
    this.ba = Uint32Array.from(B, (b) => b.a); this.bb = Uint32Array.from(B, (b) => b.b)
    this.bl = Float32Array.from(B, (b) => b.l); this.bk = Float32Array.from(B, (b) => b.k)
  }

  step(dt: number, body: BodyField, seamPull = 1) {
    const { pos: p, prev, vel, w, n } = this
    const keep = Math.exp(-this.damping * dt), g = this.gravity * dt
    for (let i = 0; i < n * 3; i += 3) {
      if (!w[i / 3]) { prev[i] = p[i]; prev[i + 1] = p[i + 1]; prev[i + 2] = p[i + 2]; continue }
      vel[i + 1] -= g
      for (let k = i; k < i + 3; k++) { prev[k] = p[k]; p[k] += vel[k] * keep * dt }
    }
    const k0 = this.fabric.stiffness * 0.87, dt2 = dt * dt
    this.solve(this.ea, this.eb, this.el, this.ek, 1 / (k0 * dt2), this.push)
    this.solve(this.ba, this.bb, this.bl, this.bk, 1 / (this.fabric.bend * dt2), 1)
    for (let s = 0; s < this.seams.length; s++) {
      const a = this.seams[s].a, b = this.seams[s].b, i = a * 3, j = b * 3
      const dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz)
      const max = this.seamGap[s]
      if (d <= max || d < 1e-9) continue
      const c = (((d - max) / d) * seamPull) / (w[a] + w[b])
      p[i] += dx * c * w[a]; p[i + 1] += dy * c * w[a]; p[i + 2] += dz * c * w[a]
      p[j] -= dx * c * w[b]; p[j + 1] -= dy * c * w[b]; p[j + 2] -= dz * c * w[b]
    }
    for (const h of this.hold) p[h.v * 3 + 1] += (h.y - p[h.v * 3 + 1]) * 0.5
    if (this.half) for (let v = 0; v < n; v++) { const h = this.half[v]; if (h && w[v] && p[v * 3] * h < 0.0015) p[v * 3] = 0.0015 * h }
    this.collide(body)
    const inv = 1 / dt, vmax = 3
    for (let i = 0; i < n * 3; i++) { const v = (p[i] - prev[i]) * inv; vel[i] = v > vmax ? vmax : v < -vmax ? -vmax : v }
  }

  private solve(A: Uint32Array, B: Uint32Array, L: Float32Array, K: Float32Array, alpha: number, push: number) {
    const { pos: p, w } = this
    for (let e = 0; e < A.length; e++) {
      const a = A[e], b = B[e], i = a * 3, j = b * 3
      const dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2]
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz)
      if (d < 1e-9) continue
      const diff = d - L[e]
      const al = alpha / K[e] / (diff < 0 ? push : 1)
      const c = diff / d / (w[a] + w[b] + al)
      p[i] += dx * c * w[a]; p[i + 1] += dy * c * w[a]; p[i + 2] += dz * c * w[a]
      p[j] -= dx * c * w[b]; p[j + 1] -= dy * c * w[b]; p[j + 2] -= dz * c * w[b]
    }
  }

  private grad = new Float64Array(3)
  private collide(body: BodyField) {
    const { pos: p, prev, w, n, grad, thickness, friction } = this
    for (let v = 0; v < n; v++) {
      if (!w[v]) continue
      const i = v * 3, d = body.sample(p[i], p[i + 1], p[i + 2], grad)
      if (d >= thickness) continue
      const l = Math.hypot(grad[0], grad[1], grad[2])
      if (l < 1e-9) continue
      const nx = grad[0] / l, ny = grad[1] / l, nz = grad[2] / l, push = Math.min(thickness - d, 0.02)
      p[i] += nx * push; p[i + 1] += ny * push; p[i + 2] += nz * push
      const mx = p[i] - prev[i], my = p[i + 1] - prev[i + 1], mz = p[i + 2] - prev[i + 2], mn = mx * nx + my * ny + mz * nz
      const tx = mx - mn * nx, ty = my - mn * ny, tz = mz - mn * nz, t = Math.hypot(tx, ty, tz)
      // Coulomb friction: grip grows with how hard the cloth is pressed on, plus a little cling.
      const grip = t > 1e-12 ? Math.min(1, (friction * push + 2e-7) / t) : 0
      p[i] -= tx * grip; p[i + 1] -= ty * grip; p[i + 2] -= tz * grip
      // Landing on the body must not bounce: drop the speed along the surface normal.
      prev[i] += mn * nx; prev[i + 1] += mn * ny; prev[i + 2] += mn * nz
    }
  }

  speed(): number {
    let s = 0
    for (let i = 0; i < this.vel.length; i++) s += this.vel[i] * this.vel[i]
    return Math.sqrt(s / this.n)
  }
}
