import type { BodyData } from '../body/mesh'
import { landmark } from '../body/mesh'
import type { Body } from '../body/solve'
import type { Wrap } from '../garments/skirt/draft'
import { lerp, type Pt } from '../pattern/geom'
import type { PanelMesh } from './mesh'
import { BodyField } from './sdf'

/** What the fitting needs to know about a garment that hangs from the waist. */
export interface SkirtPlace { wrap: Record<string, Wrap>; /** Number of folds to start with, per metre of surplus width. */ folds: number; /** Wide enough to hang in folds: nothing pulls on the cloth but its own weight, and a softer cloth settles into them calmly. */ loose: boolean }

/** The body without its arms, from the ankles to a little above the waist: all that a skirt can touch. */
export function lowerBody(d: BodyData, body: Body, floor: number, reach = body.levels.waist / 1000 + 0.14): BodyField {
  const p = Float32Array.from(body.positions, (v) => v / 1000), top = reach
  const E = landmark(d, p, 'l-elbow'), W = landmark(d, p, 'l-hand'), leg = landmark(d, p, 'l-upper-leg')
  const tip = W.map((v, k) => v + (v - E[k]) * 0.9), arm = (x: number, y: number, z: number) => {
    const q = [Math.abs(x), y, z], dir = tip.map((v, k) => v - E[k]), l = dir.reduce((s, v) => s + v * v, 0)
    const t = Math.max(-0.5, Math.min(1, q.reduce((s, v, k) => s + (v - E[k]) * dir[k], 0) / l))
    return Math.hypot(...q.map((v, k) => v - E[k] - dir[k] * t)) < Math.abs(q[0] - leg[0])
  }
  const drop = new Uint8Array(d.vertices), tris: number[] = []
  for (let i = 0; i < d.vertices; i++) drop[i] = arm(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]) ? 1 : 0
  for (let t = 0; t < d.triangles.length; t += 3) if (!drop[d.triangles[t]] && !drop[d.triangles[t + 1]] && !drop[d.triangles[t + 2]]) tris.push(d.triangles[t], d.triangles[t + 1], d.triangles[t + 2])
  return BodyField.build(p, Uint16Array.from(tris), d.vertices, floor, undefined, top, drop)
}

/** Width and depth of the body (both legs together) at a height, read from the distance field. */
function sections(field: BodyField, from: number, to: number) {
  const rows: { y: number; a: number; z: number; b: number }[] = []
  for (let y = from; y > to; y -= 0.02) {
    let a = 0, z0 = Infinity, z1 = -Infinity
    for (let i = 0; i < field.nx; i++) for (let k = 0; k < field.nz; k++) {
      const x = field.min[0] + i * field.cell, z = field.min[2] + k * field.cell
      if (field.sample(x, y, z) < 0) { a = Math.max(a, Math.abs(x)); z0 = Math.min(z0, z); z1 = Math.max(z1, z) }
    }
    const last = rows[rows.length - 1]
    rows.push(a ? { y, a, z: (z0 + z1) / 2, b: (z1 - z0) / 2 } : last ? { ...last, y } : { y, a: 0.15, z: 0, b: 0.1 })
  }
  return (y: number) => rows[Math.min(rows.length - 1, Math.max(0, Math.round((from - y) / 0.02)))]
}

/** Half width of a panel at pattern height y, from everything that bounds it at the side. */
function halfAt(p: PanelMesh) {
  const pts: Pt[] = ['sideR', 'slitR', 'sideL', 'slitL'].flatMap((n) => p.edges[n] ?? []).map((i) => p.points[i]).map((q) => ({ x: Math.abs(q.x), y: q.y })).filter((q) => q.x > 1).sort((a, b) => a.y - b.y)
  return (y: number) => {
    if (y <= pts[0].y) return pts[0].x
    for (let i = 1; i < pts.length; i++) if (y <= pts[i].y) return lerp(pts[i - 1], pts[i], (y - pts[i - 1].y) / (pts[i].y - pts[i - 1].y || 1)).x
    return pts[pts.length - 1].x
  }
}

const TURN = 720
/** One turn round the body at one height: an oval, laid in folds when the cloth is longer than the oval. Returns points at equal shares of its length. */
function ring(oval: { a: number; z: number; b: number }, girth: number, give: number, folds: number): Float32Array {
  const round = (e: number) => Math.PI * (3 * (oval.a + oval.b + 2 * e) - Math.sqrt((3 * (oval.a + e) + oval.b + e) * (oval.a + e + 3 * (oval.b + e))))
  // First the oval grows with the cloth, then the rest of the width goes into folds.
  const want = Math.min(girth, Math.max(round(0.006), give))
  let lo = 0.006, hi = 1.5
  for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (round(m) < want) lo = m; else hi = m }
  const e = lo, n = Math.max(3, Math.round(folds))
  const curve = (A: number) => {
    const c = new Float32Array((TURN + 1) * 2)
    for (let i = 0; i <= TURN; i++) {
      // Slightly uneven spacing, the same left and right, looks like cloth and not like a cake tin.
      const t = (i / TURN) * 2 * Math.PI, u = n * t + 0.5 * Math.sin(2 * t) + 0.35 * Math.sin(3 * t), w = A * (1 + Math.cos(u))
      c[i * 2] = Math.sin(t) * (oval.a + e + w); c[i * 2 + 1] = oval.z + Math.cos(t) * (oval.b + e + w)
    }
    return c
  }
  const run = (c: Float32Array) => { const s = new Float32Array(TURN + 1); for (let i = 1; i <= TURN; i++) s[i] = s[i - 1] + Math.hypot(c[i * 2] - c[i * 2 - 2], c[i * 2 + 1] - c[i * 2 - 1]); return s }
  let A = 0
  if (girth > want * 1.01) {
    let a = 0, b = 0.4
    for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (run(curve(m))[TURN] < girth) a = m; else b = m }
    A = a
  }
  const c = curve(A), s = run(c), out = new Float32Array((TURN + 1) * 2)
  // Front, sides and back stay above one another at every height, otherwise the folds would twist round the body.
  const Q = TURN / 4
  let k = 1
  for (let i = 0; i <= TURN; i++) {
    const q = Math.min(3, Math.floor(i / Q)), at = s[q * Q] + ((s[(q + 1) * Q] - s[q * Q]) * (i - q * Q)) / Q
    while (k < TURN && s[k] < at) k++
    const t = (at - s[k - 1]) / (s[k] - s[k - 1] || 1)
    for (const q of [0, 1]) out[i * 2 + q] = c[(k - 1) * 2 + q] + (c[k * 2 + q] - c[(k - 1) * 2 + q]) * t
  }
  return out
}

/** Puts skirt panels round waist and legs, already hanging in folds, so that only little has to move while sewing. */
export function placeSkirt(panels: PanelMesh[], s: SkirtPlace, body: Body, field: BodyField, waist = body.levels.waist / 1000): Float32Array {
  const total = panels.reduce((n, p) => n + p.points.length, 0), pos = new Float32Array(total * 3)
  const oval = sections(field, waist + 0.1, field.min[1] + 0.02), rings = new Map<string, Float32Array>()
  const hips = (() => { let w = 0; for (let y = waist; y > waist - 0.35; y -= 0.02) { const r = oval(y); w = Math.max(w, 2 * Math.PI * Math.sqrt((r.a * r.a + r.b * r.b) / 2)) } return w })()
  let widest = 0
  for (const p of panels) {
    const w = s.wrap[p.name]
    if (w) for (const q of p.points) widest = Math.max(widest, w.kind === 'round' ? 4 * w.angle * Math.hypot(q.x, q.y) : 0)
    if (w?.kind === 'panel') widest = Math.max(widest, 4 * halfAt(p)(1e9))
  }
  const folds = s.folds * Math.max(0, widest / 1000 - hips)
  let o = 0
  for (const p of panels) {
    const w = s.wrap[p.name], half = w?.kind === 'panel' ? halfAt(p) : null
    for (const q of p.points) {
      let down: number, share: number, girth: number
      if (!w) { const len = Math.max(...p.points.map((v) => v.x)); down = q.y; share = q.x / len; girth = 2 * len }
      else if (w.kind === 'round') { const r = Math.hypot(q.x, q.y); down = r - w.r; share = Math.atan2(q.x, q.y) / w.angle; girth = 4 * w.angle * r }
      else { const h = half!(q.y); down = w.from + q.y; share = q.x / h; girth = 4 * h }
      // The band goes once round and starts at centre front. Front and back each cover half a turn.
      const turn = !w ? share / 2 : /back/i.test(p.name) ? 0.5 - share / 4 : share / 4
      const y = waist - down / 1000, step = Math.round(down / 10), key = step + '|' + Math.round(girth / 10)
      let r = rings.get(key)
      if (!r) rings.set(key, (r = ring(oval(y), girth / 1000, hips * 1.06 + Math.max(0, down / 1000 - 0.1) * 0.55, folds)))
      const f = (((turn % 1) + 1) % 1) * TURN, i = Math.min(TURN - 1, Math.floor(f)), t = f - i
      pos[o * 3] = r[i * 2] + (r[i * 2 + 2] - r[i * 2]) * t
      pos[o * 3 + 1] = y
      pos[o * 3 + 2] = r[i * 2 + 1] + (r[i * 2 + 3] - r[i * 2 + 1]) * t
      o++
    }
  }
  return pos
}
