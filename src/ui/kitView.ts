import { Surface } from '../drape/near'
import * as THREE from 'three'
import type { Draped, SimCloth } from '../drape/drape'
import type { Extra, Hull, KitDraft, Skin, Tint } from '../garments/kit/build'
import { CLOTHS, has } from '../garments/kit/options'
import { bounds, inside, pt, type Pt } from '../pattern/geom'
import { hull, slice } from '../body/tape'
import { polar, type BodyShape, type V3 } from './bodyShape'
import { buildForm } from './forms'
import { Sheets } from './sheets'

export interface Point { p: THREE.Vector3; n: THREE.Vector3 }
export interface KitTools {
  cloth: THREE.Material
  metal: THREE.Material
  tint: (t: Tint) => THREE.Color
  surface: (name: string) => (x: number, y: number, lift: number) => Point
  buttons: (list: { at: (x: number, y: number, lift: number) => Point; x: number; y: number; across: boolean }[], size: number, slot: number, lift: number) => void
}
const clamp01 = (t: number) => Math.min(1, Math.max(0, t)), mix = (a: number, b: number, t: number) => a + (b - a) * t, ease = (t: number) => { const c = clamp01(t); return c * c * (3 - 2 * c) }
const mm = (v: THREE.Vector3): V3 => [v.x * 1000, v.y * 1000, v.z * 1000], arr = (v: THREE.Vector3): V3 => [v.x, v.y, v.z]

/** Everything of a kit garment that is not draped cloth: tight layers, wrapped cloths, pockets, belts, buttons. */
export function dressKit(group: THREE.Group, t: KitTools, d: Draped, draft: KitDraft, b: BodyShape): Hung[] {
  const S = new Sheets(t.tint), scene = draft.scene, w = draft.wearer, panels = new Set(d.panels.map((p) => p.name))
  const hung: Hung[] = []
  S.kind = 'body'
  for (const s of scene.skins) skin(S, b, s, w.waistH + w.backLength + 22)
  for (const h of scene.hulls) {
    const H = hangs(h) ? new Sheets(t.tint) : S, sim = hullSheet(H, S, b, h, draft), m = sim && H !== S ? H.mesh(t.cloth) : null
    if (m && sim) { group.add(m); hung.push({ mesh: m, sim }) }
  }
  if (scene.form) buildForm(S, b, w, scene.form.name, scene.form.v, draft.flat)
  S.mark()
  for (const e of scene.extras) {
    if ('panel' in e && e.panel !== 'hull' && !panels.has(e.panel)) continue
    S.kind = e.k === 'hood' || e.k === 'belt' ? 'body' : 'cloth'
    extra(S, t, d, draft, b, e)
    S.mark()
  }
  const m = S.mesh(t.cloth)
  if (m) group.add(m)
  return hung
}
/** A cloth that hangs freely without having been draped: its drawing, and the same as cloth that can move. */
export interface Hung { mesh: THREE.Mesh; sim: SimCloth }

/** The body's own surface, lifted a little and cut along the edges of the garment. */
function skin(S: Sheets, b: BodyShape, s: Skin, neckTop: number) {
  const n = b.d.vertices, p = b.p, T = b.d.triangles, edge = new Float32Array(n), k = b.k, sh = b.shoulder, neckY = b.nape + 20 * k, drop = (v: number) => neckY - v
  const armW = sh[0] + 16 * k, long = b.armLength()
  let hip = 0
  const hipAt = s.low.kind === 'brief' ? s.low.side : 0
  for (let i = 0; i < n; i++) if (Math.abs(p[i * 3 + 1] - hipAt) < 12 * k && Math.abs(p[i * 3]) < b.top * 0.2) hip = Math.max(hip, Math.abs(p[i * 3]))
  const foot = s.limb?.part === 'leg' && s.limb.from <= 0
  /** How far a point of the body lies inside the garment's edges. */
  const edgeAt = (X: number, y: number, z: number): number => {
    const x = Math.abs(X), fr = ease((z - b.axis(Math.min(y, b.nape)) + 25 * k) / (50 * k))
    if (s.limb) {
      if (s.limb.part === 'arm') { const a = b.arm(X, y, z), at = long - a.s; return x < armW || a.off > 125 * k ? -99 : Math.min(at - s.limb.from, s.limb.to - at, 99) }
      return x > b.top * 0.2 ? -99 : Math.min(s.limb.to - y, foot ? y - 56 * k : y - s.limb.from, 99)
    }
    const v = neckY - y, o = s.top
    // ---- Upper edge and the sides of the trunk
    let top = 99, side = armW + Math.max(0, v - 140 * k) * 0.45 - x
    if (o.kind === 'floor') top = mix(o.back, o.front, fr) - y
    else if (o.kind === 'level') { const flank = ease((x / (sh[0] * 0.8)) ** 2), mid = Math.exp(-((x / (26 * k)) ** 2)); top = v - (mix(o.back, o.front, fr) + (o.side ?? 0) * flank + (o.dip ?? 0) * mid * fr) }
    else {
      const dp = Math.max(18, mix(o.dropBack, o.drop, fr)), q = Math.hypot(x / o.wide, Math.max(0, v) / dp), g = Math.hypot(x / o.wide ** 2, Math.max(0, v) / dp ** 2) / Math.max(0.001, q)
      top = v < -60 * k ? -50 : v < 0 ? x - o.wide : (q - 1) / Math.max(1e-4, g)
      if (s.sleeve === undefined) {
        const u = clamp01(v / o.armhole), bar = o.wide + o.strap, hole = mix(bar, armW, o.halter ? u ** 1.6 : u ** 3)
        side = Math.min(side, v < o.armhole ? (hole - x) * 0.9 : 99)
        if (o.halter) side = Math.min(side, mix(v - o.dropBack + 20 * k, 99, ease(fr * 1.6)))
      }
    }
    if (s.sleeve !== undefined) { const a = b.arm(X, y, z); side = x > armW - 40 * k && a.off < 90 * k ? Math.max(side, s.sleeve - a.s) : side }
    // ---- Lower edge
    let low: number
    if (s.low.kind === 'level') low = y - (s.low.from === 'neck' ? drop(s.low.at) : s.low.at)
    else {
      const c = b.crotch, up = clamp01((y - c) / Math.max(1, s.low.side - c)), pow = mix(s.low.back, s.low.front, fr), xb = y > s.low.side ? 999 : s.low.gusset + (hip - s.low.gusset) * up ** pow
      low = Math.min(y - (c - 9 * k), (xb - x) * 0.75)
    }
    return Math.min(top, side, low, 99)
  }
  for (let i = 0; i < n; i++) edge[i] = edgeAt(p[i * 3], p[i * 3 + 1], p[i * 3 + 2])
  void neckTop
  if (foot) footForm(S, b, s)
  // Cloth bridges fine detail a little.
  let q = p
  if (!s.limb) {
    const ring = near(T, n), area: number[] = []; q = Float32Array.from(p.subarray(0, n * 3))
    for (let i = 0; i < n; i++) if (edge[i] > -25) area.push(i)
    for (let it = 0; it < 3; it++) { const o = new Float32Array(area.length * 3); area.forEach((v, j) => { const l = ring[v]; for (let c = 0; c < 3; c++) { let m = 0; for (const a of l) m += q[a * 3 + c]; o[j * 3 + c] = m / l.length } }); area.forEach((v, j) => { for (let c = 0; c < 3; c++) q[v * 3 + c] = mix(q[v * 3 + c], o[j * 3 + c], 0.6) }) }
    // Only outwards, so that edges stay level and nothing sinks into the body.
    for (const v of area) { let d = 0; for (let c = 0; c < 3; c++) d += (q[v * 3 + c] - p[v * 3 + c]) * b.normals[v * 3 + c]; for (let c = 0; c < 3; c++) q[v * 3 + c] = p[v * 3 + c] + Math.max(0, d) * b.normals[v * 3 + c] }
  }
  const c = S.tint(s.tint ?? 'main'), N = b.normals
  /** A corner: place on the body, place of the cloth, direction outwards, distance to the edge, number in the mesh. */
  interface Corner { p: V3; q: V3; n: V3; e: number; id: number }
  const mids = new Map<string, Corner>(), own = new Map<number, Corner>()
  let count = 0
  const three = (a: ArrayLike<number>, i: number): V3 => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]]
  const corner = (i: number) => { let v = own.get(i); if (!v) own.set(i, (v = { p: three(p, i), q: three(q, i), n: three(N, i), e: edge[i], id: count++ })); return v }
  const middle = (a: Corner, d: Corner) => {
    const key = a.id < d.id ? a.id + '_' + d.id : d.id + '_' + a.id
    let v = mids.get(key)
    if (!v) { const h = (x: V3, y: V3) => x.map((t, i) => (t + y[i]) / 2) as V3, at = h(a.p, d.p); mids.set(key, (v = { p: at, q: h(a.q, d.q), n: h(a.n, d.n), e: edgeAt(...at), id: count++ })) }
    return v
  }
  const put = new Map<number, number>()
  const emit = (v: Corner) => {
    let id = put.get(v.id)
    if (id === undefined) {
      id = S.pos.length / 3; put.set(v.id, id)
      const [nx, ny, nz] = v.n, [x, y, z] = v.q
      S.pos.push((x + nx * s.lift) / 1000, Math.max(1, y + ny * s.lift) / 1000, (z + nz * s.lift) / 1000); S.nor.push(nx, ny, nz)
      // Seams down the sides of the trunk, where front and back meet.
      const flank = Math.abs(z - b.axis(Math.min(y, b.nape)) + 5), seam = !s.limb && Math.abs(nx) > 0.75 && Math.abs(x) < armW ? flank : 99
      S.uv.push(x + z * Math.sign(x || 1) * 0.6, -y); S.line.push(99, v.e, 99, Math.min(99, seam)); S.cut.push(v.e); S.rib.push(0); S.col.push(c.r, c.g, c.b)
    }
    S.idx.push(id)
  }
  // Triangles on the edge are divided, so that it runs in a clean line.
  const face = (A: Corner, B: Corner, C: Corner, deep: number) => {
    const lo = Math.min(A.e, B.e, C.e), hi = Math.max(A.e, B.e, C.e)
    if (hi < (deep ? -14 : 0)) return
    if (deep && lo < 14) { const ab = middle(A, B), bc = middle(B, C), ca = middle(C, A); face(A, ab, ca, deep - 1); face(ab, B, bc, deep - 1); face(ca, bc, C, deep - 1); face(ab, bc, ca, deep - 1); return }
    emit(A); emit(B); emit(C)
  }
  for (let t = 0; t < T.length; t += 3) if (Math.max(edge[T[t]], edge[T[t + 1]], edge[T[t + 2]]) > -30) face(corner(T[t]), corner(T[t + 1]), corner(T[t + 2]), 2)
}

/** Shoes and the feet of socks: one smooth skin round all toes, cut out for the instep. */
function footForm(S: Sheets, b: BodyShape, s: Skin) {
  const k = b.k, limb = s.limb!, high = Math.min(86 * k, limb.to + 20 * k), TURN = 40, NZ = 44
  for (const side of [1, -1]) {
    let z0 = 1e9, z1 = -1e9
    for (let i = 0; i < b.d.vertices; i++) if (b.p[i * 3] * side > 0 && b.p[i * 3 + 1] < 70 * k) { z0 = Math.min(z0, b.p[i * 3 + 2]); z1 = Math.max(z1, b.p[i * 3 + 2]) }
    const rows: { c: [number, number]; r: Float32Array }[] = []
    for (let j = 1; j < NZ; j++) {
      const z = mix(z0, z1, j / NZ), pts = slice(b.p, b.d.triangles, [0, 0, z], [1, 0, 0], [0, 1, 0]).flat().filter((q) => q[0] * side > 0 && q[1] < high + 30 * k).map((q) => [q[0], Math.min(q[1], high)] as [number, number])
      if (pts.length < 4) { if (rows.length) rows.push(rows[rows.length - 1]); continue }
      const h = hull(pts), xs = h.map((q) => q[0]), ys = h.map((q) => q[1]), c: [number, number] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2], r = new Float32Array(TURN)
      polar(h.map((q) => [q[0] - c[0], q[1] - c[1]]), 0, r); rows.push({ c, r })
    }
    const M = rows.length - 1, row = (j: number) => rows[Math.max(0, Math.min(M, j))], zOpen = limb.open === undefined ? -1e9 : mix(z1, z0, limb.open), g = s.lift + 2
    S.sheet(TURN, M + 4, (u, v) => {
      const j = Math.round(v * (M + 4)) - 2, i = Math.round(u * TURN) % TURN, th = (i / TURN) * 2 * Math.PI
      let r = 0, cx = 0, cy = 0; for (const d of [-2, -1, 0, 1, 2]) { const a = row(j + d); r += a.r[i] / 5; cx += a.c[0] / 5; cy += a.c[1] / 5 }
      const end = j < 0 ? (j + 2) / 2 : j > M ? (M + 2 - j) / 2 : 1, R = (r + g) * Math.sin((Math.max(0, end) * Math.PI) / 2), z = mix(z0, z1, (Math.max(0, Math.min(M, j)) + 1) / NZ) + (j < 0 ? -g * (1 - end) * 1.6 : j > M ? g * (1 - end) * 1.6 : 0)
      return [cx + Math.sin(th) * R, Math.max(1, cy + Math.cos(th) * R), z]
    }, { ring: true, tint: s.tint, hems: limb.open === undefined ? [] : [0], cut: limb.open === undefined ? undefined : (_u, _v, q) => Math.max(limb.to - q[1], q[2] - zOpen) })
  }
}
let rings: number[][] | null = null
const near = (T: ArrayLike<number>, n: number) => { if (rings) return rings; const s = Array.from({ length: n }, () => new Set<number>()); for (let i = 0; i < T.length; i += 3) for (let k = 0; k < 3; k++) { s[T[i + k]].add(T[i + ((k + 1) % 3)]); s[T[i + ((k + 1) % 3)]].add(T[i + k]) } return (rings = s.map((x) => [...x])) }

const skins = new WeakMap<BodyShape, Surface>()
const skinOf = (b: BodyShape) => { let s = skins.get(b); if (!s) skins.set(b, (s = new Surface(b.p.subarray(0, b.d.vertices * 3), b.d.triangles, 40))); return s }
const hangs = (h: Hull) => !!(h.flare && h.flare > 0) || !!h.folds
/** How far a wrapped cloth lies from the axis at a height and angle. */
function hullR(b: BodyShape, h: Hull, y: number, th: number, v: number, u: number) {
  const base = hangs(h) ? b.hang(h.to, y, th, h.arms ? 'all' : 'body') : b.radius(y, th)
  const fold = h.folds ? Math.sin(u * h.span * h.folds * 2 * Math.PI) * Math.min(26, 2 + (Math.abs(h.flare ?? 0) * 0.28 + 9) * v) : 0
  return base + h.gap + (h.flare ?? 0) * v + fold * (h.flare && h.flare > 200 ? 1.6 : 1)
}
function hullSheet(main: Sheets, S: Sheets, b: BodyShape, h: Hull, draft: KitDraft): SimCloth | null {
  const mid = (h.at ?? 0) * 2 * Math.PI, full = h.span > 0.995, nu = Math.round(Math.max(24, h.span * (h.folds ? Math.max(96, h.folds * 12) : 96))), nv = Math.max(4, Math.min(48, Math.round((h.to - h.from) / 14)))
  // Shoulders stick out between the heights that are measured, so a hanging cloth is lifted off them point by point.
  const clear = (q: V3): V3 => {
    if (!hangs(h)) return q
    const f = skinOf(b).find(q[0], q[1], q[2], 45)
    if (!f) return q
    const T = b.d.triangles, n = [0, 1, 2].map((k) => b.normals[T[f.t] * 3 + k] * (1 - f.u - f.v) + b.normals[T[f.t + 1] * 3 + k] * f.u + b.normals[T[f.t + 2] * 3 + k] * f.v), at = [0, 1, 2].map((k) => b.p[T[f.t] * 3 + k] * (1 - f.u - f.v) + b.p[T[f.t + 1] * 3 + k] * f.u + b.p[T[f.t + 2] * 3 + k] * f.v)
    const g = n.reduce((s, c, k) => s + c * (q[k] - at[k]), 0), need = Math.max(0, 9 - g)
    return q.map((c, k) => c + n[k] * need) as V3
  }
  const point = (u: number, v: number): V3 => {
    const wide = h.span * mix(1, h.taper ?? 1, ease(v)), a = (u - 0.5) * wide * 2 * Math.PI, th = mid + a, f = Math.max(0, 1 - Math.abs(a) / 1.1)
    const hi = h.to - (h.dip ?? 0) * (1 - Math.cos(Math.min(Math.PI, Math.abs(a) * 3))) * 0.5 * (Math.cos(a) > 0 ? 1 : 0), lo = h.from - (h.point ?? 0) * f ** 1.5 + (h.slant ? h.slant * (u - 0.5) : 0), y = mix(hi, lo, v)
    return clear(b.at(y, th, hullR(b, h, y, th, v, u) + (h.lift ?? 0)))
  }
  const seams = typeof h.lines === 'number' && h.lines ? Array.from({ length: h.lines }, (_, i) => (i + (h.lace ? 0 : 0.5)) / (h.lines as number)) : undefined
  // Over the shoulders a cloth runs almost level, so rows are spread by the way along the cloth, not by height.
  const way = [0]
  if (h.arms) for (let j = 1; j <= 96; j++) way.push(way[j - 1] + Math.max(...[0, 0.13, 0.25, 0.38, 0.5, 0.75].map((u) => { const p = point(u, (j - 1) / 96), q = point(u, j / 96); return Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) })))
  const spread = (u: number, v: number): V3 => { if (!h.arms) return point(u, v); const l = v * way[96], k = Math.max(1, way.findIndex((w) => w >= l - 1e-6)); return point(u, (k - 1 + (l - way[k - 1]) / Math.max(1e-6, way[k] - way[k - 1])) / 96) }
  main.sheet(nu, nv, spread, { ring: full, tint: h.tint, hems: [0, 1], seams })
  S.kind = main === S ? 'body' : 'cloth'
  const sim = main === S ? null : hangCloth(spread, nu, nv, full, h, draft)
  if (h.band && !(h.lines === 0)) for (const v0 of [0, 1]) S.sheet(nu, 1, (u, v) => { const q = clamp01(v0 ? 1 - ((1 - v) * h.band!) / (h.to - h.from) : (v * h.band!) / (h.to - h.from)), p = point(u, q), th = mid + (u - 0.5) * h.span * 2 * Math.PI; return [p[0] + Math.sin(th) * 1.6, p[1], p[2] + Math.cos(th) * 1.6] }, { ring: full, tint: 'trim' })
  if (h.lace) {
    const at = h.lace === 'front' ? 0 : Math.PI, n = Math.max(3, Math.round((h.to - h.from) / 30)), off = 0.11, P = (i: number, s: number): V3 => { const y = mix(h.to - 14, h.from + 12, i / n); return b.at(y, at + s * off, hullR(b, h, y, at + s * off, 0.5, 0.5) + 4) }
    S.sheet(4, 20, (u, v) => { const y = mix(h.to - 4, h.from + 4, v), th = at + (u - 0.5) * 2 * off * 0.8; return b.at(y, th, hullR(b, h, y, th, 0.5, 0.5) + 1.2) }, { tint: 'dark' })
    for (let i = 0; i < n; i++) for (const s of [1, -1]) S.tube([P(i, s), b.at(mix(P(i, s)[1], P(i + 1, -s)[1], 0.5), at, hullR(b, h, P(i, s)[1] - 12, at, 0.5, 0.5) + 6), P(i + 1, -s)], 1.7, { tint: 'trim' }, 6)
    for (let i = 0; i <= n; i++) for (const s of [1, -1]) S.ball(P(i, s * 1.06), 3, { tint: 'trim' }, 8)
    S.bow([P(n, 0)[0], P(n, 0)[1], P(n, 0)[2]], [0, 0, h.lace === 'front' ? 1 : -1], 70, 26, 'trim', 90)
  }
  S.mark(); S.kind = 'body'
  return sim
}

/** The same sheet as light cloth: about 2 cm between threads, held along its upper edge. */
function hangCloth(point: (u: number, v: number) => V3, nu: number, nv: number, ring: boolean, h: Hull, draft: KitDraft): SimCloth {
  const len = (f: (t: number) => V3, n: number) => { let l = 0, p = f(0); for (let i = 1; i <= n; i++) { const q = f(i / n); l += Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); p = q } return l }
  // Rows are spread by the longest way down, so that they stay close together where the cloth bends over the shoulders.
  const way = [0], far = (v0: number, v1: number) => Math.max(...[0, 0.13, 0.25, 0.38, 0.5, 0.75].map((u) => { const p = point(u, v0), q = point(u, v1); return Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) }))
  for (let j = 1; j <= nv * 2; j++) way.push(way[j - 1] + far((j - 1) / nv / 2, j / nv / 2))
  const H = way[nv * 2], down = (t: number) => { const k = Math.max(1, way.findIndex((l) => l >= t * H - 1e-6)); return (k - 1 + (t * H - way[k - 1]) / Math.max(1e-6, way[k] - way[k - 1])) / nv / 2 }
  const W = Math.max(len((u) => point(u, 0), nu), len((u) => point(u, 1), nu)), cell = Math.max(18, Math.sqrt((W * H) / 3200)), a = Math.max(8, Math.round(W / cell)), b = Math.max(3, Math.round(H / cell)), w = ring ? a : a + 1
  const P: V3[] = [], tris: number[] = [], rest: number[] = [], pairs: number[] = [], length: number[] = [], id = (i: number, j: number) => j * w + (ring ? i % a : i), gap = (x: V3, y: V3) => Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2])
  for (let j = 0; j <= b; j++) for (let i = 0; i < w; i++) P.push(point(i / a, down(j / b)).map((c) => c / 1000) as V3)
  // Every triangle lies flat with its upright side along the grain.
  const lay = (A: number, B: number, C: number, up: [number, number]) => {
    const o = P[up[0]], l = gap(o, P[up[1]]) || 1e-6, y = [0, 1, 2].map((k) => (P[up[1]][k] - o[k]) / l)
    const flat = (q: number, s: number) => { const r = [0, 1, 2].map((k) => P[q][k] - o[k]), t = r[0] * y[0] + r[1] * y[1] + r[2] * y[2]; return [s * Math.sqrt(Math.max(0, r[0] ** 2 + r[1] ** 2 + r[2] ** 2 - t * t)), t] }
    const side = up[0] === A ? 1 : -1
    tris.push(A, B, C); rest.push(...flat(A, side), ...flat(B, side), ...flat(C, side))
  }
  for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) { const k = id(i, j), r = id(i + 1, j), d = id(i, j + 1), e = id(i + 1, j + 1); lay(k, d, r, [k, d]); lay(r, d, e, [r, e]) }
  for (const m of [3, 9]) for (let i = 0; i < w; i++) for (let j = 0; j + m <= b; j++) { let l = 0; for (let q = 0; q < m; q++) l += gap(P[id(i, j + q)], P[id(i, j + q + 1)]); pairs.push(id(i, j), id(i, j + m)); length.push(l) }
  const n = (nu + 1) * (nv + 1), tri = new Uint32Array(n * 3), bary = new Float32Array(n * 3)
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const x = (i / nu) * a, y = (way[j * 2] / H) * b, X = Math.min(a - 1, Math.floor(x)), Y = Math.min(b - 1, Math.floor(y)), f = x - X, g = y - Y, o = (j * (nu + 1) + i) * 3
    const [t, q] = f + g <= 1 ? [[id(X, Y), id(X, Y + 1), id(X + 1, Y)], [1 - f - g, g, f]] : [[id(X + 1, Y), id(X, Y + 1), id(X + 1, Y + 1)], [1 - g, 1 - f, f + g - 1]]
    for (let k = 0; k < 3; k++) { tri[o + k] = t[k]; bary[o + k] = q[k] }
  }
  // What lies on the shoulders stays there; an edge round waist or chest is tied or sewn.
  let rows = h.band ? 2 : 1
  if (h.arms) for (let l = 0; rows < b && l < 150; rows++) l += gap(P[id(Math.round(a / 4), rows)], P[id(Math.round(a / 4), rows + 1)]) * 1000
  const c = CLOTHS[draft.options.cloth], count = tris.length / 3
  return {
    positions: Float32Array.from(P.flat()), tris: Uint32Array.from(tris), rest: Float32Array.from(rest), panel: new Uint8Array(count), soft: new Float32Array(count).fill(1), hem: Uint8Array.from({ length: count }, (_, t) => (Math.floor(t / 2 / a) === b - 1 ? 1 : 0)),
    weight: c.weight, stretch: draft.options.stretch, body: c.body, gathered: false, thick: 0.004, held: Uint32Array.from({ length: w * rows }, (_, i) => i), pinned: new Uint32Array(0), half: null, long: { pairs: Uint32Array.from(pairs), length: Float32Array.from(length) }, start: 0, tri, bary,
  }
}

/** Points of the wrapped cloths: x runs round the figure from the middle of the front, or of the back for negative heights. */
function onHull(b: BodyShape, draft: KitDraft, x: number, y: number): { p: V3; n: V3 } {
  const Y = Math.abs(y), back = y < 0, hs = draft.scene.hulls.filter((h) => Y <= h.to + 30 && Y >= h.from - 30), base = Math.max(1, b.radius(Y, back ? Math.PI : 0))
  let R = b.radius(Y, back ? Math.PI : 0) + 6, th = 0
  for (let i = 0; i < 2; i++) { th = (back ? Math.PI : 0) + (back ? -1 : 1) * (x / Math.max(base, R * 0.9)); R = Math.max(b.radius(Y, th) + 6, ...hs.map((h) => hullR(b, h, Y, th, clamp01((h.to - Y) / (h.to - h.from)), 0.5))) }
  return { p: b.at(Y, th, R), n: [Math.sin(th), 0, Math.cos(th)] }
}

/** Ring round body and draped cloth at a height: smallest tape round both. */
function waistRing(b: BodyShape, d: Draped, y: number, h: number, hulls: Hull[] = []) {
  const N = 96, r = new Float32Array(N), cz = b.axis(y)
  for (const p of d.panels) if (!/^(sleeve|cuff[RL]?$|slit|collar|hood)/.test(p.name)) for (let i = p.start; i < p.start + p.count; i++) {
    if (Math.abs(d.positions[i * 3 + 1] * 1000 - y) > h * 0.6 + 12) continue
    const x = d.positions[i * 3] * 1000, z = d.positions[i * 3 + 2] * 1000 - cz, a = ((Math.atan2(x, z) / (2 * Math.PI)) * N + N) % N, l = Math.hypot(x, z)
    for (const q of [Math.floor(a), Math.ceil(a) % N]) r[q] = Math.max(r[q], l)
  }
  // Wrapped cloths lie under a belt as well.
  for (const q of hulls) if (y <= q.to + h && y >= q.from) for (let i = 0; i < N; i++) {
    const th = (i / N) * 2 * Math.PI, a = Math.atan2(Math.sin(th - (q.at ?? 0) * 2 * Math.PI), Math.cos(th - (q.at ?? 0) * 2 * Math.PI))
    if (Math.abs(a) <= q.span * Math.PI) r[i] = Math.max(r[i], ...[-0.5, 0, 0.5].map((f) => { const Y = Math.min(q.to, y + f * h); return hullR(b, q, Y, th, clamp01((q.to - Y) / (q.to - q.from)), a / (2 * Math.PI * q.span) + 0.5) }))
  }
  // Support lines of all directions give the taut tape.
  const P = Array.from({ length: N }, (_, i) => { const th = (i / N) * 2 * Math.PI, R = Math.max(r[i], b.radius(y, th) + 2); return [Math.sin(th) * R, Math.cos(th) * R] })
  return (th: number) => { let lo = 1e9; for (let i = -14; i <= 14; i++) { const a = th + i * 0.06, s = Math.max(...P.map((q) => q[0] * Math.sin(a) + q[1] * Math.cos(a))); lo = Math.min(lo, s / Math.cos(a - th)) } return lo }
}

/** The sewn neckline as a line round the neck: point by angle, 0 in front. */
function neckRing(b: BodyShape, d: Draped): ((th: number) => V3) | undefined {
  const ids = (k: string) => d.edges[k] ?? [], rim = ['back.necklineR', 'back.necklineL', 'front.necklineR', 'front.necklineL', 'frontR.necklineR', 'frontL.necklineL'].flatMap(ids).map((i) => [d.positions[i * 3] * 1000, d.positions[i * 3 + 1] * 1000, d.positions[i * 3 + 2] * 1000] as V3).filter((p) => p[1] > b.nape - 260 * b.k)
  if (rim.length < 6) return undefined
  const cz = b.axis(b.nape), ring = rim.map((p) => ({ p, a: Math.atan2(p[0], p[2] - cz) })).sort((x, y) => x.a - y.a)
  return (th) => {
    const A = Math.atan2(Math.sin(th), Math.cos(th)), k = ring.findIndex((q) => q.a >= A), i = k < 0 ? 0 : k, q = ring[i], o = ring[(i + ring.length - 1) % ring.length]
    const turn = i ? 0 : 2 * Math.PI, f = clamp01(((k < 0 ? A - turn : A) - (o.a - turn)) / Math.max(1e-4, q.a - (o.a - turn)))
    return o.p.map((c, j) => mix(c, q.p[j], f)) as V3
  }
}

function extra(S: Sheets, t: KitTools, d: Draped, draft: KitDraft, b: BodyShape, e: Extra) {
  const at = 'panel' in e && e.panel !== 'hull' ? t.surface(e.panel) : null
  const on = (p: Pt, lift: number): { p: V3; n: V3 } => { if (at) { const q = at(p.x, p.y, lift / 1000); return { p: mm(q.p), n: arr(q.n) } } const q = onHull(b, draft, p.x, p.y); return { p: [q.p[0] + q.n[0] * lift, q.p[1], q.p[2] + q.n[2] * lift], n: q.n } }
  const along = (pts: Pt[], lift: number, every = 8) => { const P: V3[] = [], N: V3[] = []; pts.forEach((q, i) => { const a = pts[Math.max(0, i - 1)], n = i ? Math.max(1, Math.ceil(Math.hypot(q.x - a.x, q.y - a.y) / every)) : 1; for (let j = i ? 1 : 1; j <= n; j++) { const c = i ? pt(mix(a.x, q.x, j / n), mix(a.y, q.y, j / n)) : q, r = on(c, lift); P.push(r.p); N.push(r.n) } }); return [P, N] as const }
  switch (e.k) {
    case 'patch': {
      const poly = e.poly, lift = e.lift ?? 2.5, B = bounds(poly), W = B.x1 - B.x0, H = B.y1 - B.y0, cell = Math.max(5, Math.sqrt((W * H) / 1600)), nu = Math.max(4, Math.min(64, Math.ceil(W / cell))), nv = Math.max(4, Math.min(96, Math.ceil(H / cell)))
      const dist = (x: number, y: number) => { let m = 1e9; poly.forEach((a, j) => { const z = poly[(j + 1) % poly.length], l = (z.x - a.x) ** 2 + (z.y - a.y) ** 2, q = l ? clamp01(((x - a.x) * (z.x - a.x) + (y - a.y) * (z.y - a.y)) / l) : 0; m = Math.min(m, Math.hypot(x - a.x - q * (z.x - a.x), y - a.y - q * (z.y - a.y))) }); return inside(pt(x, y), poly) ? m : -m }
      const X = (u: number) => B.x0 - 1 + u * (W + 2), Y = (v: number) => B.y0 - 1 + v * (H + 2), keep = Array.from({ length: nv + 1 }, (_, j) => Array.from({ length: nu + 1 }, (_, i) => dist(X(i / nu), Y(j / nv))))
      // The rim dips to the cloth, so that no light shows beneath it.
      S.sheet(nu, nv, (u, v) => { const k = keep[Math.round(v * nv)][Math.round(u * nu)]; return on(pt(X(u), Y(v)), lift * clamp01(0.35 + k / 6) + 0.5).p }, { tint: e.tint ?? 'main', hems: [0, 1], cut: (u, v) => keep[Math.round(v * nv)][Math.round(u * nu)] })
      break
    }
    case 'line': { const [P, N] = along(e.pts, 0.9); S.band(P, N, 1.9, { tint: 'dark' }); break }
    case 'buttons': {
      if (!at) break
      if (e.toggle) for (const q of e.at) { const { p, n } = on(q, 5), N = new THREE.Vector3(...n), X = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), N).normalize(), q2 = (x: number, y = 0, z = 0): V3 => [p[0] + X.x * x + N.x * z, p[1] + y + N.y * z, p[2] + X.z * x + N.z * z]; S.tube([q2(-26), q2(-10, 1, 3), q2(12, 1, 3), q2(40)], 2, { tint: 'trim' }, 7); S.ball(q2(0, 0, 5), [e.size * 0.9, e.size * 0.3, e.size * 0.3], { tint: 'dark' }, 14) }
      else t.buttons(e.at.map((q) => ({ at, x: q.x, y: q.y, across: !!e.across })), e.size, e.slot, 2.4)
      break
    }
    case 'zip': {
      const [P, N] = along(e.pts, 1.4)
      S.band(P, N, 11, { tint: 'dark' }); const [Q, M] = along(e.pts, 2.2, 5); S.band(Q, M, 4.4, { tint: 'trim' })
      const pull = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.02, 0.0025), t.metal); pull.position.set(...P[Math.min(2, P.length - 1)].map((v, i) => (v + N[0][i] * 2.5) / 1000) as V3); pull.castShadow = true
      S.ball([P[0][0] + N[0][0] * 2, P[0][1], P[0][2] + N[0][2] * 2], [4.5, 7, 3], { tint: 'dark' }, 10)
      break
    }
    case 'belt': {
      let y = draft.wearer.waistH - e.y - e.h / 2
      if (e.from === 'neck') { const f = d.panels.find((p) => /^front/.test(p.name)); y = f ? mm(t.surface(f.name)(f.name === 'front' ? 0 : f.name.endsWith('R') ? 8 : -8, e.y + e.h / 2, 0).p)[1] : b.nape + 22 - e.y - e.h / 2 }
      const r = waistRing(b, d, y, e.h, draft.scene.hulls), R = (th: number) => r(th) + 5
      S.sheet(96, 4, (u, v) => { const th = (u - 0.5) * 2 * Math.PI; return b.at(y + (0.5 - v) * e.h, th, R(th) + (v > 0.2 && v < 0.8 ? 1.2 : 0)) }, { ring: true, tint: e.tint, hems: e.h > 30 ? [0, 1] : [] })
      if (e.buckle) { const p = b.at(y, 0, R(0) + 4), m = (x: number, yy: number, w: number, h: number) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w / 1000, h / 1000, 0.004), t.metal); q.position.set((p[0] + x) / 1000, (p[1] + yy) / 1000, p[2] / 1000); return q }, H = e.h * 1.35, W = H * 1.05; GROUP?.add(m(0, H / 2, W, 5), m(0, -H / 2, W, 5), m(W / 2, 0, 5, H), m(-W / 2, 0, 5, H), m(W * 0.1, 0, W * 0.9, 3)) }
      if (e.knot === 'front') S.bow(b.at(y, 0.12, R(0.12) + 3), [0.12, 0, 1], Math.min(170, 90 + e.h), Math.max(34, e.h * 0.7), e.tint ?? 'main', 260)
      if (e.knot === 'back') { const p = b.at(y + e.h * 0.15, Math.PI, R(Math.PI) + 6); for (const q of [0, 1]) S.sheet(20, 16, (u, v) => { const a = v * 2 * Math.PI; return [p[0] + (u - 0.5) * 210, p[1] + Math.cos(a) * e.h * (0.62 - q * 0.14) - q * 20, p[2] - 26 - Math.sin(a) * 26 * (1 + 0.15 * Math.sin(u * Math.PI))] }, { tint: e.tint }) }
      break
    }
    case 'hood': {
      buildForm(S, b, draft.wearer, 'hood', [0, 0], [], neckRing(b, d)); break
    }
    case 'ruff': {
      const ring = neckRing(b, d), cz = b.axis(b.nape), open = panelsOpen(d) ? 0.1 : 0
      if (!ring) break
      S.sheet(300, 5, (u, v) => { const a = (u - 0.5) * 2 * (Math.PI - 0.001) * 1, th = open ? Math.PI + a * (1 - open) : a, p = ring(th), l = Math.hypot(p[0], p[2] - cz) || 1, n = [p[0] / l, (p[2] - cz) / l], wave = Math.sin(u * 2 * Math.PI * 26) * (2 + 9 * v); return [p[0] + n[0] * e.h * v * 0.72, p[1] + 4 + e.h * 0.45 * v - e.h * 0.35 * v * v + wave, p[2] + n[1] * e.h * v * 0.72] }, { ring: !open, tint: e.tint ?? 'trim', hems: [1] })
      break
    }
    case 'bow': { const q = on(e.at, 4); S.bow(q.p, q.n, e.w, e.w * 0.42, e.tint); break }
    case 'strap': {
      const sides = e.back === -1 ? [1] : [1, -1]
      // On a stretch garment the strap ends just below the upper edge, which is measured from the neck.
      const L = e.level, edge = (v: number) => b.nape + 20 * b.k - v - (L?.side ?? 0) * ease((e.x / (b.shoulder[0] * 0.8)) ** 2) - 9, from = L ? edge(L.front) : e.from, to = L ? edge(L.back) : e.to
      for (const s of sides) {
        let path = b.over(e.x * s, from, to)
        if (e.neck) {
          // Up the chest to the side of the neck, then round its back.
          const f = path[0], top = b.nape + 30 * b.k, arc = Array.from({ length: 14 }, (_, i) => b.on(top, s * mix(1.15, Math.PI, i / 13), 3)), A = arc[0]
          const way: V3[] = f ? Array.from({ length: 16 }, (_, i) => {
            const q = i / 16, x = mix(e.x * s, A[0], q), y = mix(e.from, A[1], q), line = b.over(x, e.from, e.from).filter((l) => l[2] > b.axis(e.from) - 20)
            let z = mix(f[2], A[2], q)
            for (let j = 1; j < line.length; j++) { const [, y0, z0] = line[j - 1], [, y1, z1] = line[j]; if ((y0 - y) * (y1 - y) <= 0 && y0 !== y1) z = Math.max(z, mix(z0, z1, (y - y0) / (y1 - y0)) + 3) }
            return [x, y, z]
          }) : []
          path = f ? [...way, ...arc] : []
          for (let n = 0; n < 6; n++) path = path.map((p, i) => (i && i < path.length - 1 ? p.map((v, c) => v / 2 + (path[i - 1][c] + path[i + 1][c]) / 4) as V3 : p))
        }
        if (path.length < 2) continue
        const P: V3[] = [], N: V3[] = []
        path.forEach((p, i) => { const a = path[Math.max(0, i - 1)], n = i ? Math.max(1, Math.ceil(Math.hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]) / 14)) : 1; for (let j = 1; j <= n; j++) P.push(i ? [mix(a[0], p[0], j / n), mix(a[1], p[1], j / n), mix(a[2], p[2], j / n)] : p) })
        for (let i = 0; i < P.length; i++) { const a = P[Math.max(0, i - 1)], c = P[Math.min(P.length - 1, i + 1)], dy = c[1] - a[1], dz = c[2] - a[2], l = Math.hypot(dy, dz) || 1; N.push(e.neck ? [P[i][0] / 60, 0.25, (P[i][2] - b.axis(P[i][1])) / 60] : [0, -dz / l, dy / l]) }
        // Cloth under the strap pushes it out.
        const over = d.panels.length ? 8 : 0, Q = P.map((p, i) => p.map((v, j) => v + N[i][j] / Math.hypot(...N[i]) * (e.lift + over)) as V3)
        S.band(Q, N, e.w, { tint: e.tint, hems: e.w > 15 ? [0, 1] : [] })
        if (e.buckle) for (const [p, n] of [[Q[0], N[0]], ...(draft.options.item ? [[Q[Q.length - 1], N[N.length - 1]] as const] : [])] as const) { const m = new THREE.Mesh(new THREE.BoxGeometry((e.w + 8) / 1000, 0.02, 0.003), t.metal); m.position.set((p[0] + n[0] * 3) / 1000, (p[1] + 8) / 1000, (p[2] + n[2] * 3) / 1000); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...n).normalize()); GROUP?.add(m) }
      }
      break
    }
    case 'lacing': {
      const n = Math.max(2, Math.round((e.y1 - e.y0) / e.gap)), y = (i: number) => mix(e.y0, e.y1, i / n)
      const [P, N] = along([pt(0, e.y0 - 8), pt(0, e.y1 + 4)], 0.8); S.band(P, N, e.x * 1.5, { tint: 'dark' })
      for (let i = 0; i < n; i++) for (const s of [1, -1]) S.tube([on(pt(-e.x * s, y(i)), 2.4).p, on(pt(0, (y(i) + y(i + 1)) / 2), 4).p, on(pt(e.x * s, y(i + 1)), 2.4).p], 1.5, { tint: 'trim' }, 6)
      for (let i = 0; i <= n; i++) for (const s of [1, -1]) S.ball(on(pt(e.x * s, y(i)), 2).p, 2.6, { tint: 'trim' }, 8)
      const q = on(pt(0, e.y0), 4); S.bow(q.p, q.n, 64, 24, 'trim', 70)
    }
  }
}
const panelsOpen = (d: Draped) => d.panels.some((p) => p.name === 'frontR')
/** Where metal parts go while one garment is being dressed. */
let GROUP: THREE.Group | null = null
export function dress(group: THREE.Group, ...rest: [KitTools, Draped, KitDraft, BodyShape]) { GROUP = group; try { return dressKit(group, ...rest) } finally { GROUP = null } }

/** Heights (m) between which a belt holds the cloth. */
export const beltsOf = (draft: KitDraft): [number, number][] => draft.scene.extras.flatMap((e): [number, number][] => {
  if (e.k !== 'belt') return []
  const w = draft.wearer, y = (e.from === 'neck' ? w.waistH + w.backLength + 22 : w.waistH) - e.y - e.h / 2
  return [[(y - e.h / 2 - 6) / 1000, (y + e.h / 2 + 6) / 1000]]
})

/** Which draped panels are ribbing, and how the cloth looks. */
export const isRib = (draft: KitDraft, panel: string) => { const o = draft.options, knit = CLOTHS[o.cloth].knit; return (panel === 'neckband' && o.collar === 'band' && knit) || (/^cuff[RL]$/.test(panel) && o.cuff === 'rib') || (panel === 'waistband' && o.hem === 'rib') || (/^cuffLeg/.test(panel) && o.legEnd === 'rib') }
export const trimmed = (draft: KitDraft, panel: string) => isRib(draft, panel) || panel === 'collar' || (/^(neckband|cuff[RL]|band)$/.test(panel) && has(draft.options.trim, 'contrast'))
