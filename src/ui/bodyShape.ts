import { landmark, type BodyData } from '../body/mesh'
import { hull, slice, type Vec } from '../body/tape'
import { vertexNormals } from '../drape/sdf'

export type V3 = [number, number, number]
type Flat2 = [number, number][]
const TURN = 96, STEP = 8

/** Distance of a convex outline from (0, cz) in each direction, measured from the second axis. */
export function polar(h: Flat2, cz: number, out: Float32Array) {
    for (let a = 0; a < out.length; a++) {
      const th = (a / out.length) * 2 * Math.PI, dx = Math.sin(th), dz = Math.cos(th)
      for (let j = 0; j < h.length; j++) {
        const A = h[j], B = h[(j + 1) % h.length], ex = B[0] - A[0], ez = B[1] - A[1], det = ex * dz - ez * dx
        if (Math.abs(det) < 1e-9) continue
        // Ray (dx, dz)·r meets A + e·s.
        const ax = A[0], az = A[1] - cz, r = (ex * az - ez * ax) / det, s = Math.abs(ex) > Math.abs(ez) ? (r * dx - ax) / ex : (r * dz - az) / ez
        if (r > 0 && s >= -1e-6 && s <= 1 + 1e-6) out[a] = Math.max(out[a], r)
      }
    }
  }

/** Measures the figure from outside, so that hats, belts and capes can be laid round it. All lengths in mm. */
export class BodyShape {
  readonly top: number; readonly nape: number; readonly neck: V3; readonly shoulder: V3; readonly elbow: V3; readonly wrist: V3; readonly crotch: number
  /** Size of the head compared with an average woman's. */
  readonly k: number
  readonly chin: number; readonly mouth: number; readonly nose: number; readonly eyes: number; readonly brow: number
  readonly normals: Float32Array

  constructor(readonly d: BodyData, readonly p: Float32Array) {
    const at = (n: string) => landmark(d, p, n)
    let top = 0, crotch = 1e9
    for (let i = 0; i < d.vertices; i++) top = Math.max(top, p[i * 3 + 1])
    for (let i = 0; i < d.vertices; i++) if (Math.abs(p[i * 3]) < top * 0.0026 && p[i * 3 + 1] > top * 0.35) crotch = Math.min(crotch, p[i * 3 + 1])
    this.top = top; this.crotch = crotch; this.k = top / 1680
    this.neck = at('neck'); this.nape = this.neck[1] - 16 * this.k; this.shoulder = at('l-shoulder'); this.elbow = at('l-elbow'); this.wrist = at('l-hand')
    this.chin = top - 205 * this.k; this.mouth = top - 166 * this.k; this.nose = top - 134 * this.k; this.eyes = top - 108 * this.k; this.brow = top - 84 * this.k
    this.normals = vertexNormals(p, d.triangles, d.vertices)
  }

  /** The axis that everything is laid round: through the trunk, and further forward through the head. */
  axis(y: number) { const t = Math.min(1, Math.max(0, (y - this.nape - 10 * this.k) / (70 * this.k))); return (12 + 35 * t) * this.k }

  private rows = new Map<string, Float32Array>()
  private row(i: number, mode: 'body' | 'all'): Float32Array {
    const key = mode + i, hit = this.rows.get(key)
    if (hit) return hit
    const y = i * STEP, cz = this.axis(y), out = new Float32Array(TURN)
    if (y < this.top && y > 0) {
      const wide = this.top * 0.13, pts: Flat2 = []
      for (const l of slice(this.p, this.d.triangles, [0, y, 0], [1, 0, 0], [0, 0, 1])) if (mode === 'all' || Math.abs(l.reduce((s, q) => s + q[0], 0) / l.length) < wide) pts.push(...l)
      // Where the arms grow into the trunk, the tape stays as wide as the chest just below them.
      const pit = this.shoulder[1] - 175 * this.k
      if (mode === 'body' && y > pit && y < this.nape - 20 * this.k) { const lim = Math.max(this.shoulder[0], this.radius(pit - STEP, Math.PI / 2)) + 4; for (const q of pts) q[0] = Math.max(-lim, Math.min(lim, q[0])) }
      if (pts.length > 2) polar(hull(pts), cz, out)
    }
    this.rows.set(key, out)
    return out
  }
  /** Distance from the axis to a tape pulled tight round the figure at this height. */
  radius(y: number, th: number, mode: 'body' | 'all' = 'body'): number {
    const u = y / STEP, i = Math.floor(u), f = u - i, a = (((th / (2 * Math.PI)) % 1) + 1) % 1 * TURN, j = Math.floor(a), g = a - j
    const one = (r: Float32Array) => r[j % TURN] * (1 - g) + r[(j + 1) % TURN] * g, lo = one(this.row(i, mode)), hi = one(this.row(i + 1, mode))
    return lo && hi ? lo * (1 - f) + hi * f : Math.max(lo, hi)
  }
  at(y: number, th: number, r: number): V3 { return [Math.sin(th) * r, y, this.axis(y) + Math.cos(th) * r] }
  /** On the body, lifted off it. */
  on(y: number, th: number, gap = 0, mode: 'body' | 'all' = 'body'): V3 { return this.at(y, th, this.radius(y, th, mode) + gap) }

  /** Largest radius between two heights: cloth that hangs from the upper one. */
  hang(from: number, y: number, th: number, mode: 'body' | 'all' = 'body') {
    let r = 0
    for (let q = from; q > y; q -= STEP * 2) r = Math.max(r, this.radius(q, th, mode))
    return Math.max(r, this.radius(y, th, mode))
  }

  /** Outline of the trunk in an upright plane x = const, from a height in front over the shoulder to one behind. */
  over(x: number, from: number, to: number): V3[] {
    const pts = slice(this.p, this.d.triangles, [x, 0, 0], [0, 0, 1], [0, 1, 0]).flat().filter((q) => q[1] > Math.min(from, to) - 60 && q[1] < this.nape + 90 * this.k) as Flat2
    if (pts.length < 3) return []
    const h = hull(pts), cz = this.axis(from), cy = (Math.max(...h.map((q) => q[1])) + Math.min(from, to)) / 2
    const ring = h.map((q) => ({ q, a: (Math.atan2(q[1] - cy, q[0] - cz) + 2.5 * Math.PI) % (2 * Math.PI) })).filter(({ q }) => q[1] > (q[0] > cz ? from : to)).sort((a, b) => a.a - b.a)
    // Upwards in front (small angles), over the top, down the back.
    const front = h.filter((q) => q[0] > cz), back = h.filter((q) => q[0] <= cz)
    const side = (l: Flat2, y: number) => { const s = [...l].sort((a, b) => Math.abs(a[1] - y) - Math.abs(b[1] - y)); return s[0] }
    const a = side(front, from), b = side(back, to)
    return [...(a ? [[x, from, a[0]] as V3] : []), ...ring.map(({ q }) => [x, q[1], q[0]] as V3), ...(b ? [[x, to, b[0]] as V3] : [])]
  }

  /** Way along the arm from the shoulder, and how far a point lies from that line. */
  arm(x: number, y: number, z: number): { s: number; off: number } {
    const P: V3 = [Math.abs(x), y, z], seg = (A: V3, B: V3, open: boolean) => {
      const e = B.map((v, i) => v - A[i]), l2 = e.reduce((s, v) => s + v * v, 0), t0 = e.reduce((s, v, i) => s + v * (P[i] - A[i]), 0) / l2, t = open ? Math.max(0, t0) : Math.min(1, Math.max(0, t0))
      return { t, l: Math.sqrt(l2), off: Math.hypot(...e.map((v, i) => A[i] + v * t - P[i])) }
    }
    const a = seg(this.shoulder, this.elbow, false), b = seg(this.elbow, this.wrist, true)
    return a.off < b.off ? { s: a.t * a.l, off: a.off } : { s: a.l + b.t * b.l, off: b.off }
  }
  readonly armLength = () => Math.hypot(...this.elbow.map((v, i) => v - this.shoulder[i])) + Math.hypot(...this.wrist.map((v, i) => v - this.elbow[i]))
  /** Rings round a hand from the wrist to beyond the fingertips. */
  hand(side: 1 | -1, n: number, turn: number, gap: number, cuff: number): V3[][] {
    const dir = this.wrist.map((v, i) => v - this.elbow[i]) as V3, l = Math.hypot(...dir), d = dir.map((v) => v / l) as V3
    d[0] *= side
    const w: V3 = [this.wrist[0] * side, this.wrist[1], this.wrist[2]], cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = (a: V3): V3 => { const m = Math.hypot(...a); return a.map((v) => v / m) as V3 }
    const u = norm(cross([0, 1, 0], d)), v = cross(d, u), long = 190 * this.k, rings: V3[][] = []
    const raw: { c: number[]; r: number[] }[] = [], frames: Vec[] = []
    let last = { c: [0, 0], r: new Array(turn).fill(28 * this.k) as number[] }
    for (let i = 0; i <= n; i++) {
      const t = -cuff + ((long + cuff) * i) / n, o = w.map((q, j) => q + d[j] * t) as Vec, pts = slice(this.p, this.d.triangles, o, u as Vec, v as Vec, 110 * this.k).flat() as Flat2
      if (pts.length > 4 && t < long - 4) {
        const h = hull(pts), c = h.reduce((s, q) => [s[0] + q[0] / h.length, s[1] + q[1] / h.length], [0, 0])
        last = { c, r: Array.from({ length: turn }, (_, a) => { const th = (a / turn) * 2 * Math.PI; return Math.max(...h.map((q) => (q[0] - c[0]) * Math.cos(th) + (q[1] - c[1]) * Math.sin(th))) + gap }) }
      } else last = { c: last.c, r: last.r.map((r) => r * 0.72) }
      // The end is rounded instead of following single fingers.
      const was = raw[i - 1]
      if (was && t > 60 * this.k && t < long - 4) last.r = last.r.map((r, a) => { const th = (a / turn) * 2 * Math.PI; return Math.max(r, was.r[a] * 0.95 + (was.c[0] - last.c[0]) * Math.cos(th) + (was.c[1] - last.c[1]) * Math.sin(th)) })
      raw.push(last); frames.push(o)
    }
    // Cloth bridges the gaps between thumb and fingers.
    for (let i = 0; i <= n; i++) {
      const near = [-2, -1, 0, 1, 2].map((d) => raw[Math.max(0, Math.min(n - 4, i + d))]), o = frames[i], last = { c: [0, 1].map((j) => near.reduce((s, q) => s + q.c[j] / 5, 0)), r: i > n - 4 ? raw[n - 4].r.map((own) => own * Math.sqrt(Math.max(0, 1 - ((i - n + 4) / 4) ** 2))) : raw[i].r.map((own, a) =>  Math.max(own + 2, near.reduce((s, q) => s + q.r[a] / 5, 0))) }
      rings.push(last.r.map((r, a) => { const th = (a / turn) * 2 * Math.PI, x = last.c[0] + r * Math.cos(th), y = last.c[1] + r * Math.sin(th); return o.map((q, j) => q + u[j] * x + v[j] * y) as V3 }))
    }
    return rings
  }
}
