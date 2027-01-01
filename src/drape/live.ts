import type { BodyData } from '../body/mesh'
import { skin, type Rig } from '../body/rig'
import type { Draped, SimCloth } from './drape'
import { spot, U, V } from './near'
import { vertexNormals } from './sdf'

/**
 * Cloth on a moving body, calculated as it happens. Position-based (XPBD) with many small steps, in SI units.
 * Each point of the cloth knows the patch of skin closest to it; the skin moves, pushes and drags the cloth along.
 */
export class LiveCloth {
  readonly n: number
  readonly x: Float32Array
  private p: Float32Array; v: Float32Array; w: Float32Array
  private tris: Uint32Array
  // Threads, longer stretches of cloth, and bending across every inner edge.
  private ea: Uint32Array; private eb: Uint32Array; private el: Float32Array; private ek: Float32Array; private ep: Float32Array
  private la: Uint32Array; private lb: Uint32Array; private ll: Float32Array; private lk: Float32Array
  private hi: Uint32Array; private hk: Float32Array; private ha: Float32Array
  // Sewn to another garment, or held on the skin.
  private ja: Uint32Array; private jb: Uint32Array; private jw: Float32Array
  /** Threads from here on run over a seam between two garments. */
  private seamAt: number
  private half: Int8Array; private density: Float32Array; private thick: Float32Array
  private sheets: { s: SimCloth; at: number }[] = []
  /** Crosswise stretch of every triangle needs its flat shape. */
  private flat: Float32Array
  normals: Float32Array
  // The body: skin points now and at the end of the step.
  private rest: Float32Array; private restN: Float32Array
  private b0: Float32Array; private b1: Float32Array; private n0: Float32Array; private n1: Float32Array
  private ring: Uint32Array; private ringAt: Uint32Array; private fan: Uint32Array; private fanAt: Uint32Array
  private solid: Uint8Array; private hand: Uint8Array; private wide: Uint8Array
  private near: Int32Array; private ct: Int32Array; private cu: Float32Array; private cv: Float32Array
  /** How far from the skin cloth under a belt may get. */
  private roof: Float32Array
  private hold: { v: number; t: number; u: number; w: number; off: number }[] = []
  private pairs = new Int32Array(0); private pairR = new Float32Array(0); private pairN = 0
  private close = new Map<number, number>()
  private frame = 0
  readonly tuning = { air: 0.55, friction: 0.45, damping: 0.5, inner: 60, substeps: 1 / 400 }

  constructor(readonly d: BodyData, body: Float32Array, readonly rig: Rig, readonly garment: Draped) {
    const sims = garment.sim!, n = sims.reduce((s, q) => s + q.positions.length / 3, 0)
    this.n = n
    this.x = new Float32Array(n * 3); this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.w = new Float32Array(n)
    this.half = new Int8Array(n); this.wide = new Uint8Array(n); this.density = new Float32Array(n); this.thick = new Float32Array(n); this.normals = new Float32Array(n * 3)
    const E: { i: number; j: number; l: number; k: number; push: number }[] = [], L: typeof E = [], H: { v: number[]; k: number[]; a: number }[] = []
    const tris: number[] = [], flat: number[] = []
    let at = 0
    for (const s of sims) { this.sheets.push({ s, at }); this.x.set(s.positions, at * 3); this.weave(s, at, E, L, H); for (const t of s.tris) tris.push(t + at); for (const r of s.rest) flat.push(r); at += s.positions.length / 3 }
    this.tris = Uint32Array.from(tris); this.flat = Float32Array.from(flat)
    const pack = (l: typeof E) => [Uint32Array.from(l, (e) => e.i), Uint32Array.from(l, (e) => e.j), Float32Array.from(l, (e) => e.l), Float32Array.from(l, (e) => e.k)] as const
    ;[this.ea, this.eb, this.el, this.ek] = pack(E); this.ep = Float32Array.from(E, (e) => e.push)
    ;[this.la, this.lb, this.ll, this.lk] = pack(L)
    this.hi = Uint32Array.from(H.flatMap((h) => h.v)); this.hk = Float32Array.from(H.flatMap((h) => h.k)); this.ha = Float32Array.from(H, (h) => h.a)

    // ---- The body
    const N = d.vertices, T = d.triangles
    this.rest = body.slice(0, N * 3); this.restN = vertexNormals(this.rest, T, N)
    this.b0 = this.rest.slice(); this.b1 = this.rest.slice(); this.n0 = this.restN.slice(); this.n1 = this.restN.slice()
    const fans: number[][] = Array.from({ length: N }, () => []), rings: Set<number>[] = Array.from({ length: N }, () => new Set())
    for (let t = 0; t < T.length; t += 3) for (let k = 0; k < 3; k++) { const a = T[t + k]; fans[a].push(t); rings[a].add(T[t + ((k + 1) % 3)]); rings[a].add(T[t + ((k + 2) % 3)]) }
    const pile = (l: Iterable<number>[]) => { const start = new Uint32Array(N + 1), all: number[] = []; l.forEach((q, i) => { start[i] = all.length; for (const v of q) all.push(v) }); start[N] = all.length; return [Uint32Array.from(all), start] as const }
    ;[this.fan, this.fanAt] = pile(fans); [this.ring, this.ringAt] = pile(rings)
    // Clothes never rest on the face.
    this.solid = new Uint8Array(N)
    const skip = new Set(rig.bones.flatMap((b, i) => (/^head/.test(b) ? [i] : [])))
    for (let i = 0; i < N; i++) this.solid[i] = skip.has(rig.index[i * 4]) ? 0 : 1
    this.hand = Uint8Array.from({ length: N }, (_, i) => (/^(hand|thumb|index|middle|ring|pinky)/.test(rig.bones[rig.index[i * 4]]) ? 1 : 0))
    this.near = new Int32Array(n); this.ct = new Int32Array(n).fill(-1); this.cu = new Float32Array(n); this.cv = new Float32Array(n)
    this.sort(this.b0)
    for (let i = 0; i < n; i++) this.near[i] = this.nearest(this.x, i, this.b0)
    for (let i = 0; i < n; i++) this.touch(i, 1)

    // ---- What is sewn on or held
    const ja: number[] = [], jb: number[] = [], jw: number[] = [], over: [number, number, number][] = []
    for (const { s, at } of this.sheets) {
      for (const h of s.held) { const v = at + h, t = this.ct[v]; if (t >= 0) this.hold.push({ v, t, u: this.cu[v], w: this.cv[v], off: this.offset(v) }) }
      if (!s.pinned.length) continue
      const mine = [{ s, at }], others = this.sheets.filter((q) => q.at !== at), edge = Array.from(s.pinned, (h) => at + h), seam: [number, number][] = []
      const sew = (v: number, to: typeof mine) => {
        // The closest spot on the edge of the garment above.
        let best = Infinity, a = -1, b = -1, f = 0
        const x = this.x, o3 = v * 3
        for (const o of to) for (let t = 0; t < o.s.tris.length; t++) {
          const i = (o.at + o.s.tris[t]) * 3, j = (o.at + o.s.tris[t - (t % 3) + ((t + 1) % 3)]) * 3, ex = x[j] - x[i], ey = x[j + 1] - x[i + 1], ez = x[j + 2] - x[i + 2], dx = x[o3] - x[i], dy = x[o3 + 1] - x[i + 1], dz = x[o3 + 2] - x[i + 2]
          const u = Math.max(0, Math.min(1, (ex * dx + ey * dy + ez * dz) / (ex * ex + ey * ey + ez * ez || 1))), g = (ex * u - dx) ** 2 + (ey * u - dy) ** 2 + (ez * u - dz) ** 2
          if (g < best) { best = g; a = i / 3; b = j / 3; f = u }
        }
        if (a < 0) return
        ja.push(v); jb.push(a, b); jw.push(f); seam.push([v, f < 0.5 ? a : b])
      }
      for (const v of edge) sew(v, others)
      // The upper edge may have more points than the lower one. All of them are caught in the seam.
      const taken = new Set(jb), x = this.x
      for (const o of others) for (const v of rim(o.s)) {
        const i = (o.at + v) * 3
        if (!taken.has(o.at + v) && edge.some((q) => (x[q * 3] - x[i]) ** 2 + (x[q * 3 + 1] - x[i + 1]) ** 2 + (x[q * 3 + 2] - x[i + 2]) ** 2 < 0.02 ** 2)) sew(o.at + v, mine)
      }
      // The weight below hangs on long threads that run on over the seam.
      for (const [v, a] of seam) for (const [down, up] of [[0.04, 0.05], [0.14, 0.05], [0.14, 0.16], [0.35, 0.16], [0.7, 0.3]]) {
        const below = at <= v && v < at + s.positions.length / 3 ? v : a, above = below === v ? a : v, o = others.find((q) => q.at <= above && above < q.at + q.s.positions.length / 3)!
        const p = inward(s, below - at, down), q = inward(o.s, above - o.at, up)
        if (p && q) over.push([at + p[0], o.at + q[0], p[1] + q[1]])
      }
    }
    this.ja = Uint32Array.from(ja); this.jb = Uint32Array.from(jb); this.jw = Float32Array.from(jw)
    this.seamAt = this.la.length
    if (over.length) {
      const k = Math.max(...this.lk)
      this.la = Uint32Array.from([...this.la, ...over.map((o) => o[0])]); this.lb = Uint32Array.from([...this.lb, ...over.map((o) => o[1])])
      this.ll = Float32Array.from([...this.ll, ...over.map((o) => o[2])]); this.lk = Float32Array.from([...this.lk, ...over.map(() => k)])
    }
    this.roof = new Float32Array(n).fill(9)
    // Layers that already lie on each other may stay that close.
    this.gather(true)
    for (let e = 0; e < this.ea.length; e++) this.close.set(Math.min(this.ea[e], this.eb[e]) * 1048576 + Math.max(this.ea[e], this.eb[e]), 0)
  }

  /** Cloth between these heights lies under a belt and cannot stand off further than it does now. */
  belt(y0: number, y1: number) {
    for (let i = 0; i < this.n; i++) if (this.ct[i] >= 0 && this.x[i * 3 + 1] > y0 && this.x[i * 3 + 1] < y1) { const g = this.offset(i); if (g < 0.07) this.roof[i] = Math.max(g, this.thick[i] + 0.001) }
  }

  private offset(i: number) {
    const T = this.d.triangles, t = this.ct[i], a = T[t], b = T[t + 1], c = T[t + 2], u = this.cu[i], v = this.cv[i], w = 1 - u - v, N = this.n0
    let d = 0
    for (let k = 0; k < 3; k++) { const P = this.b0[a * 3 + k] * w + this.b0[b * 3 + k] * u + this.b0[c * 3 + k] * v, m = N[a * 3 + k] * w + N[b * 3 + k] * u + N[c * 3 + k] * v; d += (this.x[i * 3 + k] - P) * m }
    return d
  }

  /** Turns a flat, sewn mesh into threads and folds of this particular fabric. */
  private weave(s: SimCloth, at: number, E: { i: number; j: number; l: number; k: number; push: number }[], L: typeof E, H: { v: number[]; k: number[]; a: number }[]) {
    const knit = s.stretch > 5, q = s.rest, T = s.tris, n = s.positions.length / 3, mass = new Float32Array(n)
    // Newton per metre of width for 100 % stretch: across, along, and on the bias, where woven cloth gives way easily.
    const across = knit ? 100 * (30 / Math.max(8, s.stretch)) : 2600, along = knit ? across * 1.9 : 3200, bias = knit ? across * 0.8 : 420
    const firm = (dx: number, dy: number) => { const l = Math.hypot(dx, dy) || 1, c = (dx / l) ** 2, r = (dy / l) ** 2, m = 4 * c * r; return (across * c * c + along * r * r) / (c * c + r * r) * (1 - m) + bias * m }
    const edges = new Map<number, { l: number; c: number; k: number; o: { v: number; a: number; h: number }[]; soft: number; hem: number; area: number }>()
    for (let t = 0; t < T.length; t += 3) {
      const P = [0, 1, 2].map((k) => [q[(t + k) * 2], q[(t + k) * 2 + 1]]), area = Math.abs((P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (P[1][1] - P[0][1])) / 2
      for (let k = 0; k < 3; k++) {
        const i = T[t + k], j = T[t + ((k + 1) % 3)], o = T[t + ((k + 2) % 3)], A = P[k], B = P[(k + 1) % 3], C = P[(k + 2) % 3]
        mass[i] += (area * s.weight * (s.hem[t / 3] ? 2 : 1)) / 3
        if (i === j) continue
        const key = Math.min(i, j) * 1048576 + Math.max(i, j), l = Math.hypot(B[0] - A[0], B[1] - A[1]), F = i < j ? A : B, G = i < j ? B : A
        const a = l ? ((C[0] - F[0]) * (G[0] - F[0]) + (C[1] - F[1]) * (G[1] - F[1])) / (l * l) : 0, h = l ? (2 * area) / l : 0, e = edges.get(key), f = firm(B[0] - A[0], B[1] - A[1])
        if (e) { if (s.gathered) e.l = Math.min(e.l, l); else e.l = (e.l * e.c + l) / (e.c + 1); e.c++; e.k += f; e.o.push({ v: o, a, h }); e.soft = Math.max(e.soft, s.soft[t / 3]); e.hem = Math.max(e.hem, s.hem[t / 3]); e.area += area }
        else edges.set(key, { l, c: 1, k: f, o: [{ v: o, a, h }], soft: s.soft[t / 3], hem: s.hem[t / 3], area })
      }
    }
    // Gathered cloth lies in tiny folds along the seam, which the coarse mesh cannot show: there it may be pushed together.
    const seam = new Set(s.gathered ? s.pinned : []), near = new Set<number>()
    if (seam.size) for (let t = 0; t < T.length; t += 3) if ([0, 1, 2].some((k) => seam.has(T[t + k]))) for (let k = 0; k < 3; k++) near.add(T[t + k])
    for (const [key, e] of edges) {
      const i = Math.floor(key / 1048576), j = key % 1048576
      E.push({ i: at + i, j: at + j, l: e.l, k: (e.k / e.c) * 0.87 * e.soft * (e.hem ? 1.6 : 1), push: seam.has(i) && seam.has(j) ? 0 : near.has(i) && near.has(j) ? 0.05 : 1 })
      if (e.o.length !== 2 || e.o[0].v === e.o[1].v || !e.o[0].h || !e.o[1].h) continue
      // The fold angle as a fixed mix of four points; nothing on flat cloth, whichever way it lies in space.
      const [f, g] = e.o, kf = 1 / f.h, kg = 1 / g.h
      H.push({ v: [at + i, at + j, at + f.v, at + g.v], k: [-(kf * (1 - f.a) + kg * (1 - g.a)), -(kf * f.a + kg * g.a), kf, kg], a: 6e-6 * s.body * (e.hem ? 4 : 1) * ((3 * e.l * e.l) / e.area) })
    }
    // Very small meshes next to large ones would make the cloth rubbery; they borrow some weight.
    const usual = mass.slice().sort()[n >> 1] * 0.5
    for (let i = 0; i < n; i++) { this.w[at + i] = 1 / Math.max(mass[i], usual, 1e-7); this.half[at + i] = s.half?.[i] ?? 0; this.wide[at + i] = s.long ? 1 : 0; this.density[at + i] = s.weight; this.thick[at + i] = s.thick }

    // Longer threads. Without them many short ones in a row would sag like rubber under the weight of the cloth.
    if (s.long) { s.long.length.forEach((l, i) => L.push({ i: at + s.long!.pairs[i * 2], j: at + s.long!.pairs[i * 2 + 1], l, k: along * 0.02, push: 0 })); return }
    const CELL = 0.03, cells = new Map<string, number[]>()
    const spots: { v: number; x: number; y: number; r: number }[] = [], known = new Set<number>()
    for (let c = 0; c < T.length; c++) { const r = s.panel[Math.floor(c / 3)], k = T[c] * 256 + r; if (!known.has(k)) { known.add(k); spots.push({ v: T[c], x: q[c * 2], y: q[c * 2 + 1], r }) } }
    const cell = (r: number, x: number, y: number) => r + ':' + Math.floor(x / CELL) + ':' + Math.floor(y / CELL)
    spots.forEach((p, i) => { const k = cell(p.r, p.x, p.y), l = cells.get(k); if (l) l.push(i); else cells.set(k, [i]) })
    const find = (r: number, x: number, y: number) => { let b = -1, m = 0.014 ** 2; for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (const i of cells.get(cell(r, x + a * CELL, y + c * CELL)) ?? []) { const g = (spots[i].x - x) ** 2 + (spots[i].y - y) ** 2; if (g < m) { m = g; b = i } } return b }
    for (const [len, every] of [[0.06, 1], [0.2, 1], [0.5, 2]] as const) spots.forEach((p, i) => {
      if (i % every) return
      const to = find(p.r, p.x, p.y + len)
      if (to < 0 || spots[to].v === p.v) return
      // Only where the straight line stays on the cloth.
      for (let k = 1; k < len / 0.03; k++) if (find(p.r, p.x, p.y + 0.03 * k) < 0) return
      const o = spots[to]
      L.push({ i: at + p.v, j: at + o.v, l: Math.hypot(o.x - p.x, o.y - p.y), k: along * 0.02, push: 0 })
    })
  }

  // ---- Closest skin
  private cells = new Map<number, number[]>()
  private sort(b: Float32Array) {
    for (const l of this.cells.values()) l.length = 0
    for (let i = 0; i < this.d.vertices; i++) if (this.solid[i]) { const k = key(b[i * 3], b[i * 3 + 1], b[i * 3 + 2]), l = this.cells.get(k); if (l) l.push(i); else this.cells.set(k, [i]) }
  }
  private fits(i: number, b: number) { const h = this.half[i]; return !h || this.rest[b * 3] * h > -0.004 }
  private nearest(x: Float32Array, i: number, b: Float32Array): number {
    const X = x[i * 3], Y = x[i * 3 + 1], Z = x[i * 3 + 2]
    let best = -1, m = Infinity
    for (let r = 1; r <= 3 && best < 0; r++) for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) for (let e = -r; e <= r; e++) {
      const l = this.cells.get(key(X + a * CELL, Y + c * CELL, Z + e * CELL))
      if (l) for (const q of l) { const g = (b[q * 3] - X) ** 2 + (b[q * 3 + 1] - Y) ** 2 + (b[q * 3 + 2] - Z) ** 2; if (g < m && this.fits(i, q)) { m = g; best = q } }
    }
    return best
  }
  /** Follows the skin from the last closest point, then takes the exact spot on the triangles round it. */
  private touch(i: number, reach: number) {
    const x = this.x, b = this.b0, T = this.d.triangles, X = x[i * 3], Y = x[i * 3 + 1], Z = x[i * 3 + 2]
    let v = this.near[i]
    if (v < 0) { this.ct[i] = -1; return }
    let m = (b[v * 3] - X) ** 2 + (b[v * 3 + 1] - Y) ** 2 + (b[v * 3 + 2] - Z) ** 2
    for (let go = true, n = 0; go && n < 12; n++) {
      go = false
      for (let k = this.ringAt[v], e = this.ringAt[v + 1]; k < e; k++) { const q = this.ring[k], g = (b[q * 3] - X) ** 2 + (b[q * 3 + 1] - Y) ** 2 + (b[q * 3 + 2] - Z) ** 2; if (g < m && this.solid[q] && this.fits(i, q)) { m = g; v = q; go = true } }
    }
    this.near[i] = v
    if (m > reach * reach) { this.ct[i] = -1; return }
    let best = Infinity
    for (let k = this.fanAt[v], e = this.fanAt[v + 1]; k < e; k++) {
      const t = this.fan[k], g = spot(b, T[t] * 3, T[t + 1] * 3, T[t + 2] * 3, X, Y, Z)
      if (g < best) { best = g; this.ct[i] = t; this.cu[i] = U; this.cv[i] = V }
    }
  }

  // ---- Cloth on cloth
  private layer = 0.0085
  private gather(first = false) {
    const { x, n } = this, r = this.layer, reach = r * 1.7, size = 4096, head = this.head.length === size * 2 ? this.head : (this.head = new Int32Array(size * 2)), next = this.next.length === n ? this.next : (this.next = new Int32Array(n)), mask = size * 2 - 1
    head.fill(-1)
    const h = (a: number, b: number, c: number) => ((a * 73856093) ^ (b * 19349663) ^ (c * 83492791)) & mask
    if (this.pairs.length < n * 16) { this.pairs = new Int32Array(n * 16); this.pairR = new Float32Array(n * 8) }
    let m = 0
    const max = n * 8
    for (let i = 0; i < n; i++) {
      const X = x[i * 3], Y = x[i * 3 + 1], Z = x[i * 3 + 2], a = Math.floor(X / reach), b = Math.floor(Y / reach), c = Math.floor(Z / reach)
      for (let da = -1; da <= 1; da++) for (let db = -1; db <= 1; db++) for (let dc = -1; dc <= 1; dc++) for (let j = head[h(a + da, b + db, c + dc)]; j >= 0; j = next[j]) {
        const g = (x[j * 3] - X) ** 2 + (x[j * 3 + 1] - Y) ** 2 + (x[j * 3 + 2] - Z) ** 2
        if (g > reach * reach) continue
        if (first) { this.close.set(j * 1048576 + i, Math.sqrt(g)); continue }
        if (m >= max) continue
        const was = this.close.get(j * 1048576 + i)
        if (was === 0) continue
        this.pairs[m * 2] = j; this.pairs[m * 2 + 1] = i; this.pairR[m++] = was === undefined ? r : Math.min(r, was * 0.9)
      }
      const k = h(a, b, c); next[i] = head[k]; head[k] = i
    }
    this.pairN = m
  }
  private head = new Int32Array(0); private next = new Int32Array(0)

  /** Lets time pass while the skin moves to this pose. */
  step(M: Float32Array, dt: number) {
    const { rig, d, n, x, p, v, w, tuning } = this, N = d.vertices, T = d.triangles
    this.frame++
    ;[this.b0, this.b1] = [this.b1, this.b0]; [this.n0, this.n1] = [this.n1, this.n0]
    if (this.frame === 1) { this.b0.set(this.rest); this.n0.set(this.restN) }
    skin(rig, M, this.rest, N, this.b1); skin(rig, M, this.restN, N, this.n1, true)
    this.sort(this.b0)
    for (let i = 0; i < n; i++) {
      if (((i + this.frame) & 7) === 0) { const q = this.nearest(x, i, this.b0); if (q >= 0) this.near[i] = q }
      if (this.ct[i] >= 0 || ((i + this.frame) & 3) === 0) this.touch(i, 0.09)
    }
    this.gather()
    this.facing()
    const steps = Math.max(1, Math.round(dt / tuning.substeps)), h = dt / steps, h2 = h * h, keep = Math.exp(-tuning.damping * h)
    const { b0, b1, n0, n1, ct, cu, cv, normals: nn, density, thick, roof } = this
    const Q = new Float32Array(n * 9), deep = thick.slice()
    // Patch of skin for this step: where it starts, how it moves, which way it faces.
    for (let i = 0; i < n; i++) {
      const t = ct[i]
      if (t < 0) continue
      const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3, u = cu[i], q = cv[i], r = 1 - u - q, o = i * 9
      // Wide cloth is coarser than fingers, so it keeps clear of them.
      if (this.wide[i]) deep[i] += this.hand[this.near[i]] ? 0.022 : 0.003
      let l = 0
      for (let k = 0; k < 3; k++) {
        const s = b0[a + k] * r + b0[b + k] * u + b0[c + k] * q
        Q[o + k] = s; Q[o + 3 + k] = b1[a + k] * r + b1[b + k] * u + b1[c + k] * q - s
        Q[o + 6 + k] = (n0[a + k] + n1[a + k]) * r + (n0[b + k] + n1[b + k]) * u + (n0[c + k] + n1[c + k]) * q; l += Q[o + 6 + k] ** 2
      }
      l = 1 / (Math.sqrt(l) || 1)
      for (let k = 6; k < 9; k++) Q[o + k] *= l
    }
    for (let s = 0; s < steps; s++) {
      for (let i = 0, j = 0; i < n; i++, j += 3) {
        let a = v[j], b = v[j + 1] - 9.81 * h, c = v[j + 2]
        // Air resists the broad side of the cloth: light fabric floats, heavy fabric falls.
        const out = a * nn[j] + b * nn[j + 1] + c * nn[j + 2], drag = (tuning.air * (0.25 + Math.abs(out)) * h) / density[i], less = (out * drag) / (1 + drag)
        a = (a - nn[j] * less) * keep; b = (b - nn[j + 1] * less) * keep; c = (c - nn[j + 2] * less) * keep
        p[j] = x[j] + a * h; p[j + 1] = x[j + 1] + b * h; p[j + 2] = x[j + 2] + c * h
      }
      this.threads(h2)
      this.folds(h2)
      const { ja, jb, jw } = this
      // All the weight of a skirt goes through one row of stitches, so they are tightened several times.
      if (ja.length) for (let again = 0; again < 4; again++) { if (again) this.long(h2, this.seamAt); for (let k = 0; k < ja.length; k++) {
        const i = ja[k], a = jb[k * 2], b = jb[k * 2 + 1], f = jw[k], e = 1 - f, W = w[i] + e * e * w[a] + f * f * w[b]
        for (let c = 0; c < 3; c++) { const g = (e * p[a * 3 + c] + f * p[b * 3 + c] - p[i * 3 + c]) / W; p[i * 3 + c] += g * w[i]; p[a * 3 + c] -= g * e * w[a]; p[b * 3 + c] -= g * f * w[b] }
      } }
      const { pairs, pairR } = this
      for (let k = 0; k < this.pairN; k++) {
        const i = pairs[k * 2] * 3, j = pairs[k * 2 + 1] * 3, dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2], g = dx * dx + dy * dy + dz * dz, r = pairR[k]
        if (g >= r * r || g < 1e-12) continue
        const l = Math.sqrt(g), c = ((r - l) / l) * 0.4
        p[i] -= dx * c; p[i + 1] -= dy * c; p[i + 2] -= dz * c; p[j] += dx * c; p[j + 1] += dy * c; p[j + 2] += dz * c
      }
      const at = (s + 1) / steps, by = 1 / steps
      for (const q of this.hold) {
        const t = q.t, a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3, r = 1 - q.u - q.w, j = q.v * 3
        for (let k = 0; k < 3; k++) {
          const s0 = b0[a + k] * r + b0[b + k] * q.u + b0[c + k] * q.w, s1 = b1[a + k] * r + b1[b + k] * q.u + b1[c + k] * q.w, m = n0[a + k] * r + n0[b + k] * q.u + n0[c + k] * q.w
          p[j + k] += (s0 + (s1 - s0) * at + m * q.off - p[j + k]) * 0.35
        }
      }
      for (let i = 0, j = 0, o = 0; i < n; i++, j += 3, o += 9) {
        if (ct[i] < 0) continue
        const nx = Q[o + 6], ny = Q[o + 7], nz = Q[o + 8]
        const g = (p[j] - Q[o] - Q[o + 3] * at) * nx + (p[j + 1] - Q[o + 1] - Q[o + 4] * at) * ny + (p[j + 2] - Q[o + 2] - Q[o + 5] * at) * nz
        if (g >= deep[i]) {
          if (g > roof[i]) { const pull = Math.min(g - roof[i], 0.004); p[j] -= nx * pull; p[j + 1] -= ny * pull; p[j + 2] -= nz * pull }
          continue
        }
        const push = Math.min(deep[i] - g, 0.02)
        p[j] += nx * push; p[j + 1] += ny * push; p[j + 2] += nz * push
        // Movement against the skin, which moves itself. What rests on the shoulders is pressed on by everything that hangs from it.
        const mx = p[j] - x[j] - Q[o + 3] * by, my = p[j + 1] - x[j + 1] - Q[o + 4] * by, mz = p[j + 2] - x[j + 2] - Q[o + 5] * by, mn = mx * nx + my * ny + mz * nz
        const tx = mx - mn * nx, ty = my - mn * ny, tz = mz - mn * nz, tl = Math.sqrt(tx * tx + ty * ty + tz * tz)
        const grip = tl > 1e-9 ? Math.min(1, (tuning.friction * (1 + 2.5 * Math.max(0, ny) ** 2) * push + 1.2e-6) / tl) : 0
        p[j] -= tx * grip; p[j + 1] -= ty * grip; p[j + 2] -= tz * grip
        // Cloth lands on skin without bouncing off.
        x[j] += mn * nx; x[j + 1] += mn * ny; x[j + 2] += mn * nz
      }
      if (s % 3 === 2) this.inner(1 - Math.exp(-tuning.inner * 3 * h))
      const inv = 1 / h
      for (let j = 0; j < n * 3; j++) { const q = (p[j] - x[j]) * inv; v[j] = q > 9 ? 9 : q < -9 ? -9 : q; x[j] = p[j] }
    }
  }

  /** Threads rub against each other: stretching back and forth dies out at once, swinging as a whole does not. */
  private inner(k: number) {
    const { p, x, w, ea, eb } = this
    for (let e = 0; e < ea.length; e++) {
      const a = ea[e], b = eb[e], i = a * 3, j = b * 3, dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2], g = dx * dx + dy * dy + dz * dz
      if (g < 1e-12) continue
      const c = (k * ((p[j] - x[j] - p[i] + x[i]) * dx + (p[j + 1] - x[j + 1] - p[i + 1] + x[i + 1]) * dy + (p[j + 2] - x[j + 2] - p[i + 2] + x[i + 2]) * dz)) / g / (w[a] + w[b]), ca = c * w[a], cb = c * w[b]
      p[i] += dx * ca; p[i + 1] += dy * ca; p[i + 2] += dz * ca; p[j] -= dx * cb; p[j + 1] -= dy * cb; p[j + 2] -= dz * cb
    }
  }

  /** Lets the cloth of the resting drape get used to its new, truer weight and firmness before anything moves. */
  settle(M: Float32Array, frames = 20) {
    const was = { ...this.tuning }
    this.tuning.damping = 120
    for (let i = 0; i < frames; i++) { this.step(M, 1 / 60); this.tuning.damping *= 0.8 }
    Object.assign(this.tuning, was); this.v.fill(0)
  }

  private threads(h2: number) {
    const { p, w, ea, eb, el, ek, ep } = this, inv = 1 / h2
    for (let e = 0; e < ea.length; e++) {
      const a = ea[e], b = eb[e], i = a * 3, j = b * 3, dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz), g = d - el[e]
      if (d < 1e-9) continue
      const k = g < 0 ? ek[e] * ep[e] : ek[e], c = g / d / (w[a] + w[b] + inv / k), ca = c * w[a], cb = c * w[b]
      p[i] += dx * ca; p[i + 1] += dy * ca; p[i + 2] += dz * ca; p[j] -= dx * cb; p[j + 1] -= dy * cb; p[j + 2] -= dz * cb
    }
    this.long(h2, 0)
  }

  private long(h2: number, from: number) {
    const { p, w, la, lb, ll, lk } = this, inv = 1 / h2
    for (let e = from; e < la.length; e++) {
      const a = la[e], b = lb[e], i = a * 3, j = b * 3, dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2], g = dx * dx + dy * dy + dz * dz, l = ll[e]
      if (g <= l * l) continue
      const d = Math.sqrt(g), c = (d - l) / d / (w[a] + w[b] + (inv * l) / lk[e]), ca = c * w[a], cb = c * w[b]
      p[i] += dx * ca; p[i + 1] += dy * ca; p[i + 2] += dz * ca; p[j] -= dx * cb; p[j + 1] -= dy * cb; p[j + 2] -= dz * cb
    }
  }

  private folds(h2: number) {
    const { p, w, hi, hk, ha } = this, inv = 1 / h2
    for (let e = 0, q = 0; e < ha.length; e++, q += 4) {
      const a = hi[q], b = hi[q + 1], c = hi[q + 2], d = hi[q + 3], ka = hk[q], kb = hk[q + 1], kc = hk[q + 2], kd = hk[q + 3], i = a * 3, j = b * 3, k = c * 3, l = d * 3
      const s = -1 / (ka * ka * w[a] + kb * kb * w[b] + kc * kc * w[c] + kd * kd * w[d] + inv / ha[e]), A = ka * w[a] * s, B = kb * w[b] * s, C = kc * w[c] * s, D = kd * w[d] * s
      for (let m = 0; m < 3; m++) { const g = ka * p[i + m] + kb * p[j + m] + kc * p[k + m] + kd * p[l + m]; p[i + m] += g * A; p[j + m] += g * B; p[k + m] += g * C; p[l + m] += g * D }
    }
  }

  /** Direction each point faces, for air and light. Panels are wound alike, outwards. */
  private facing() {
    const { x, tris, normals: N } = this
    N.fill(0)
    for (let t = 0; t < tris.length; t += 3) {
      const a = tris[t] * 3, b = tris[t + 1] * 3, c = tris[t + 2] * 3, ux = x[b] - x[a], uy = x[b + 1] - x[a + 1], uz = x[b + 2] - x[a + 2], vx = x[c] - x[a], vy = x[c + 1] - x[a + 1], vz = x[c + 2] - x[a + 2], f = this.sign ? this.sign[t / 3] : 1
      const nx = (uy * vz - uz * vy) * f, ny = (uz * vx - ux * vz) * f, nz = (ux * vy - uy * vx) * f
      N[a] += nx; N[a + 1] += ny; N[a + 2] += nz; N[b] += nx; N[b + 1] += ny; N[b + 2] += nz; N[c] += nx; N[c + 1] += ny; N[c + 2] += nz
    }
    for (let i = 0; i < N.length; i += 3) { const l = Math.sqrt(N[i] * N[i] + N[i + 1] * N[i + 1] + N[i + 2] * N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l }
  }
  sign: Int8Array | null = null
  /** Tells panels drawn from their wrong side, so that all normals point outwards. */
  orient() {
    const { tris, x } = this, sign = new Int8Array(tris.length / 3)
    // Judged by the normals of the finished drawing, which are already right.
    const want = new Float32Array(this.n * 3)
    for (const { s, at } of this.sheets) for (let i = 0; i < s.tri.length; i++) for (let k = 0; k < 3; k++) want[(at + s.tri[i]) * 3 + k] += s.bary[i] * this.garment.normals[(s.start + Math.floor(i / 3)) * 3 + k]
    for (let t = 0; t < tris.length; t += 3) {
      const [a, b, c] = [tris[t] * 3, tris[t + 1] * 3, tris[t + 2] * 3], u = [0, 1, 2].map((k) => x[b + k] - x[a + k]), v = [0, 1, 2].map((k) => x[c + k] - x[a + k])
      const m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
      sign[t / 3] = m.reduce((s, q, k) => s + q * (want[a + k] + want[b + k] + want[c + k]), 0) < 0 ? -1 : 1
    }
    this.sign = sign
  }
  refresh() { this.facing(); return this.normals }

  /** Crosswise stretch per point, 0.05 = 5 % longer than on the pattern. */
  strain(out = new Float32Array(this.n)) {
    const { tris, flat: r, x } = this, area = new Float32Array(this.n)
    out.fill(0)
    for (let t = 0; t < tris.length; t += 3) {
      const o = t * 2, uy = r[o + 3] - r[o + 1], vy = r[o + 5] - r[o + 1], det = (r[o + 2] - r[o]) * vy - uy * (r[o + 4] - r[o])
      if (Math.abs(det) < 1e-12) continue
      const a = tris[t] * 3, b = tris[t + 1] * 3, c = tris[t + 2] * 3
      let g = 0
      for (let k = 0; k < 3; k++) g += (((x[b + k] - x[a + k]) * vy - (x[c + k] - x[a + k]) * uy) / det) ** 2
      const s = Math.sqrt(g) - 1, A = Math.abs(det)
      for (let k = 0; k < 3; k++) { out[tris[t + k]] += s * A; area[tris[t + k]] += A }
    }
    for (let i = 0; i < out.length; i++) if (area[i]) out[i] /= area[i]
    return out
  }
  /** Distance from the skin per point, in metres; large where nothing is near. */
  gap(i: number) { if (this.ct[i] < 0) return 0.1; const s = this.b0; this.b0 = this.b1; const g = this.offset(i); this.b0 = s; return g }
  speed() { let s = 0; for (const q of this.v) s += q * q; return Math.sqrt(s / this.n) }
}

/** Points on open edges. */
function rim(s: SimCloth): Set<number> {
  const n = new Map<number, number>()
  for (let t = 0; t < s.tris.length; t++) { const a = s.tris[t], b = s.tris[t - (t % 3) + ((t + 1) % 3)], k = Math.min(a, b) * 1048576 + Math.max(a, b); n.set(k, (n.get(k) ?? 0) + 1) }
  return new Set([...n].flatMap(([k, c]) => (c === 1 ? [Math.floor(k / 1048576), k % 1048576] : [])))
}

/** From a point on the edge straight into the cloth: the point about that far away, and its distance on the pattern. */
function inward(s: SimCloth, v: number, far: number): [number, number] | null {
  const T = s.tris, q = s.rest
  let c = -1, x = 0, y = 0
  for (let i = 0; i < T.length; i++) if (T[i] === v) {
    if (c < 0) c = i
    if (s.panel[Math.floor(i / 3)] !== s.panel[Math.floor(c / 3)]) continue
    const t = i - (i % 3); for (let k = 0; k < 3; k++) { x += q[(t + k) * 2] - q[i * 2]; y += q[(t + k) * 2 + 1] - q[i * 2 + 1] }
  }
  const l = Math.hypot(x, y)
  if (c < 0 || !l) return null
  const X = q[c * 2] + (x / l) * far, Y = q[c * 2 + 1] + (y / l) * far, r = s.panel[Math.floor(c / 3)]
  let best = 0.02 ** 2, at = -1
  for (let i = 0; i < T.length; i++) if (s.panel[Math.floor(i / 3)] === r) { const g = (q[i * 2] - X) ** 2 + (q[i * 2 + 1] - Y) ** 2; if (g < best) { best = g; at = i } }
  return at < 0 ? null : [T[at], Math.hypot(q[at * 2] - q[c * 2], q[at * 2 + 1] - q[c * 2 + 1])]
}

const CELL = 0.045
const key = (x: number, y: number, z: number) => (Math.floor(x / CELL) + 64) * 65536 + (Math.floor(y / CELL) + 64) * 256 + Math.floor(z / CELL) + 64
