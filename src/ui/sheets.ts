import * as THREE from 'three'
import type { Tint } from '../garments/kit/build'
import type { V3 } from './bodyShape'

/** On the body, on the nearest cloth point by point, or on the cloth as one stiff piece. */
export interface Part { from: number; to: number; on: 'body' | 'cloth' | 'stiff' }
interface Opts { /** The sheet closes into a ring along u. */ ring?: boolean; tint?: Tint; /** Which rims are hemmed: v = 0, v = 1. */ hems?: (0 | 1)[]; /** Seams at these shares of u. */ seams?: number[]; /** Positive where the cloth is kept, in mm. */ cut?: (u: number, v: number, p: V3) => number; rib?: boolean }

/** Collects cloth that is laid out directly instead of draped. Everything ends up in a few meshes that share the garment's material. */
export class Sheets {
  readonly pos: number[] = []; readonly uv: number[] = []; readonly line: number[] = []; readonly cut: number[] = []; readonly col: number[] = []; readonly rib: number[] = []; readonly idx: number[] = []; readonly nor: number[] = []

  /** What each stretch of points follows when the figure moves. */
  readonly parts: Part[] = []
  kind: Part['on'] = 'cloth'
  /** Ends a stretch: everything added since the last one. */
  mark(on = this.kind) { const from = this.parts.at(-1)?.to ?? 0, to = this.pos.length / 3; if (to > from) this.parts.push({ from, to, on }) }

  constructor(readonly tint: (t: Tint) => THREE.Color) {}

  /** A sheet over a grid of nu × nv cells. f gives points in mm. */
  sheet(nu: number, nv: number, f: (u: number, v: number) => V3, o: Opts = {}) {
    const P: V3[] = [], w = nu + 1, base = this.pos.length / 3, c = this.tint(o.tint ?? 'main')
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(f(o.ring && i === nu ? 0 : i / nu, j / nv))
    const d = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), along = new Array(P.length).fill(0) as number[], down = new Array(P.length).fill(0) as number[]
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const k = j * w + i; if (i) along[k] = along[k - 1] + d(P[k], P[k - 1]); if (j) down[k] = down[k - w] + d(P[k], P[k - w]) }
    const N = P.map(() => new THREE.Vector3()), a = new THREE.Vector3(), b = new THREE.Vector3(), tris: number[] = []
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * w + i; tris.push(k, k + w, k + 1, k + 1, k + w, k + w + 1) }
    for (let t = 0; t < tris.length; t += 3) { const [x, y, z] = [P[tris[t]], P[tris[t + 1]], P[tris[t + 2]]]; a.set(y[0] - x[0], y[1] - x[1], y[2] - x[2]); b.set(z[0] - x[0], z[1] - x[1], z[2] - x[2]); a.cross(b); for (let q = 0; q < 3; q++) N[tris[t + q]].add(a) }
    // The right side faces away from the middle; shadows need to know which side that is.
    const m = P.reduce((q, p) => [q[0] + p[0] / P.length, q[1] + p[1] / P.length, q[2] + p[2] / P.length], [0, 0, 0])
    if (P.reduce((q, p, i) => q + N[i].x * (p[0] - m[0]) + N[i].y * (p[1] - m[1]) + N[i].z * (p[2] - m[2]), 0) < 0) { for (const n of N) n.negate(); for (let t = 0; t < tris.length; t += 3) [tris[t], tris[t + 1]] = [tris[t + 1], tris[t]] }
    if (o.ring) for (let j = 0; j <= nv; j++) { const q = N[j * w].add(N[j * w + nu]); N[j * w + nu].copy(q) }
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const k = j * w + i, p = P[k], n = N[k].normalize(), long = along[j * w + nu], high = down[nv * w + i]
      this.pos.push(p[0] / 1000, p[1] / 1000, p[2] / 1000); this.nor.push(n.x, n.y, n.z)
      // Cloth lies on the table of its widest row, so that weave and ribs run straight.
      this.uv.push(along[Math.round(nv / 2) * w + i], down[k])
      const keep = o.cut ? o.cut(i / nu, j / nv, p) : 99
      this.line.push(Math.min(99, ...(o.seams ?? []).map((s) => Math.abs(i / nu - s) * long)), Math.min(99, ...(o.hems ?? []).map((h) => (h ? high - down[k] : down[k])), o.cut && o.hems ? keep : 99), 99, 99)
      this.cut.push(keep); this.col.push(c.r, c.g, c.b); this.rib.push(o.rib ? 1 : 0)
    }
    // Cells that are cut away completely are left out, and so are points beyond the cloth they lie on, which come back as the origin.
    const lost = P.map((p) => Math.hypot(...p) < 20)
    for (let t = 0; t < tris.length; t += 3) if (!lost[tris[t]] && !lost[tris[t + 1]] && !lost[tris[t + 2]] && Math.max(this.cut[base + tris[t]], this.cut[base + tris[t + 1]], this.cut[base + tris[t + 2]]) >= 0) this.idx.push(base + tris[t], base + tris[t + 1], base + tris[t + 2])
  }

  /** A band along a path, standing square to the given outward directions. */
  band(path: V3[], out: V3[], wide: number | ((t: number) => number), o: Opts = {}) {
    const n = path.length - 1
    if (n < 1) return
    this.sheet(n, 2, (u, v) => {
      const i = Math.min(n, Math.round(u * n)), p = path[i], a = path[Math.max(0, i - 1)], b = path[Math.min(n, i + 1)], t = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), s = new THREE.Vector3(...out[i]).cross(t).normalize(), w = (typeof wide === 'number' ? wide : wide(u)) * (v - 0.5)
      return [p[0] + s.x * w, p[1] + s.y * w, p[2] + s.z * w]
    }, o)
  }

  tube(path: V3[], r: number | ((t: number) => number), o: Opts = {}, sides = 10) {
    const pts = path.map((p) => new THREE.Vector3(...p)), curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), n = Math.max(6, Math.min(160, path.length * 4)), fr = curve.computeFrenetFrames(n, false), at = curve.getSpacedPoints(n)
    this.sheet(n, sides, (u, v) => {
      const i = Math.round(u * n), a = v * 2 * Math.PI, R = typeof r === 'number' ? r : r(u), p = at[i], N = fr.normals[i], B = fr.binormals[i]
      return [p.x + (N.x * Math.cos(a) + B.x * Math.sin(a)) * R, p.y + (N.y * Math.cos(a) + B.y * Math.sin(a)) * R, p.z + (N.z * Math.cos(a) + B.z * Math.sin(a)) * R]
    }, o)
  }

  ball(c: V3, r: number | V3, o: Opts = {}, n = 24) {
    const [a, b, d] = typeof r === 'number' ? [r, r, r] : r
    this.sheet(n, Math.round(n / 2), (u, v) => [c[0] + a * Math.sin(v * Math.PI) * Math.sin(-u * 2 * Math.PI), c[1] + b * Math.cos(v * Math.PI), c[2] + d * Math.sin(v * Math.PI) * Math.cos(u * 2 * Math.PI)], { ...o, ring: true })
  }

  /** A tied bow: two loops, a knot and, if asked for, two ends. p is where it sits, n points away from the cloth. */
  bow(p: V3, n: V3, W: number, H: number, tint: Tint = 'main', ends = W * 0.55) {
    const N = new THREE.Vector3(...n).normalize(), up = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3().crossVectors(up, N).normalize(), Y = new THREE.Vector3().crossVectors(N, X).normalize()
    const at = (x: number, y: number, z: number): V3 => [p[0] + X.x * x + Y.x * y + N.x * z, p[1] + X.y * x + Y.y * y + N.y * z, p[2] + X.z * x + Y.z * y + N.z * z]
    const stiff = this.kind === 'body' ? 'body' : 'stiff'
    this.mark()
    for (const k of [1, -1]) this.sheet(28, 6, (u, v) => { const a = u * 2 * Math.PI, x = (1 - Math.cos(a)) * W * 0.25, open = Math.sin(a) * H * 0.17, wide = H * (0.28 + 0.72 * Math.sin((x / (W * 0.5)) * Math.PI * 0.62)); return at(k * x, (v - 0.5) * wide - x * 0.1, 4 + H * 0.1 + open + 2 * Math.sin(v * Math.PI * 3)) }, { tint, hems: [0, 1] })
    this.ball(at(0, 0, H * 0.13 + 3), [W * 0.075, H * 0.2, H * 0.17], { tint }, 16)
    this.mark(stiff)
    for (const k of [1, -1]) if (ends) this.sheet(14, 4, (u, v) => { const wide = H * (0.24 + 0.3 * u), x = W * 0.06 + u * ends * 0.34; return at(k * (x + (v - 0.5) * wide), -u * ends + (v - 0.5) * wide * 0.3 * (u > 0.95 ? 1 : 0.2), 3 + 3 * Math.sin(u * 5)) }, { tint })
    this.mark('cloth')
  }

  mesh(mat: THREE.Material): THREE.Mesh | null {
    if (!this.idx.length) return null
    // Points that belong to no cell would only confuse the camera.
    const used = new Uint8Array(this.pos.length / 3), one = this.idx[0] * 3
    for (const i of this.idx) used[i] = 1
    used.forEach((u, i) => { if (!u) for (let c = 0; c < 3; c++) this.pos[i * 3 + c] = this.pos[one + c] })
    const g = new THREE.BufferGeometry(), put = (n: string, a: number[], k: number) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k))
    put('position', this.pos, 3); put('normal', this.nor, 3); put('color', this.col, 3); put('aCloth', this.uv, 2); put('aLine', this.line, 4); put('aRib', this.rib, 1); put('aCut', this.cut, 1); put('aFold', new Array(this.cut.length).fill(0), 1)
    g.setIndex(this.idx)
    const m = new THREE.Mesh(g, mat)
    m.castShadow = m.receiveShadow = true
    this.mark(); m.userData.parts = this.parts
    return m
  }
}
