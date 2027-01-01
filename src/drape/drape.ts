import type { Edge } from '../pattern/piece'
import { dist, lerp, type Pt } from '../pattern/geom'
import type { Seam } from '../garments/types'
import { landmark, type BodyData } from '../body/mesh'
import type { Body } from '../body/solve'
import { perimeter, trunkLoop } from '../body/tape'
import { Cloth, type Fabric } from './cloth'
import { withCollar } from './collar'
import { standUp, withRoll } from './roll'
import { legHalf, placeLegs } from './legs'
import { lowerBody, placeSkirt, type SkirtPlace } from './skirt'
import { locate, meshPanels, type PanelMesh } from './mesh'
import { BodyField, vertexNormals } from './sdf'

export interface DrapeInput {
  shell: Record<string, Edge[]>
  seams: Seam[]
  /** Pattern y of the body's nape: the neck point of the shoulder is this far above it. */
  nape: number
  armholeDepth: number
  hemDepth: number
  /** Crosswise fabric stretch in percent. */
  stretch: number
  bandSoft: number
  /** kg per square metre, and how much stiffer than jersey the fabric bends. */
  weight: number
  body: number
  /** Height of a collar that is folded down over the neckband. */
  roll: number
  /** The neckband stands up round the neck: firm enough not to collapse. */
  stand: boolean
  collar: { edges: Edge[]; height: number } | null
  /** Hangs from the waist instead of the shoulders. */
  skirt?: SkirtPlace
  /** Two trouser legs; from is how far their upper edge (without the band) lies below the waist. */
  legs?: { from: number }
  /** How far below the waist the waistband sits. */
  lowered?: number
  /** Upper edges that are sewn to a garment draped before: line from the middle to the side, in metres. */
  pins?: Record<string, number[][]>
  /** Some edges are gathered onto shorter ones. */
  gathered?: boolean
  /** How far the sleeve seam hangs over the shoulder point. */
  sleeveDrop?: number
  /** Distance kept from the skin, for clothes worn over others. */
  thick?: number
  /** Largest number of vertices: big garments get a slightly coarser mesh. */
  most?: number
  /** Points of the lighter mesh for moving cloth. */
  live?: number
}

/** A draped garment ready to draw. One vertex per panel vertex, so each panel keeps its own pattern coordinates. */
export interface Draped {
  panels: { name: string; start: number; count: number; triStart: number; triCount: number }[]
  /** metres */
  positions: Float32Array
  normals: Float32Array
  /** pattern millimetres */
  uv: Float32Array
  triangles: Uint32Array
  /** Stretch of the cloth, 0.05 = 5 % longer than on the pattern. */
  strain: Float32Array
  /** Distance from the skin in metres. */
  gap: Float32Array
  edges: Record<string, number[]>
  stats: { vertices: number; steps: number; speed: number }
  /** Index of the sewn vertex behind each panel vertex: equal numbers are stitched together. */
  sewn: Uint32Array
  /** The unseen form (mm) that a child's garment was fitted on. */
  form?: Float32Array
  /** What is needed to go on calculating the cloth while the body moves. */
  sim?: SimCloth[]
}

/** One garment as a lighter mesh for moving cloth, sewn together, at rest on the body. */
export interface SimCloth {
  positions: Float32Array
  tris: Uint32Array
  /** Flat place of every triangle corner, in metres. */
  rest: Float32Array
  /** Which pattern piece every triangle belongs to. */
  panel: Uint8Array
  soft: Float32Array
  hem: Uint8Array
  weight: number
  stretch: number
  body: number
  gathered: boolean
  thick: number
  /** Points of a waistband, which keep their place on the body. */
  held: Uint32Array
  /** Points sewn to a garment draped before. */
  pinned: Uint32Array
  half: Int8Array | null
  /** Lengths along the cloth that are known beforehand, as pairs of points; otherwise they are found on the pattern. */
  long?: { pairs: Uint32Array; length: Float32Array }
  /** For the panel points of the drawing: from which one on, and the three points and weights each one follows. */
  start: number
  tri: Uint32Array
  bary: Float32Array
}

interface Welded { map: Uint32Array; count: number; tris: Uint32Array; rest: Float32Array; soft: Float32Array; hem: Uint8Array }

const isBand = (name: string) => /^(neckband|waistband|cuff|armband)/.test(name)
const offsets = (m: PanelMesh[]) => { let o = 0; return m.map((p) => { const s = o; o += p.points.length; return s }) }

function seamPairs(panels: PanelMesh[], seams: Seam[]) {
  const off = offsets(panels), at = new Map(panels.map((p, i) => [p.name, i]))
  const pairs: { a: number; b: number }[] = []
  for (const s of seams) {
    const i = at.get(s.a.panel)!, j = at.get(s.b.panel)!
    const A = panels[i].edges[s.a.edge], B0 = panels[j].edges[s.b.edge]
    if (!A || !B0) throw new Error(`Seam ${s.a.panel}.${s.a.edge} / ${s.b.panel}.${s.b.edge} has no edge`)
    // Left halves are mirrored, so both of their edges run the other way and still match each other.
    const B = s.b.reverse ? [...B0].reverse() : B0
    A.forEach((v, k) => pairs.push({ a: off[i] + v, b: off[j] + B[k] }))
  }
  return pairs
}

function weld(panels: PanelMesh[], pairs: { a: number; b: number }[], { bandSoft, hemDepth, stand, skirt }: DrapeInput): Welded {
  const off = offsets(panels), total = panels.reduce((s, p) => s + p.points.length, 0)
  const parent = Uint32Array.from({ length: total }, (_, i) => i)
  const find = (i: number) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i }
  for (const { a, b } of pairs) { const x = find(a), y = find(b); if (x !== y) parent[Math.max(x, y)] = Math.min(x, y) }
  const map = new Uint32Array(total), ids = new Map<number, number>()
  for (let i = 0; i < total; i++) { const r = find(i); if (!ids.has(r)) ids.set(r, ids.size); map[i] = ids.get(r)! }
  const tris: number[] = [], rest: number[] = [], soft: number[] = [], hem: number[] = []
  panels.forEach((p, i) => {
    // The turned-up hem is two layers: heavier, and it resists curling.
    const h = Object.entries(p.edges).filter(([k]) => k.startsWith('hem')).flatMap(([, v]) => v.map((q) => p.points[q].y))
    const from = h.length ? Math.min(...h) - hemDepth : Infinity
    // On a skirt the hem is often curved, so there its distance counts instead of its height.
    const rim = skirt ? Object.entries(p.edges).filter(([k]) => k.startsWith('hem')).flatMap(([, v]) => v.map((q) => p.points[q])) : []
    const near = (q: Pt) => rim.some((v) => Math.abs(v.x - q.x) < hemDepth && dist(v, q) < hemDepth)
    p.tris.forEach((t) => {
    hem.push(skirt ? +t.every((v) => near(p.points[v])) : stand && p.name === 'neckband' ? 1 : (p.points[t[0]].y + p.points[t[1]].y + p.points[t[2]].y) / 3 > from ? 1 : 0)
    tris.push(...t.map((v) => map[off[i] + v]))
    for (const v of t) rest.push(p.points[v].x / 1000, p.points[v].y / 1000)
    soft.push(stand && p.name === 'neckband' ? 1 : isBand(p.name) || p.name === 'band' ? bandSoft : 1)
    })
  })
  return { map, count: ids.size, tris: Uint32Array.from(tris), rest: Float32Array.from(rest), soft: Float32Array.from(soft), hem: Uint8Array.from(hem) }
}

/** Puts the flat panels around the body before sewing: front and back as a tube, sleeves round the arms, band at the neck. */
function place(panels: PanelMesh[], pairs: { a: number; b: number }[], input: DrapeInput, d: BodyData, body: Body, field: BodyField): Float32Array {
  const off = offsets(panels), total = panels.reduce((s, p) => s + p.points.length, 0), pos = new Float32Array(total * 3)
  const hps = (body.levels.nape + input.nape) / 1000
  const mm = (n: string) => landmark(d, body.positions, n).map((v) => v / 1000) as [number, number, number]
  const S = mm('l-shoulder'), E = mm('l-elbow'), W = mm('l-hand')
  const depth = input.armholeDepth / 1000

  // Clearance tube from the body's own cross-sections.
  const rows: { y: number; a: number; z: number; b: number }[] = []
  let widest = 0
  for (let y = hps - depth - 0.01; y > hps - 1.5 && y > 0.08; y -= 0.03) {
    const l = trunkLoop(body.positions, d.triangles, y * 1000)
    if (!l.length) break
    // Below the crotch the loop is a single leg; the shirt must still be placed round both.
    const size = perimeter(l)
    if (size < widest * 0.72) break
    widest = Math.max(widest, size)
    const xs = l.map((q) => Math.abs(q[0])), zs = l.map((q) => q[1])
    const z0 = Math.min(...zs) / 1000, z1 = Math.max(...zs) / 1000
    rows.push({ y, a: Math.max(...xs) / 1000, z: (z0 + z1) / 2, b: (z1 - z0) / 2 })
  }
  const tube = (y: number) => rows[Math.min(rows.length - 1, Math.max(0, Math.round((rows[0].y - y) / 0.03)))]
  const set = (i: number, x: number, y: number, z: number) => { pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z }

  panels.forEach((p, pi) => {
    const o = off[pi]
    if (/^(front|back)[RL]?$/.test(p.name)) {
      const s = p.name.startsWith('front') ? 1 : -1, K = p.name.endsWith('L') ? 'L' : 'R'
      const sideAt = halfWidth(p, 'side' + K)
      const seam = p.edges['shoulder' + K].map((v) => ({ x: Math.abs(p.points[v].x), y: p.points[v].y })).sort((a, b) => a.x - b.x), sh = seam[seam.length - 1], np = seam[0]
      const slope = (sh.y - np.y) / (sh.x - np.x)
      p.points.forEach((q, i) => {
        const x = q.x / 1000, y = hps - q.y / 1000, r = tube(y)
        const phi = Math.max(-1, Math.min(1, q.x / sideAt(q.y))) * (Math.PI / 2)
        const A = r.a + 0.02, B = r.b + 0.03
        const below = (q.y - Math.max(0, np.y + (Math.abs(q.x) - np.x) * slope)) / 1000
        const t = Math.min(1, Math.max(0, below / (depth * 0.75)))
        const k = Math.min(1, Math.max(0, q.y / 1000 / depth)) ** 2
        const X = x * (1 - k) + A * Math.sin(phi) * k
        let Z = r.z * k + S[2] * (1 - k) + s * (B * Math.cos(phi) * k + (B * Math.sqrt(t) * 0.9 + 0.004) * (1 - k))
        const Y = y + 0.012 * (1 - t)
        for (let n = 0; n < 60 && field.sample(X, Y, Z) < 0.008; n++) Z += s * 0.006
        set(o + i, X, Y, Z)
      })
    } else if (p.name.startsWith('sleeve')) {
      const sx = p.name === 'sleeveR' ? 1 : -1
      // The sleeve follows the elbow in a wide curve, so that surplus cloth does not pile up in one crease.
      const soft = 0.34
      const bones = [S, E, W]
      const len = [0, 1].map((k) => Math.hypot(...[0, 1, 2].map((c) => bones[k + 1][c] - bones[k][c])))
      const dirs = [0, 1].map((k) => [0, 1, 2].map((c) => (bones[k + 1][c] - bones[k][c]) / len[k]))
      const wide = Math.max(...p.points.map((q) => q.x)) - Math.min(...p.points.map((q) => q.x))
      const R = Math.max(body.measured.upperArm / 2000 / Math.PI + 0.012, wide / 2000 / Math.PI)
      const halves = { front: halfWidth(p, 'underFront'), back: halfWidth(p, 'underBack') }
      const deep = Math.min(...p.edges.underFront.map((v) => p.points[v].y))
      p.points.forEach((q, i) => {
        // The tube tapers with the sleeve. Otherwise the narrow cuff would start as a gutter and its seam be pulled through the wrist.
        const taper = Math.min(1, Math.max(0, (q.y - deep) / 80))
        const half = (q.x * sx > 0 ? halves.front : halves.back)(q.y)
        const th = ((q.x * sx) / 1000 / R) * (1 - taper) + ((q.x * sx) / half) * 3.05 * taper, t = q.y / 1000 - 0.012 + (input.sleeveDrop ?? 0) / 1000
        // Follow the arm round the elbow with a soft bend.
        const bend = Math.min(1, Math.max(0, (t - len[0]) / soft + 0.5)), ax = dirs[0].map((v, c) => v + (dirs[1][c] - v) * bend)
        const al = Math.hypot(ax[0], ax[1], ax[2]); for (let c = 0; c < 3; c++) ax[c] /= al
        // Distance walked along the forearm, eased in over the same stretch as the bend.
        const past = bend < 1 ? bend * bend * soft * 0.5 : t - len[0]
        const C = [0, 1, 2].map((c) => S[c] + dirs[0][c] * (t - past) + dirs[1][c] * past)
        const ol = Math.hypot(ax[0], ax[1]), out = [-ax[1] / ol, ax[0] / ol, 0]
        const fw = [ax[1] * out[2] - ax[2] * out[1], ax[2] * out[0] - ax[0] * out[2], ax[0] * out[1] - ax[1] * out[0]]
        const fs = fw[2] > 0 ? 1 : -1
        let r = R + (half / 1000 / Math.PI + 0.004 - R) * taper
        const at = (k: number) => C[k] + r * (out[k] * Math.cos(th) + fs * fw[k] * Math.sin(th))
        for (let n = 0; n < 15 && field.sample(at(0), at(1), at(2)) < 0.006; n++) r += 0.004
        set(o + i, sx * at(0), at(1), at(2))
      })
    }
  })
  // Bands start on the edge they are sewn to and carry on from there: up at the neck, down at the hem, along the arm, out at the armhole.
  panels.forEach((p, bi) => {
    if (!isBand(p.name)) return
    const o = off[bi], anchor = new Map<number, number>()
    for (const { a, b } of pairs) {
      if (b >= o && b < o + p.points.length && !(a >= o && a < o + p.points.length)) anchor.set(b - o, a)
    }
    const side = p.name.endsWith('L') ? -1 : 1, al = Math.hypot(...[0, 1, 2].map((c) => W[c] - E[c]))
    const way = (i: number): number[] => {
      if (p.name === 'neckband') return [0, 1, 0]
      if (p.name === 'waistband') return [0, -1, 0]
      if (p.name.startsWith('cuff')) return [0, 1, 2].map((c) => ((W[c] - E[c]) / al) * (c ? 1 : side))
      const k = panels.findIndex((_, n) => i >= off[n] && i < off[n] + panels[n].points.length), q = panels[k], hole = q.edges['armhole' + p.name.slice(-1)], at = hole.indexOf(i - off[k])
      const u = q.points[hole[Math.max(0, at - 1)]], v = q.points[hole[Math.min(hole.length - 1, at + 1)]], l = Math.hypot(v.x - u.x, v.y - u.y) || 1
      // Square to the armhole, away from the panel.
      const n = [(v.y - u.y) / l, -(v.x - u.x) / l], s = n[0] * side > 0 ? 1 : -1
      return [n[0] * s, -n[1] * s, 0]
    }
    const rim = [...anchor.keys()].sort((a, b) => p.points[a].x - p.points[b].x), g = new Float64Array(3)
    p.points.forEach((q, i) => {
      let k = rim.findIndex((v) => p.points[v].x >= q.x)
      if (k < 1) k = k === 0 ? 1 : rim.length - 1
      const u = rim[k - 1], v = rim[k], ia = anchor.get(u)!, ib = anchor.get(v)!, a = ia * 3, b = ib * 3
      const t = Math.max(0, Math.min(1, (q.x - p.points[u].x) / (p.points[v].x - p.points[u].x || 1)))
      const far = Math.abs(q.y) / 1000, da = way(ia), db = way(ib)
      const P = [0, 1, 2].map((c) => pos[a + c] + (pos[b + c] - pos[a + c]) * t + (da[c] + (db[c] - da[c]) * t) * far)
      for (let n = 0; n < 30 && far > 0 && field.sample(P[0], P[1], P[2], g) < 0.006; n++) {
        if (p.name === 'neckband') { const l = Math.hypot(P[0], P[2]) || 1; P[0] += (P[0] / l) * 0.004; P[2] += (P[2] / l) * 0.004 }
        else { const l = Math.hypot(g[0], g[1], g[2]) || 1; for (let c = 0; c < 3; c++) P[c] += (g[c] / l) * 0.004 }
      }
      set(o + i, P[0], P[1], P[2])
    })
  })
  return pos
}

/** Half width of a panel at pattern height y, read from its side edge; above the edge it stays constant. */
function halfWidth(p: PanelMesh, name: string) {
  const pts: Pt[] = p.edges[name].map((i) => p.points[i]).sort((a, b) => a.y - b.y)
  return (y: number) => {
    if (y <= pts[0].y) return Math.abs(pts[0].x)
    for (let i = 1; i < pts.length; i++) if (y <= pts[i].y) return Math.abs(lerp(pts[i - 1], pts[i], (y - pts[i - 1].y) / (pts[i].y - pts[i - 1].y)).x)
    return Math.abs(pts[pts.length - 1].x)
  }
}

const HANG = 2.5, BEND = 0.03

export interface Quality { coarse: number; fine: number }
export const QUALITY: Quality = { coarse: 24, fine: 12 }
/** Points of the lighter mesh for moving cloth. */
export const LIVE_POINTS = 4200

export function drape(input: DrapeInput, d: BodyData, body: Body, onStage?: (r: Draped) => void, quality = QUALITY): Draped {
  const metres = Float32Array.from(body.positions, (v) => v / 1000)
  const longest = Math.max(...Object.entries(input.shell).filter(([k]) => /^(front|back)[RL]?$/.test(k)).flatMap(([, e]) => e.flatMap((x) => x.pts.map((p) => p.y))))
  const low = input.skirt ?? input.legs, pinned = Object.values(input.pins ?? {}).flat(), level = pinned.length ? pinned.reduce((s, q) => s + q[1], 0) / pinned.length : (body.levels.waist - (input.lowered ?? 0)) / 1000
  const field = low ? lowerBody(d, body, Math.max(0.03, level - lowest(input) - 0.1), level + 0.14) : BodyField.build(metres, d.triangles, d.vertices, Math.max(0, Math.min(body.levels.hip / 1000 - 0.32, (body.levels.nape + input.nape - longest) / 1000 - 0.12)))
  const fabric: Fabric = { weight: input.weight, // A light cloth that hangs from the shoulders would tremble if it were as firm as its thread; a little softer it comes to rest.
    stiffness: input.skirt?.loose ? 340 * input.weight : Math.min(!low && input.most ? 560 * input.weight : Infinity, 100 * (30 / Math.max(8, input.stretch))), bend: BEND * input.body }

  // ---- Sew with a coarse mesh
  const A = meshPanels(input.shell, input.seams, quality.coarse), pa = seamPairs(A, input.seams)
  const loose = weld(A, [], input)
  const sew = new Cloth(input.skirt ? placeSkirt(A, input.skirt, body, field, level) : input.legs ? placeLegs(A, input.legs.from / 1000, level, field) : place(A, pa, input, d, body, field), loose.tris, loose.rest, fabric, loose.soft, loose.hem)
  // A waistband stays at the waist while everything else moves.
  const held = (panels: PanelMesh[], map: Uint32Array) => {
    const i = low ? panels.findIndex((p) => p.name === 'band') : -1
    return i < 0 ? [] : panels[i].points.map((q, v) => ({ v: map[offsets(panels)[i] + v], y: level - q.y / 1000 }))
  }
  /** Fastens the upper edge to the garment it is sewn to, and keeps trouser legs on their own side. */
  const fasten = (c: Cloth, panels: PanelMesh[], map: Uint32Array) => {
    const off = offsets(panels)
    panels.forEach((p, i) => Object.entries(p.edges).forEach(([k, v]) => {
      const to = input.pins?.[p.name + '.' + k]
      if (!to) return
      const ids = Math.abs(p.points[v[0]].x) <= Math.abs(p.points[v[v.length - 1]].x) ? v : [...v].reverse(), run = [0], far = [0]
      for (let n = 1; n < ids.length; n++) run.push(run[n - 1] + dist(p.points[ids[n]], p.points[ids[n - 1]]))
      for (let n = 1; n < to.length; n++) far.push(far[n - 1] + Math.hypot(...[0, 1, 2].map((q) => to[n][q] - to[n - 1][q])))
      ids.forEach((id, n) => {
        const at = (run[n] / run[run.length - 1]) * far[far.length - 1], j = Math.max(1, far.findIndex((f) => f >= at - 1e-9)), t = (at - far[j - 1]) / (far[j] - far[j - 1] || 1), m = map[off[i] + id]
        for (let q = 0; q < 3; q++) c.pos[m * 3 + q] = to[j - 1][q] + (to[j][q] - to[j - 1][q]) * t
        c.w[m] = 0
      })
    }))
    if (input.legs) c.half = legHalf(panels, map, c.n)
    if (input.thick) c.thickness = input.thick
  }
  sew.hold = held(A, loose.map)
  fasten(sew, A, loose.map)
  sew.seams = pa
  const start = Float32Array.from(pa, ({ a, b }) => Math.hypot(...[0, 1, 2].map((k) => sew.pos[a * 3 + k] - sew.pos[b * 3 + k])))
  sew.damping = 12; sew.gravity = 1; sew.friction = 0.02
  // However firm a cloth is against pulling, it gives way at once when it is pushed together.
  const push = low ? Math.min(0.05, 4 / fabric.stiffness) : sew.push
  sew.push = push
  let steps = 0
  const closing = 160
  for (let i = 0; i < closing + 60; i++) {
    const k = Math.max(0, 1 - i / closing)
    sew.seamGap = start.map((g) => g * k * k)
    sew.step(1 / 400, field, 0.9); steps++
  }
  const wa = weld(A, pa, input)
  const rough = new Cloth(merge(sew.pos, wa), wa.tris, wa.rest, fabric, wa.soft, wa.hem, !!input.skirt || !!input.gathered)
  rough.push = push
  rough.hold = held(A, wa.map)
  fasten(rough, A, wa.map)
  // The cloth is light and hangs slowly: with full gravity the solver would let it sag several percent, which real jersey does not.
  rough.damping = 4; rough.gravity = HANG
  for (let i = 0; i < 260; i++) { rough.step(1 / 400, field); steps++ }
  onStage?.(finish(A, wa, rough, field, steps))

  // ---- Carry the shape over to a fine mesh and let it settle
  // A wide skirt is a lot of cloth: its mesh is a little coarser, so that it does not take much longer.
  const cloth = A.reduce((s, p) => s + p.tris.reduce((q, [a, b, c]) => q + Math.abs((p.points[b].x - p.points[a].x) * (p.points[c].y - p.points[a].y) - (p.points[c].x - p.points[a].x) * (p.points[b].y - p.points[a].y)) / 2, 0), 0)
  const B = meshPanels(input.shell, input.seams, input.skirt || input.most ? Math.max(quality.fine, Math.sqrt(cloth / 0.866 / (input.most ?? 14000))) : quality.fine), pb = seamPairs(B, input.seams), wb = weld(B, pb, input)
  const off = offsets(A), spread = new Float32Array(B.reduce((s, p) => s + p.points.length, 0) * 3)
  let o = 0
  B.forEach((p, i) => locate(A[i], p.points).forEach(({ tri, w }) => {
    for (let k = 0; k < 3; k++) spread[o * 3 + k] = tri.reduce((s, v, c) => s + w[c] * rough.pos[wa.map[off[i] + v] * 3 + k], 0)
    o++
  }))
  const fine = new Cloth(merge(spread, wb), wb.tris, wb.rest, fabric, wb.soft, wb.hem, !!input.skirt || !!input.gathered)
  fine.push = push
  fine.hold = held(B, wb.map)
  fasten(fine, B, wb.map)
  fine.damping = 6; fine.gravity = HANG
  const settle = input.skirt ? 560 : 420
  for (let i = 0; i < settle; i++) { if (i === 250) fine.damping = 14; if (i === settle - 90 && (input.skirt || input.most)) fine.damping = 40; fine.step(1 / 600, field); steps++ }
  const shirt = finish(B, wb, fine, field, steps)
  shirt.sim = [lighter(input, B, wb, fine, cloth, fabric)]
  if (input.stand) standUp(shirt, field)
  return input.collar ? withCollar(shirt, input.collar, field) : input.roll ? withRoll(shirt, input.roll) : shirt
}

/** Carries the settled garment over to a mesh that is small enough to be calculated live. */
function lighter(input: DrapeInput, B: PanelMesh[], wb: Welded, fine: Cloth, area: number, fabric: Fabric): SimCloth {
  const C = meshPanels(input.shell, input.seams, Math.max(QUALITY.fine, Math.sqrt(area / 0.866 / (input.live ?? LIVE_POINTS)))), w = weld(C, seamPairs(C, input.seams), input)
  const offB = offsets(B), offC = offsets(C), spread = new Float32Array(C.reduce((s, p) => s + p.points.length, 0) * 3), total = wb.map.length
  C.forEach((p, i) => locate(B[i], p.points).forEach(({ tri, w: k }, v) => { for (let c = 0; c < 3; c++) spread[(offC[i] + v) * 3 + c] = tri.reduce((s, q, j) => s + k[j] * fine.pos[wb.map[offB[i] + q] * 3 + c], 0) }))
  const tri = new Uint32Array(total * 3), bary = new Float32Array(total * 3)
  B.forEach((p, i) => locate(C[i], p.points).forEach(({ tri: t, w: k }, v) => { for (let c = 0; c < 3; c++) { tri[(offB[i] + v) * 3 + c] = w.map[offC[i] + t[c]]; bary[(offB[i] + v) * 3 + c] = k[c] } }))
  const ids = (on: (p: PanelMesh) => number[]) => Uint32Array.from(new Set(C.flatMap((p, i) => on(p).map((v) => w.map[offC[i] + v]))))
  const low = !!(input.skirt ?? input.legs)
  return {
    positions: merge(spread, w), tris: w.tris, rest: w.rest, panel: Uint8Array.from(C.flatMap((p, i) => p.tris.map(() => i))), soft: w.soft, hem: w.hem, weight: fabric.weight, stretch: input.stretch, body: input.body, gathered: !!input.skirt || !!input.gathered, thick: input.thick ?? 0.004,
    held: ids((p) => (low && p.name === 'band' ? p.points.map((_, v) => v) : [])),
    pinned: ids((p) => Object.entries(p.edges).flatMap(([k, v]) => (input.pins?.[p.name + '.' + k] ? v : []))),
    half: input.legs ? legHalf(C, w.map, w.count) : null, start: 0, tri, bary,
  }
}

/** How far a skirt reaches below the waist, in metres. */
const lowest = (i: DrapeInput) => i.legs ? (i.legs.from + Math.max(...Object.entries(i.shell).filter(([k]) => k.startsWith('leg')).flatMap(([, e]) => e.flatMap((x) => x.pts.map((p) => p.y))))) / 1000 : Math.max(...Object.entries(i.skirt!.wrap).flatMap(([k, w]) => i.shell[k].flatMap((e) => e.pts.map((p) => (w.kind === 'round' ? Math.hypot(p.x, p.y) - w.r : w.from + p.y))))) / 1000

function merge(pos: Float32Array, w: Welded): Float32Array {
  const out = new Float32Array(w.count * 3), n = new Uint16Array(w.count)
  w.map.forEach((m, i) => { n[m]++; for (let k = 0; k < 3; k++) out[m * 3 + k] += pos[i * 3 + k] })
  for (let m = 0; m < w.count; m++) for (let k = 0; k < 3; k++) out[m * 3 + k] /= n[m]
  return out
}

function finish(panels: PanelMesh[], w: Welded, c: Cloth, field: BodyField, steps: number): Draped {
  const total = w.map.length, off = offsets(panels), tris: number[] = [], info: Draped['panels'] = [], edges: Draped['edges'] = {}
  const shared: number[] = [], g = new Float64Array(3), P = c.pos
  panels.forEach((p, i) => {
    info.push({ name: p.name, start: off[i], count: p.points.length, triStart: tris.length, triCount: p.tris.length * 3 })
    // A panel drawn from its wrong side is turned over, judged by whether it faces away from the body.
    let out = 0
    const at = (v: number) => w.map[off[i] + v] * 3
    for (const t of p.tris) {
      const [A, B, C] = t.map(at)
      const ux = P[B] - P[A], uy = P[B + 1] - P[A + 1], uz = P[B + 2] - P[A + 2], vx = P[C] - P[A], vy = P[C + 1] - P[A + 1], vz = P[C + 2] - P[A + 2]
      field.sample(P[A], P[A + 1], P[A + 2], g)
      const l = Math.hypot(g[0], g[1], g[2]) || 1
      out += ((uy * vz - uz * vy) * g[0] + (uz * vx - ux * vz) * g[1] + (ux * vy - uy * vx) * g[2]) / l
    }
    for (const t of p.tris) {
      const u = out >= 0 ? t : [t[0], t[2], t[1]]
      for (const v of u) { tris.push(off[i] + v); shared.push(w.map[off[i] + v]) }
    }
    for (const k in p.edges) edges[p.name + '.' + k] = p.edges[k].map((v) => off[i] + v)
  })
  const wn = vertexNormals(c.pos, shared, w.count), ws = strains(c, w)
  const positions = new Float32Array(total * 3), normals = new Float32Array(total * 3), uv = new Float32Array(total * 2), strain = new Float32Array(total), gap = new Float32Array(total)
  panels.forEach((p, i) => p.points.forEach((q, v) => {
    const o = off[i] + v, m = w.map[o]
    for (let k = 0; k < 3; k++) { positions[o * 3 + k] = c.pos[m * 3 + k]; normals[o * 3 + k] = wn[m * 3 + k] }
    uv[o * 2] = q.x; uv[o * 2 + 1] = q.y; strain[o] = ws[m]
    gap[o] = field.sample(c.pos[m * 3], c.pos[m * 3 + 1], c.pos[m * 3 + 2])
  }))
  return { panels: info, positions, normals, uv, triangles: Uint32Array.from(tris), strain, gap, edges, stats: { vertices: w.count, steps, speed: c.speed() }, sewn: w.map }
}

/** Stretch round the body (crosswise on the pattern) per vertex, averaged over the triangles around it. */
function strains(c: Cloth, w: Welded): Float32Array {
  const sum = new Float32Array(w.count), area = new Float32Array(w.count), p = c.pos
  for (let t = 0; t < w.tris.length; t += 3) {
    const r = w.rest, o = t * 2
    const ux = r[o + 2] - r[o], uy = r[o + 3] - r[o + 1], vx = r[o + 4] - r[o], vy = r[o + 5] - r[o + 1], det = ux * vy - uy * vx
    if (Math.abs(det) < 1e-12) continue
    const a = w.tris[t] * 3, b = w.tris[t + 1] * 3, q = w.tris[t + 2] * 3, F = [0, 0, 0, 0, 0, 0]
    for (let k = 0; k < 3; k++) {
      const e1 = p[b + k] - p[a + k], e2 = p[q + k] - p[a + k]
      F[k] = (e1 * vy - e2 * uy) / det; F[k + 3] = (e2 * ux - e1 * vx) / det
    }
    const top = Math.hypot(F[0], F[1], F[2]) - 1, A = Math.abs(det)
    for (const v of [w.tris[t], w.tris[t + 1], w.tris[t + 2]]) { sum[v] += top * A; area[v] += A }
  }
  return sum.map((s, i) => (area[i] ? s / area[i] : 0))
}
