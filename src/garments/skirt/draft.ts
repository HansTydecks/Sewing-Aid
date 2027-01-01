import type { Measurements } from '../../body/measurements'
import { add, bezier, bounds, clamp, length, lerp, mul, pt, sub, unit, type Pt } from '../../pattern/geom'
import { cutLine, unfold, type Edge, type Mark, type Notch, type Piece, type PieceId } from '../../pattern/piece'
import { sideCurve } from '../curves'
import type { Check, Draft, Seam } from '../types'
import { isKnit, isPanel, isRound, normaliseSkirt, type SkirtLength, type SkirtOptions } from './options'

/** How a flat panel goes round the body: across its own width, or along arcs round a centre. */
export type Wrap = { kind: 'panel'; from: number } | { kind: 'round'; r: number; angle: number }

export interface SkirtDraft extends Draft {
  base: 'skirt'
  options: SkirtOptions
  shell: Record<string, Edge[]>
  seams: Seam[]
  wrap: Record<string, Wrap>
  /** Button centres on the front, measured down from the waist seam. One more sits on the waistband. */
  buttons: number[]
  buttonhole: number
  /** Extra seams at centre front and back, because the fabric is not wide enough. */
  split: boolean
  /** Distance from centre front to the front edge. */
  overlap: number
  zip: number
  elastic: number
}

/** Hem height as a share of body height, counted from the neck point of the shoulder. */
const DOWN: Record<SkirtLength, number> = { mini: 0.49, knee: 0.595, midi: 0.71, ankle: 0.82 }
/** Width over the hips: a share of the body for knits, millimetres for woven fabric. */
const EASE = { close: { knit: 0, woven: 30, waist: 5 }, regular: { knit: 0.04, woven: 50, waist: 15 }, loose: { knit: 0.1, woven: 90, waist: 25 } }
const ZIPS = [150, 180, 200, 220, 250, 300]

const line = (name: string, a: Pt, b: Pt, sa: number, hem = false): Edge => ({ name, pts: [a, b], sa, hem })
export const mirror = (e: Edge[]): Edge[] => [...e].reverse().map((x) => ({ ...x, pts: [...x.pts].reverse().map((p) => pt(-p.x, p.y)) }))
const rename = (e: Edge[], from: RegExp, to: string) => e.map((x) => ({ ...x, name: x.name.replace(from, to) }))

interface Dart { a: Pt; b: Pt; tip: Pt; peak: Pt }
interface Quarter {
  /** The waist without the dart openings, piece by piece from centre to side. */
  waist: Pt[][]
  darts: Dart[]
  side: Pt[]
  hem: Pt[]
  top: Pt
  bottom: Pt
}

/** Centre to side seam, half of the front or of the back. */
function panelQuarter(o: { width: number; side: number; darts: number[]; lens: number[]; rise: number; dip: number; hipY: number; hemX: number; sideEnd: number; end: number }): Quarter {
  const top = o.width - o.side, sewn = top - o.darts.reduce((s, d) => s + d, 0)
  const level = (u: number) => o.dip - (o.dip + o.rise) * (u / sewn) ** 2
  const n = o.darts.length, waist: Pt[][] = [], darts: Dart[] = []
  let u = 0, x = 0
  for (let i = 0; i <= n; i++) {
    const to = i === n ? sewn : sewn * (n === 1 ? 0.52 : [0.36, 0.69][i])
    waist.push(Array.from({ length: 9 }, (_, k) => { const v = u + ((to - u) * k) / 8; return pt(x + v, level(v)) }))
    u = to
    if (i === n) break
    const w = o.darts[i], a = pt(x + u, level(u)), b = pt(a.x + w, a.y), tip = pt(a.x + w / 2, a.y + o.lens[i])
    // Folded towards the centre, the dart must meet the waist seam: its mouth rises to a small peak.
    darts.push({ a, b, tip, peak: pt(tip.x, a.y - (w / 2) * Math.tan(2 * Math.atan(w / 2 / o.lens[i]))) })
    x += w
  }
  const start = pt(top, level(sewn)), full = sideCurve([start, pt(o.width, o.hipY), pt(o.hemX, o.sideEnd)])
  // Below the hips the seam is no longer than the centre, so that the hem hangs level.
  const side: Pt[] = []
  let run = 0
  for (const q of full) {
    const last = side[side.length - 1]
    if (last && q.y > o.hipY + 1e-6) {
      const l = Math.hypot(q.x - last.x, q.y - last.y), rest = o.sideEnd - o.hipY - run
      if (l >= rest) { side.push(lerp(last, q, rest / l)); break }
      run += l
    }
    side.push(q)
  }
  const a = side[side.length - 1], b = pt(0, o.end), t = unit(sub(a, side[side.length - 2])), k = a.x * 0.4
  const flat = Math.abs(a.y - o.end) < 1 && Math.abs(t.x) < 0.01
  const hem = flat ? [a, b] : bezier(a, add(a, mul(pt(-t.y, t.x), k)), pt(a.x * 0.4, o.end), b, 24)
  return { waist, darts, side, hem, top: pt(0, o.dip), bottom: b }
}

/** The same quarter as a slice of a ring round the waist. */
function roundQuarter(r: number, angle: number, reach: (a: number) => number, corner: boolean): Quarter {
  const at = (a: number, d: number) => pt(Math.sin(a) * d, Math.cos(a) * d), n = 32
  const waist = Array.from({ length: n + 1 }, (_, i) => at((angle * i) / n, r))
  const angles = Array.from({ length: n + 1 }, (_, i) => angle * (1 - i / n))
  const hem = corner ? [at(angle, reach(angle)), at(Math.PI / 4, reach(Math.PI / 4)), at(0, reach(0))] : angles.map((a) => at(a, reach(a)))
  return { waist: [waist], darts: [], side: [at(angle, r), at(angle, reach(angle))], hem, top: pt(0, r), bottom: pt(0, reach(0)) }
}

const waistLength = (q: Quarter) => q.waist.reduce((s, w) => s + length(w), 0)
/** The waist as it is cut, with the dart openings in it. */
const waistCut = (q: Quarter): Pt[] => q.waist.flatMap((w, i) => [...w, ...(q.darts[i] ? [q.darts[i].peak] : [])])

/** fabricWidth decides where a wide piece needs an extra seam. */
export function draftSkirt(m: Measurements, input: SkirtOptions, fabricWidth = 1500): SkirtDraft {
  const o = normaliseSkirt(input), knit = isKnit(o.cloth), sa = o.sa, checks: Check[] = [], ease = EASE[o.fit], firm = o.closing !== 'elastic'
  const fromWaist = (share: number) => m.height * share - 22 - m.backLength
  const hipY = m.hipDepth
  const L = clamp(fromWaist(DOWN[o.lengthTo]) + o.lengthAdj, hipY + 90, fromWaist(0.855) - 20)

  // Nothing may reach up into the hips, whatever the sliders say.
  o.ruffle = Math.min(o.ruffle, L - hipY - 40)
  o.shorter = Math.min(o.shorter, L - o.ruffle - hipY - 40)

  // ---- Width at hips and waist
  const hipWant = m.hip + (o.hipEase ?? (knit ? m.hip * ease.knit : ease.woven)), gives = (o.stretch / 100) * 0.7
  const waistFirm = m.waist + ease.waist
  let hipF = Math.max(hipWant, firm ? waistFirm * 0.98 : m.waist * 1.02)
  // A pull-on skirt goes over the hips, so its top edge is as small as the fabric allows and no smaller.
  // Without darts the side seams do all the shaping. More than 4 cm each would poke out at the hips, so the elastic gathers the rest.
  const waistF = firm ? waistFirm : Math.min(hipF, Math.max(m.waist * 1.02, (m.hip + 20) / (1 + gives), isPanel(o.shape) ? hipF - 160 : 0))
  if (!firm && waistF * (1 + gives) < m.hip + 5) checks.push({ id: 'hipTight', level: 'error', values: { opens: waistF * (1 + gives), hip: m.hip } })
  if (hipF < m.hip - 1 && (m.hip / hipF - 1) * 100 > o.stretch * 0.5) checks.push({ id: 'needsStretch', level: 'error', values: { need: (m.hip / hipF - 1) * 200 } })

  // What fits on folded fabric, and how long a gathered strip can be before it is pieced together.
  const room = fabricWidth / 2 - 4, strips = (girth: number) => 2 * Math.ceil(girth / 4 / (room - sa))
  const pieces: Piece[] = [], shell: Record<string, Edge[]> = {}, seams: Seam[] = [], wrap: Record<string, Wrap> = {}
  const sew = (p1: string, e1: string, p2: string, e2: string, reverse = false) => seams.push({ a: { panel: p1, edge: e1 }, b: { panel: p2, edge: e2, reverse } })
  const ov = o.closing === 'buttons' ? Math.max(15, o.buttonSize / 2 + 8) : 0
  const centreSeam = o.closing === 'zip'
  const zip = centreSeam ? ZIPS.find((z) => z >= hipY * 0.82 + o.bandHeight) ?? 300 : 0
  o.slit = Math.min(o.slit, L - Math.max(hipY, zip - o.bandHeight) - 60 - o.shorter)
  if (o.slit < 40) o.slit = 0
  const edgeSa = (e: number) => Math.max(e, 20)

  let split = false, hemWidth = 0, hipShown = hipF, waistSplit: { front: number[]; back: number[] } = { front: [], back: [] }, above = L
  if (o.shape === 'tiers') {
    // ---- Gathered strips, each longer than the one above
    const k = 1 + o.fullness / 100, n = Math.round(clamp(o.tiers, 2, 4)), parts = Array.from({ length: n }, (_, i) => 1 + i * 0.18), all = parts.reduce((s, p) => s + p, 0)
    let girth = Math.max(waistF, m.hip * 1.04), y = 0
    hipShown = girth
    for (let i = 0; i < n; i++) {
      if (i) girth *= k
      const h = (L * parts[i]) / all, count = strips(girth), w = girth / count / 2, last = i === n - 1, id = `tier${i + 1}` as PieceId
      const edges = (x: number, s: number): Edge[] => [line('top', pt(0, 0), pt(x, 0), s), line('side', pt(x, 0), pt(x, h), s), line(last ? 'hem' : 'low', pt(x, h), pt(0, h), last && s ? o.hemDepth : s, last), line('fold', pt(0, h), pt(0, 0), 0)]
      pieces.push({ id, no: 0, fold: 'fold', edges: edges(w, sa), cut: [{ cloth: 'main', count }], grain: [pt(w * 0.3, h * 0.2), pt(w * 0.3, h * 0.8)], notches: [], marks: [], labelAt: pt(w * 0.62, h * 0.5), gathered: i > 0 || undefined })
      const half: Piece = { ...pieces[pieces.length - 1], edges: edges(girth / 4, 0) }
      for (const s of ['front', 'back']) { shell[s + i] = unfold(half); wrap[s + i] = { kind: 'panel', from: y } }
      for (const s of ['R', 'L']) {
        sew('front' + i, 'side' + s, 'back' + i, 'side' + s)
        // Lower edges run side to centre, upper edges centre to side.
        if (i) for (const p of ['front', 'back']) sew(p + (i - 1), 'low' + s, p + i, 'top' + s, true)
      }
      if (!i) waistSplit = { front: [girth / 4], back: [girth / 4] }
      y += h
    }
    hemWidth = girth
  } else {
    // ---- Front and back
    above = L - o.ruffle
    const quarter = { front: null as unknown as Quarter, back: null as unknown as Quarter }
    if (isPanel(o.shape)) {
      const wantF = hipF + (o.shape === 'aline' ? Math.max(0, o.flare) : Math.min(0, o.flare)), most = waistF + 4 * above * 0.45
      const hemF = Math.max(Math.min(wantF, Math.max(hipF, most)), m.hip * 0.7)
      if (wantF - hemF > 20) checks.push({ id: 'flareCapped', level: 'info', values: { most: hemF - hipF } })
      // An A-line opens from the waist down, a straight skirt only below the hips.
      if (hemF > hipF) hipF = Math.max(hipF, waistF + ((hemF - waistF) * hipY) / above)
      hipShown = hipF
      const H = hipF / 4, D = H - waistF / 4
      let side = D, front = 0, back = 0
      if (firm && D > 8) {
        side = clamp(D * 0.45, 0, 45)
        front = D - side - 5; if (front < 8) front = 0
        back = 2 * (D - side) - front; if (back < 8) { side = D; front = back = 0 }
        // More than two darts of a hand-friendly size cannot be placed, so the side seam takes the rest.
        const over = Math.max(0, front - 76, back - 76)
        side += over; front = Math.max(0, front - over); back = Math.max(0, back - over)
      }
      const split = (w: number) => (w <= 0 ? [] : w <= 36 ? [w] : [w / 2, w / 2])
      const rise = clamp(side * 0.35, 0, 14), dip = firm ? 8 : 5, cap = hipY - 35, sideEnd = above - o.shorter / 2
      const make = (f: boolean) => panelQuarter({
        width: H, side, darts: split(f ? front : back), lens: (f ? [95, 85] : [140, 120]).map((v) => Math.min(v * (m.hipDepth / 200), cap)), rise, dip: f ? 0 : dip, hipY, hemX: hemF / 4, sideEnd, end: f ? above - o.shorter : above,
      })
      quarter.front = make(true); quarter.back = make(false)
      for (const p of ['front', 'back']) wrap[p] = { kind: 'panel', from: 0 }
    } else {
      const part = o.shape === 'half' ? 0.5 : 1, r = waistF / (2 * Math.PI * part), angle = (Math.PI / 2) * part
      const reach = (f: boolean) => (a: number) => o.shape === 'square'
        ? (r + L) / Math.max(Math.sin(a), Math.cos(a))
        : r + L - (o.shorter * (1 + (f ? 1 : -1) * Math.cos((a / angle) * (Math.PI / 2)))) / 2
      quarter.front = roundQuarter(r, angle, reach(true), o.shape === 'square'); quarter.back = roundQuarter(r, angle, reach(false), o.shape === 'square')
      hipShown = 4 * angle * (r + hipY)
      for (const p of ['front', 'back']) wrap[p] = { kind: 'round', r, angle }
    }

    const hemName = o.ruffle ? 'low' : 'hem'
    for (const id of ['front', 'back'] as const) {
      const q = quarter[id], f = id === 'front', open = f ? o.closing === 'buttons' : centreSeam, slitSide = o.slit > 0 && !centreSeam, slitBack = o.slit > 0 && centreSeam && !f
      const sideTop = slitSide ? cutAt(q.side, length(q.side) - o.slit) : [q.side, null]
      const sides = (s: number): Edge[] => [{ name: 'side', pts: sideTop[0]!, sa: s }, ...(sideTop[1] ? [{ name: 'slit', pts: sideTop[1], sa: s && edgeSa(s) }] : [])]
      const hem = (s: number): Edge => ({ name: hemName, pts: q.hem, sa: o.ruffle || !s ? s : o.hemDepth, hem: !o.ruffle && !!s })
      const mid = pt(0, q.bottom.y - o.slit)
      const grainY = [q.top.y + (q.bottom.y - q.top.y) * 0.3, q.top.y + (q.bottom.y - q.top.y) * 0.62], wide = q.side[Math.floor(q.side.length / 2)].x
      const marks: Mark[] = q.darts.map((d) => ({ kind: 'dart', a: d.a, tip: d.tip, b: d.b })), notches: Notch[] = []
      if (isPanel(o.shape)) notches.push({ edge: 'side', at: lengthTo(q.side, hipY), double: !f })
      else notches.push({ edge: 'side', at: 120, double: !f })
      const piece: Piece = {
        id, no: 0, edges: [], cut: [{ cloth: 'main', count: 1 }], notches, marks,
        grain: [pt(Math.min(60, wide * 0.3), grainY[0]), pt(Math.min(60, wide * 0.3), grainY[1])], labelAt: pt(wide * 0.56, q.top.y + (q.bottom.y - q.top.y) * 0.46),
      }
      const waist: Edge = { name: 'waist', pts: waistCut(q), sa }
      if (open && f) {
        // The front edge is folded back behind itself and stiffened: it carries the buttons.
        // Beyond the fold lie the facing and 1 cm to turn under.
        const out = ov, back = 3 * ov + 10, a = q.top, b = q.bottom
        piece.edges = [{ ...waist, pts: [pt(-back, a.y), ...waist.pts] }, ...sides(sa), { ...hem(sa), pts: [...q.hem, pt(-back, b.y)] }, line('edge', pt(-back, b.y), pt(-back, a.y), 0)]
        piece.cut = [{ cloth: 'main', count: 2, pair: true }]
        marks.push({ kind: 'line', from: pt(-out, a.y), to: pt(-out, b.y), label: 'foldLine' }, { kind: 'line', from: pt(0, a.y), to: pt(0, b.y), label: 'centre' })
      } else if (open) {
        piece.edges = [waist, ...sides(sa), hem(sa), ...(slitBack ? [line('slit', q.bottom, mid, edgeSa(sa))] : []), line('centre', slitBack ? mid : q.bottom, q.top, edgeSa(sa))]
        piece.cut = [{ cloth: 'main', count: 2, pair: true }]
        notches.push({ edge: 'centre', at: length([slitBack ? mid : q.bottom, q.top]) - (zip - o.bandHeight), note: 'zip' })
      } else {
        piece.fold = 'fold'
        piece.edges = [waist, ...sides(sa), hem(sa), line('fold', q.bottom, q.top, 0)]
        // Too wide for folded fabric: cut as two mirrored halves with a seam down the middle.
        if (bounds(cutLine(piece)).x1 > room) {
          delete piece.fold
          piece.edges = [waist, ...sides(sa), hem(sa), line('centre', q.bottom, q.top, sa)]
          piece.cut = [{ cloth: 'main', count: 2, pair: true }]
          split = true
        }
      }
      pieces.push(piece)

      // The same surface for the fitting, with the darts cut out.
      const half: Edge[] = [
        ...q.waist.flatMap((w, i): Edge[] => [{ name: 'waist' + i, pts: w, sa: 0 }, ...(q.darts[i] ? [line(`dart${i}a`, q.darts[i].a, q.darts[i].tip, 0), line(`dart${i}b`, q.darts[i].tip, q.darts[i].b, 0)] : [])]),
        ...sides(0), hem(0),
      ]
      if (centreSeam && !f) {
        const edges = [...half, ...(slitBack ? [line('slit', q.bottom, mid, 0)] : []), line('centre', slitBack ? mid : q.bottom, q.top, 0)].map((e) => ({ ...e, name: e.name + 'R' }))
        shell.backR = edges; shell.backL = rename(mirror(edges), /R$/, 'L')
        wrap.backR = wrap.backL = wrap.back
        delete wrap.back
        sew('backR', 'centreR', 'backL', 'centreL', true)
      } else shell[id] = unfold({ ...piece, fold: 'fold', edges: [...half, line('fold', q.bottom, q.top, 0)] })
      const panel = (s: string) => (centreSeam && !f ? 'back' + s : id)
      for (const s of ['R', 'L']) q.darts.forEach((_, i) => sew(panel(s), `dart${i}a${s}`, panel(s), `dart${i}b${s}`, true))
      waistSplit[id] = q.waist.map(length)
    }
    const panel = (p: string, s: string) => (centreSeam && p === 'back' ? 'back' + s : p)
    for (const s of ['R', 'L']) sew('front', 'side' + s, panel('back', s), 'side' + s)
    hemWidth = 2 * (length(quarter.front.hem) + length(quarter.back.hem))

    if (o.ruffle) {
      const k = 1 + o.fullness / 100, girth = hemWidth * k, count = strips(girth), w = girth / count / 2, h = o.ruffle
      const edges = (x: number, s: number): Edge[] => [line('top', pt(0, 0), pt(x, 0), s), line('side', pt(x, 0), pt(x, h), s), line('hem', pt(x, h), pt(0, h), s ? o.hemDepth : 0, !!s), line('fold', pt(0, h), pt(0, 0), 0)]
      const piece: Piece = { id: 'ruffle', no: 0, fold: 'fold', edges: edges(w, sa), cut: [{ cloth: 'main', count }], grain: [pt(w * 0.3, h * 0.15), pt(w * 0.3, h * 0.85)], notches: [], marks: [], labelAt: pt(w * 0.62, h * 0.5), gathered: true }
      pieces.push(piece)
      for (const p of ['front', 'back'] as const) {
        // One shorter at the front hangs higher there; the strip simply follows the edge.
        shell['ruffle' + p] = unfold({ ...piece, edges: edges(length(quarter[p].hem) * k, 0) })
        wrap['ruffle' + p] = { kind: 'panel', from: above }
        for (const s of ['R', 'L']) sew(panel(p, s), 'low' + s, 'ruffle' + p, 'top' + s, true)
      }
      for (const s of ['R', 'L']) sew('rufflefront', 'side' + s, 'ruffleback', 'side' + s)
      hemWidth = girth
    }
  }

  // ---- Waistband, folded over lengthwise
  const top = 2 * (sum(waistSplit.front) + sum(waistSplit.back)), bh = o.bandHeight, half = top / 2, F = sum(waistSplit.front), B = sum(waistSplit.back)
  const len = half + ov, first = o.closing === 'buttons' ? B : F
  pieces.push({
    id: 'band', no: 0, fold: 'fold',
    edges: [line('inner', pt(0, 0), pt(len, 0), sa), line('end', pt(len, 0), pt(len, 2 * bh), centreSeam ? edgeSa(sa) : sa), line('outer', pt(len, 2 * bh), pt(0, 2 * bh), sa), line('fold', pt(0, 2 * bh), pt(0, 0), 0)],
    cut: [{ cloth: 'main', count: 1 }, ...(firm ? [{ cloth: 'interfacing' as const, count: 1 }] : [])],
    grain: [pt(len * 0.3, 6), pt(len * 0.3, 2 * bh - 6)],
    notches: [{ edge: 'inner', at: first }, ...(ov ? [{ edge: 'inner', at: half }] : [])],
    marks: [{ kind: 'line', from: pt(0, bh), to: pt(len, bh), label: 'foldLine' }], labelAt: pt(len * 0.62, bh * 1.5),
  })
  const bandPiece = pieces[pieces.length - 1]
  if (bounds(cutLine(bandPiece)).x1 > room) {
    delete bandPiece.fold
    bandPiece.edges[3] = line('centre', pt(0, 2 * bh), pt(0, 0), sa)
    bandPiece.cut = bandPiece.cut.map((c) => ({ ...c, count: 2, pair: true }))
  }
  // Worn, an elastic waistband is as long as the waist, and the skirt is gathered onto it.
  const worn = firm ? 1 : Math.min(1, (m.waist * 0.99) / top)
  const segs = [...waistSplit.front.map((l, i) => ({ n: 'f' + i, l })), ...waistSplit.back.map((l, i) => ({ n: 'b' + i, l })).reverse()]
  let x = 0
  const bandHalf: Edge[] = segs.map(({ n, l }) => { const a = x; x += l * worn; return line(n + 'R', pt(a, 0), pt(x, 0), 0) })
  bandHalf.push(line('endR', pt(x, 0), pt(x, -bh), 0), line('openR', pt(x, -bh), pt(0, -bh), 0))
  shell.band = [...bandHalf, ...rename(mirror(bandHalf), /R$/, 'L')]
  for (const s of ['R', 'L']) {
    const tier = o.shape === 'tiers'
    waistSplit.front.forEach((_, i) => sew(tier ? 'front0' : 'front', (tier ? 'top' : 'waist' + i) + s, 'band', 'f' + i + s))
    waistSplit.back.forEach((_, i) => sew(tier ? 'back0' : centreSeam ? 'back' + s : 'back', (tier ? 'top' : 'waist' + i) + s, 'band', 'b' + i + s, true))
  }
  sew('band', 'endR', 'band', 'endL', true)

  // ---- Buttons down the front; the first one on the waistband is always there
  const buttonhole = o.buttonSize + 3
  let buttons: number[] = []
  if (o.closing === 'buttons') {
    const firstAt = Math.max(45, o.buttonSize * 1.5), last = L - Math.max(90, L * 0.16), n = Math.max(0, Math.round(o.buttonCount) - 1)
    const gap = o.buttonGap ?? (n > 1 ? (last - firstAt) / (n - 1) : 0), min = o.buttonSize + 8
    buttons = Array.from({ length: n }, (_, i) => firstAt + i * gap)
    const end = L - o.hemDepth - o.buttonSize / 2 - 5
    if (n > 1 && gap < min) checks.push({ id: 'buttonsTooClose', level: 'error', values: { min } })
    else if (n && buttons[n - 1] > end) checks.push({ id: 'frontTooShort', level: 'error', values: { fits_n: 2 + Math.floor((end - firstAt) / Math.max(gap, 1)) } })
    else if (n && gap > 140 && o.buttonGap === null) checks.push({ id: 'buttonsFar', level: 'info', values: { gap } })
    const p = pieces.find((q) => q.id === 'front')!, band = pieces.find((q) => q.id === 'band')!
    for (const y of buttons) p.marks.push({ kind: 'buttonhole', at: pt(0, y), len: buttonhole, vertical: true }, { kind: 'button', at: pt(0, y), d: o.buttonSize })
    band.marks.push({ kind: 'button', at: pt(half, bh / 2), d: Math.min(o.buttonSize, bh - 8) }, { kind: 'buttonhole', at: pt(half, bh / 2), len: Math.min(buttonhole, 2 * ov - 8), vertical: false })
    if (o.buttonSize > bh - 10) checks.push({ id: 'bandNarrow', level: 'warn', values: { min: o.buttonSize + 10 } })
  }

  // ---- Checks in terms of the wearer
  const over = Math.max(...pieces.map((p) => { const b = bounds(cutLine(p)); return p.fold ? b.x1 - room : b.x1 - b.x0 - (fabricWidth - 10) }))
  if (over > 0) checks.push({ id: 'tooWide', level: 'error', values: { max: Math.max(0, L - over / (o.shape === 'half' ? 0.7 : 1)), width: fabricWidth } })
  if (firm && knit) checks.push({ id: 'knitFirm', level: 'info' })
  const step = 620 + Math.max(0, (L + 22 + m.backLength) / m.height - 0.45) * 1700, stride = hemWidth * (1 + (knit ? o.stretch / 200 : 0)) + 2 * o.slit
  if (o.closing !== 'buttons' && L > fromWaist(0.53) && stride < step) checks.push({ id: 'skirtNarrow', level: 'warn', values: { need: step - stride, slit: Math.ceil((step - stride) / 20) * 10 } })

  const elastic = firm ? 0 : Math.round((m.waist * 0.93) / 5) * 5
  pieces.forEach((p, i) => { p.no = i + 1 })
  return {
    base: 'skirt', pieces, checks, options: o, shell, seams, wrap, split, buttons, buttonhole, overlap: ov, zip, elastic,
    finished: { waist: firm ? waistF : m.waist, hip: hipShown, length: L, hemWidth, hipY, top, above, waistRadius: isRound(o.shape) ? waistF / (2 * Math.PI * (o.shape === 'half' ? 0.5 : 1)) : 0 },
  }
}

const sum = (a: number[]) => a.reduce((s, v) => s + v, 0)

/** Splits a line at a distance from its start. */
function cutAt(pts: Pt[], d: number): [Pt[], Pt[]] {
  let run = 0
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
    if (run + l > d) { const q = lerp(pts[i - 1], pts[i], (d - run) / l); return [[...pts.slice(0, i), q], [q, ...pts.slice(i)]] }
    run += l
  }
  return [pts, pts.slice(-2)]
}
/** Distance along a line that runs downwards until it reaches a level. */
function lengthTo(pts: Pt[], y: number): number {
  let run = 0
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], l = Math.hypot(b.x - a.x, b.y - a.y)
    if (b.y >= y) return run + l * clamp((y - a.y) / (b.y - a.y || 1), 0, 1)
    run += l
  }
  return run
}
export { waistLength }
