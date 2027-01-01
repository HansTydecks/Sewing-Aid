import type { Figure, MeasureKey, Measurements } from './measurements'
import { landmark, shape, type BodyData } from './mesh'
import { limb, limbLoop, trunk, trunkLoop, type Vec } from './tape'

type Levels = Record<'chest' | 'underbust' | 'waist' | 'hip' | 'shoulderL' | 'shoulderR' | 'nape', number>
/** The body measured the way a person would measure it. underbust only steers the bust shape. */
export type Taped = Record<Exclude<MeasureKey, 'highBust' | 'head' | 'hipDepth'>, number> & { underbust: number }

export interface Body {
  positions: Float32Array
  weights: Record<string, number>
  measured: Taped
  /** Measurements that the model could not reach within tolerance (mm off). */
  missed: Partial<Record<MeasureKey, number>>
  levels: { floor: number; chest: number; waist: number; hip: number; nape: number }
}

const levelCache = new Map<Figure, Levels>()

function extent(d: BodyData, p: Float32Array) {
  let lo = Infinity, hi = -Infinity
  for (let i = 0; i < d.vertices; i++) { const y = p[i * 3 + 1]; if (y < lo) lo = y; if (y > hi) hi = y }
  return { lo, hi }
}

/** Picks one surface vertex per tape level on the average figure. The vertices then move with the body. */
function levelsOf(d: BodyData, figure: Figure): Levels {
  const hit = levelCache.get(figure)
  if (hit) return hit
  const p = shape(d.figures[figure], {}), { lo, hi } = extent(d, p), h = hi - lo
  const nearest = (q: Vec, accept: (x: number, y: number, z: number) => boolean) => {
    let best = -1, s = Infinity
    for (let i = 0; i < d.vertices; i++) {
      const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2]
      if (!accept(x, y, z)) continue
      const e = Math.hypot(x - q[0], y - q[1], z - q[2])
      if (e < s) { s = e; best = i }
    }
    return best
  }
  const atLevel = (y: number) => nearest([Math.max(...trunkLoop(p, d.triangles, y).map((q) => q[0])), y, 0], (x) => x > 40)
  const scan = (from: number, to: number, f: (y: number) => number) => {
    let y = from, s = -Infinity
    for (let t = from; t <= to; t += 6) { const v = f(t); if (v > s) { s = v; y = t } }
    return y
  }
  const waist = lo + h * (figure === 'female' ? 0.62 : 0.61)
  const shoulder = landmark(d, p, 'l-shoulder')
  const armpit = shoulder[1] - h * 0.045
  const bust = scan(waist + h * 0.07, armpit, (y) => Math.max(...trunkLoop(p, d.triangles, y).map((q) => q[1])))
  const under = scan(waist + h * 0.03, bust - h * 0.02, (y) => -Math.max(...trunkLoop(p, d.triangles, y).map((q) => q[1])) + (y - waist) * 0.02)
  const hip = scan(lo + h * 0.46, waist - h * 0.06, (y) => trunk(p, d.triangles, y))
  const neck = landmark(d, p, 'neck')
  const front = (y: number) => nearest([45, y, 200], (_x, v) => Math.abs(v - y) < 6)
  const levels: Levels = {
    chest: front(bust), underbust: atLevel(under), waist: atLevel(waist), hip: atLevel(hip),
    nape: nearest([0, neck[1] + 4, -100], (x) => Math.abs(x) < 3),
    shoulderL: nearest([shoulder[0] + 20, shoulder[1] + 200, shoulder[2] - 5], (x, _y, z) => Math.abs(x - shoulder[0] - 20) < 9 && Math.abs(z - shoulder[2]) < 30),
    shoulderR: -1,
  }
  const sl = levels.shoulderL * 3
  levels.shoulderR = nearest([-p[sl], p[sl + 1], p[sl + 2]], () => true)
  levelCache.set(figure, levels)
  return levels
}

// Follow the apex when the bust height moves, keeping the band clear of the waist.
function bandY(p:Float32Array,L:Levels) {
  const waist=p[L.waist*3+1], chest=p[L.chest*3+1]
  return Math.max(waist+35,chest-90)
}
export function measure(d: BodyData, figure: Figure, p: Float32Array, fitBand=false): Taped {
  const L = levelsOf(d, figure), T = d.triangles, { lo, hi } = extent(d, p), h = hi - lo
  const y = (i: number) => p[i * 3 + 1]
  const at = (i: number): Vec => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]
  const S = landmark(d, p, 'l-shoulder'), E = landmark(d, p, 'l-elbow'), W = landmark(d, p, 'l-hand')
  const away = (a: Vec, b: Vec): Vec => [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const mid = (a: Vec, b: Vec, t: number): Vec => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
  const dist = (a: Vec, b: Vec) => Math.hypot(...away(a, b))
  const neck = landmark(d, p, 'neck')
  return {
    height: h,
    chest: trunk(p, T, y(L.chest)), underbust: trunk(p, T, fitBand ? bandY(p,L) : y(L.underbust)), waist: trunk(p, T, y(L.waist)), hip: trunk(p, T, y(L.hip)),
    neck: trunk(p, T, neck[1] + h * 0.011),
    shoulder: dist(at(L.shoulderL), at(L.shoulderR)) * 1.02,
    backLength: (y(L.nape) - y(L.waist)) * 1.03,
    armLength: dist(at(L.shoulderL), E) + dist(E, W) + h * 0.012,
    upperArm: limb(p, T, mid(S, E, 0.42), away(S, E), h * 0.11),
    wrist: limb(p, T, mid(E, W, 0.94), away(E, W), h * 0.05),
  }
}

/** Where the tape runs on this body for one measurement: a line in space (mm). */
export function tapeLine(d: BodyData, figure: Figure, b: Body, key: MeasureKey): { points: Vec[]; closed: boolean } {
  const p = b.positions, T = d.triangles, L = levelsOf(d, figure), h = extent(d, p).hi
  const at = (i: number): Vec => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]
  const ring = (y: number) => ({ points: trunkLoop(p, T, y).map(([x, z]) => [x, y, z] as Vec), closed: true })
  const S = landmark(d, p, 'l-shoulder'), E = landmark(d, p, 'l-elbow'), W = landmark(d, p, 'l-hand'), neck = landmark(d, p, 'neck')
  const away = (a: Vec, c: Vec): Vec => [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
  const mid = (a: Vec, c: Vec, t: number): Vec => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t]
  /** Follows the back surface between two heights, or between two points across it. */
  const back = (x: number, y: number): Vec => {
    const l = trunkLoop(p, T, y)
    let z = 0
    l.forEach((q, i) => { const r = l[(i + 1) % l.length]; if ((q[0] - x) * (r[0] - x) <= 0 && q[0] !== r[0]) z = Math.min(z, q[1] + ((x - q[0]) / (r[0] - q[0])) * (r[1] - q[1])) })
    return [x, y, z]
  }
  switch (key) {
    case 'height': return { points: [[h * 0.24, 0, 0], [h * 0.24, h, 0]], closed: false }
    case 'chest': case 'waist': case 'hip': return ring(b.levels[key])
    case 'underbust': return ring(bandY(p,L))
    case 'highBust': return ring(b.levels.chest + (S[1] - b.levels.chest) * 0.5)
    case 'neck': return ring(neck[1] + h * 0.011)
    case 'head': return ring(h - h * 0.062)
    case 'shoulder': {
      const a = at(L.shoulderR), c = at(L.shoulderL), n = at(L.nape)
      return { points: Array.from({ length: 25 }, (_, i) => { const t = i / 24, q = mid(a, c, t), k = Math.sin(Math.PI * t); return [q[0], q[1] + (n[1] - q[1]) * k * 0.55, q[2] + (n[2] - q[2] - 4) * k ** 0.5] as Vec }), closed: false }
    }
    case 'backLength': return { points: Array.from({ length: 25 }, (_, i) => back(0, b.levels.nape + ((b.levels.waist - b.levels.nape) * i) / 24)), closed: false }
    case 'hipDepth': return { points: [b.levels.waist, b.levels.hip].flatMap((y, i, a) => i ? Array.from({ length: 13 }, (_, k) => { const v = a[0] + ((y - a[0]) * k) / 12; return [Math.max(...trunkLoop(p, T, v).map((q) => q[0])) + 3, v, 0] as Vec }) : []), closed: false }
    case 'armLength': {
      const out = (q: Vec, r: number): Vec => [q[0] + r, q[1] + r * 0.9, q[2]]
      return { points: [at(L.shoulderL), out(mid(S, E, 0.5), 42), out(E, 38), out(mid(E, W, 0.5), 32), out(W, 24)], closed: false }
    }
    case 'upperArm': return { points: limbLoop(p, T, mid(S, E, 0.42), away(S, E), h * 0.11), closed: true }
    case 'wrist': return { points: limbLoop(p, T, mid(E, W, 0.94), away(E, W), h * 0.05), closed: true }
  }
}

/** What each measurement may be off by before it counts as missed, and how hard the solver pulls on it. */
const TOLERANCE: Record<keyof Taped, number> = {
  height: 5, chest: 5, waist: 5, hip: 5, underbust: 60, neck: 10, shoulder: 10, backLength: 10, armLength: 10, upperArm: 10, wrist: 10,
}
/** Shape controls: cost of using each one, and how far it may go. Overall build is cheap, local pushes are dear. */
const CONTROLS: Record<string, { cost: number; max: number; female?: boolean; also?: string }> = {
  height: { cost: 0.15, max: 1.6 }, weight: { cost: 0.1, max: 1.7 }, muscle: { cost: 0.8, max: 1 }, cup: { cost: 0.3, max: 1.3, female: true },
  bust: { cost: 0.6, max: 1.8 }, underbust: { cost: 0.6, max: 1.8 }, waist: { cost: 0.5, max: 1.8 }, hips: { cost: 0.5, max: 1.8 },
  neck: { cost: 0.5, max: 1.8 }, shoulder: { cost: 0.5, max: 2 }, back: { cost: 0.5, max: 2 },
  armFat: { cost: 0.25, max: 2.2 }, upperArm: { cost: 1.2, max: 0.7 }, upperArmLength: { cost: 0.5, max: 2.5, also: 'lowerArmLength' }, wrist: { cost: 0.5, max: 2 },
}

export function solveBody(d: BodyData, m: Measurements): Body {
  const fig = d.figures[m.figure]
  const keys = Object.keys(CONTROLS).filter((k) => !CONTROLS[k].female || m.figure === 'female')
  const want: Taped = {
    height: m.height, chest: m.chest, waist: m.waist, hip: m.hip, neck: m.neck, shoulder: m.shoulder, backLength: m.backLength,
    armLength: m.armLength, upperArm: m.upperArm, wrist: m.wrist,
    underbust: m.measuredUnderbust ? m.underbust : m.figure === 'female' ? m.chest - 40 - 1.7 * Math.max(0, m.chest - m.highBust) : m.chest * 0.93,
  }
  const names = Object.keys(want) as (keyof Taped)[]
  const weightsOf = (x: number[]) => {
    const w: Record<string, number> = {}
    keys.forEach((k, i) => { w[k] = x[i]; const a = CONTROLS[k].also; if (a) w[a] = x[i] })
    return w
  }
  const buf = new Float32Array(fig.base.length)
  // Shape preferences are soft targets. Actual tape readings take precedence.
  const penalty = (k: string, value: number) => {
    if (k === 'muscle' && m.build) return (value - (m.build === 'athletic' ? 1 : -.85)) * 8
    if (k === 'weight' && m.build) return (value - (m.build === 'soft' ? .38 : -.16)) * 1.8
    if (k === 'cup' && m.measuredUnderbust) return value * 5
    return value * CONTROLS[k].cost
  }
  const tolerance = (k: keyof Taped) => k === 'underbust' && m.measuredUnderbust ? 10 : TOLERANCE[k]
  // Fit the ribcage first. The horizontal slice through the lower pole of
  // a projected bust is not the circumference of the ribs underneath it.
  const contour = m.figure === 'female' && (m.measuredUnderbust || m.lift || m.spacing || m.breadth || m.fullness || m.projection || m.chest-m.highBust>90)
  const frameChest = contour ? Math.min(m.chest,Math.max(m.highBust-20, want.underbust + 95)) : m.chest
  const residual = (x: number[]) => {
    const t = measure(d, m.figure, shape(fig, weightsOf(x), buf),m.measuredUnderbust)
    return [...names.map((n) => ((t[n] - (n==='chest'?frameChest:want[n])) / tolerance(n)) * 4), ...keys.map((k, i) => penalty(k,x[i]))]
  }
  const norm = (r: number[]) => r.reduce((s, v) => s + v * v, 0)

  let x = keys.map(() => 0), r = residual(x), mu = 1e-3
  for (let it = 0; it < 14; it++) {
    const J = keys.map((_, i) => {
      const step = x[i] >= 0 ? 0.06 : -0.06, y = [...x]
      y[i] += step
      return residual(y).map((v, k) => (v - r[k]) / step)
    })
    let improved = false
    for (let tries = 0; tries < 5; tries++) {
      const A = keys.map((_, i) => keys.map((_, j) => dot(J[i], J[j]) + (i === j ? mu * (1 + dot(J[i], J[i])) : 0)))
      const dx = gauss(A, keys.map((_, i) => -dot(J[i], r)))
      const y = x.map((v, i) => Math.max(-CONTROLS[keys[i]].max, Math.min(CONTROLS[keys[i]].max, v + dx[i])))
      const q = residual(y)
      if (norm(q) < norm(r)) { improved = norm(r) - norm(q) > norm(r) * 1e-3; x = y; r = q; mu = Math.max(1e-6, mu / 4); break }
      mu *= 6
    }
    if (!improved) break
  }

  const weights = weightsOf(x)
  let positions = shape(fig, weights)
  const L = levelsOf(d, m.figure)
  if (m.figure === 'female') soften(d, positions)
  if (m.figure === 'female' && m.lift) {
    // Follow the bust landmark, fading into the upper chest and ribs. Leave arms and spine fixed.
    const center = positions[L.chest*3+1], limit = landmark(d,positions,'l-shoulder')[0]
    const smooth = (v:number) => {const t=Math.min(1,Math.max(0,v));return t*t*(3-2*t)}
    for (let i=0;i<d.vertices*3;i+=3) {
      const front = smooth((positions[i+2]-15)/65), torso=smooth((limit-Math.abs(positions[i]))/55)
      positions[i+1] += m.lift * front * torso * smooth(1-Math.abs(positions[i+1]-center)/135)
    }
  }
  if (contour) {
    // Smooth displacement on the front only. Add volume at the two apexes,
    // tapering into the sternum, rib band and upper chest.
    const center = positions[L.chest*3+1], rib = bandY(positions,L)
    const shoulder=landmark(d,positions,'l-shoulder')[0]
    const extra=Math.min(100,(m.chest-frameChest)*.48)+(m.projection??0)*24
    const radius=shoulder*.46
    const spread=(m.spacing??0)/2, breadth=m.breadth??0, fullness=m.fullness??0
    const falloff=(v:number)=>Math.exp(-v*v)
    for(let i=0;i<d.vertices*3;i+=3){
      const x=Math.abs(positions[i]), y=positions[i+1], z=positions[i+2]
      if(z<=15 || x>=shoulder || y<=rib)continue
      const t=Math.min(1,(y-rib)/Math.max(1,center-rib))
      // Round the lower pole into the band. Above the apex the curve
      // transitions more gradually into the upper chest.
      const vertical=y<center?Math.sqrt(t*(2-t)):falloff(((y-center)/99)**1.25)
      const fade=Math.min(1,(z-15)/65)*Math.min(1,(shoulder-x)/52)
      // Move the existing tissue as well as the added volume so shape
      // controls also work with little difference between high and full bust.
      const local=falloff((x-radius)/75)*vertical*fade
      const side=Math.min(1,x/55)
      positions[i]+=Math.sign(positions[i])*side*local*(spread+breadth*(x-radius)*.32)
      const width=.22+.78*falloff((x-radius)/(78+12*breadth))
      const dy=(y-center)/52
      positions[i+2]+=local*(fullness*28*dy*falloff(dy*.76)-breadth*8)
      positions[i+2]+=extra*vertical*fade*width
      // Leave more of the added volume below the apex than above it.
      if(y<center) positions[i+1]-=Math.max(0,extra)*.14*fade*width*Math.sin(Math.PI*t)
    }
  }
  positions = tighten(d, m, positions, L)
  const { lo, hi } = extent(d, positions), stretch = m.height / (hi - lo)
  for (let i = 1; i < positions.length; i += 3) positions[i] = (positions[i] - lo) * stretch
  const measured = measure(d, m.figure, positions,m.measuredUnderbust)
  const missed: Body['missed'] = {}
  for (const n of names) if ((n !== 'underbust' || m.measuredUnderbust) && Math.abs(measured[n] - want[n]) > tolerance(n)) missed[n] = measured[n] - want[n]
  const y = (i: number) => positions[i * 3 + 1]
  return { positions, weights, measured, missed, levels: { floor: 0, chest: y(L.chest), waist: y(L.waist), hip: y(L.hip), nape: y(L.nape) } }
}

/** Evens out the chest surface, as a plain base layer does. */
function soften(d: BodyData, p: Float32Array) {
  const layer = baseLayer(d, 'female'), ring = neighbours(d)
  const area: number[] = []
  for (let i = 0; i < d.vertices; i++) if (layer.chest[i]) area.push(i)
  const next = new Float32Array(area.length * 3)
  for (let it = 0; it < 8; it++) {
    area.forEach((v, n) => {
      const r = ring[v]
      for (let k = 0; k < 3; k++) { let s = 0; for (const q of r) s += p[q * 3 + k]; next[n * 3 + k] = p[v * 3 + k] * 0.4 + (s / r.length) * 0.6 }
    })
    area.forEach((v, n) => { for (let k = 0; k < 3; k++) p[v * 3 + k] = next[n * 3 + k] })
  }
}

let rings: number[][] | null = null
function neighbours(d: BodyData): number[][] {
  if (rings) return rings
  const s = Array.from({ length: d.vertices }, () => new Set<number>()), t = d.triangles
  for (let i = 0; i < t.length; i += 3) for (let k = 0; k < 3; k++) { s[t[i + k]].add(t[i + ((k + 1) % 3)]); s[t[i + ((k + 1) % 3)]].add(t[i + k]) }
  return (rings = s.map((x) => [...x]))
}

/**
 * Plain base layer worn by the mannequin: shorts, and a top for the female figure.
 * edge is positive inside the covered area (mm to its border on the average figure).
 */
const layers = new Map<Figure, { edge: Float32Array; chest: Uint8Array }>()
export function baseLayer(d: BodyData, figure: Figure) {
  const hit = layers.get(figure)
  if (hit) return hit
  const p = d.figures[figure].base, leg = landmark(d, p, 'l-upper-leg'), sh = landmark(d, p, 'l-shoulder'), L = levelsOf(d, figure)
  const edge = new Float32Array(d.vertices), chest = new Uint8Array(d.vertices)
  const waist = p[L.waist * 3 + 1], bust = p[L.chest * 3 + 1]
  const top = figure === 'female' ? sh[1] - 62 : waist - 60
  for (let i = 0; i < d.vertices; i++) {
    const x = Math.abs(p[i * 3]), y = p[i * 3 + 1], z = p[i * 3 + 2]
    const arm = sh[0] + (y > waist ? 18 : 62) - x
    edge[i] = Math.min(top - y, y - (leg[1] - 150), arm)
    chest[i] = figure === 'female' && z > 60 && y > bust - 75 && y < top && x < sh[0] + 10 ? 1 : 0
  }
  const out = { edge, chest }
  layers.set(figure, out)
  return out
}

/**
 * Closes the last gap at chest, waist and hip by widening or narrowing the trunk in smooth bands.
 * Arms are carried along with the shoulders instead of being stretched.
 */
function tighten(d: BodyData, m: Measurements, pos: Float32Array, L: Levels): Float32Array {
  const p = Float32Array.from(pos)
  const S = landmark(d, p, 'l-shoulder')
  for (let pass = 0; pass < 3; pass++) {
    const sites: ('hip'|'waist'|'underbust'|'chest')[]=['hip','waist','chest']
    if (m.measuredUnderbust && p[L.chest*3+1] > bandY(p,L)+35) sites.splice(2,0,'underbust')
    const bands = sites.map((k) => {
      const y = k==='underbust'?bandY(p,L):p[L[k] * 3 + 1]
      const ratio=m[k] / trunk(p, d.triangles, y)
      return { y, k: k==='underbust'?Math.min(1.05,Math.max(.95,ratio)):ratio }
    })
    if (bands.every((b) => Math.abs(b.k - 1) < 0.002)) break
    const hip=bands[0], chest=bands[bands.length-1]
    const knots = [{ y: hip.y - (chest.y - hip.y) * 0.9, k: 1 }, ...bands, { y: S[1] + 15, k: 1 }]
    const scale = (y: number) => {
      if (y <= knots[0].y || y >= knots[knots.length-1].y) return 1
      const i = knots.findIndex((q) => q.y >= y), a = knots[i - 1], b = knots[i], t = (y - a.y) / (b.y - a.y), s = t * t * (3 - 2 * t)
      return a.k + (b.k - a.k) * s
    }
    for (let i = 0; i < p.length / 3; i++) {
      const o = i * 3, k = scale(p[o + 1])
      if (k === 1) continue
      // Beyond the trunk only the trunk's own shift applies, so arms and hands keep their size.
      const edge = S[0] * 1.02, x = p[o], ax = Math.abs(x), inTrunk = Math.min(ax, edge)
      p[o] = Math.sign(x) * (ax + inTrunk * (k - 1))
      if (ax <= edge * 1.15) p[o + 2] *= 1 + (k - 1) * Math.min(1, Math.max(0, (edge * 1.15 - ax) / (edge * 0.15)))
    }
  }
  return p
}

const dot = (a: number[], b: number[]) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s }

function gauss(A: number[][], b: number[]): number[] {
  const n = b.length, M = A.map((r, i) => [...r, b[i]])
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r
    ;[M[c], M[p]] = [M[p], M[c]]
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k] }
  }
  return M.map((r, i) => r[n] / r[i])
}
