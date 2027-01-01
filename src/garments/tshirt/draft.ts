import type { Measurements } from '../../body/measurements'
import { add, bezier, bisect, clamp, join, length, lerp, mul, pt, sub, unit, type Pt } from '../../pattern/geom'
import { unfold, type Edge, type Mark, type Piece } from '../../pattern/piece'
import type { Check, Draft, Seam } from '../types'
import { normalise, type Fit, type TshirtOptions } from './options'

const FIT: Record<Fit, { chest: number; waist: number; hip: number; arm: number; depth: number; shoulder: number; length: number; cap: number }> = {
  close: { chest: 0, waist: 0.02, hip: 0, arm: 0.08, depth: 8, shoulder: -4, length: 0, cap: 0.72 },
  regular: { chest: 0.08, waist: 0.1, hip: 0.05, arm: 0.2, depth: 22, shoulder: 5, length: 0, cap: 0.64 },
  loose: { chest: 0.18, waist: 0.24, hip: 0.13, arm: 0.36, depth: 50, shoulder: 30, length: 30, cap: 0.5 },
}
const SLEEVE = { none: 0, short: 0.33, elbow: 0.52, threeQuarter: 0.76, long: 1 }
/** The sleeve cap is this much longer than the armhole; knits need very little. */
export const CAP_EASE = 0.01
const NAPE = 22
/** Finished length from the neck point, as a share of body height. */
const DOWN = { thigh: 0.47, knee: 0.59, calf: 0.73, ankle: 0.82 }

export interface TshirtDraft extends Draft {
  options: TshirtOptions
  /** Finished surfaces for the 3D fitting: whole panels without allowances, in the same coordinates as the pattern. */
  shell: Record<string, Edge[]>
  seams: Seam[]
  /** Button centres measured down from the neckline at centre front. */
  buttons: number[]
  buttonhole: number
  neckSeam: number
  collarShell: Edge[] | null
  shoulderY: number
}

const line = (name: string, a: Pt, b: Pt, sa: number, hem = false): Edge => ({ name, pts: [a, b], sa, hem })

/** Smooth side seam through (y, x) knots without overshooting between them. */
function sideCurve(knots: Pt[]): Pt[] {
  const n = knots.length
  const d = knots.slice(1).map((k, i) => (k.x - knots[i].x) / (k.y - knots[i].y))
  const m = knots.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])))
  return join(...knots.slice(1).map((b, i) => {
    const a = knots[i], h = (b.y - a.y) / 3
    return bezier(a, pt(a.x + m[i] * h, a.y + h), pt(b.x - m[i + 1] * h, b.y - h), b, 16)
  }))
}

const capCurve = (w: number, h: number, front: boolean): Pt[] =>
  bezier(pt(0, 0), pt(w * (front ? 0.46 : 0.52), 0), pt(w * (front ? 0.44 : 0.52), h), pt(w, h), 40)

/** Finds the cap that is exactly as long as the armhole it is sewn into. */
function solveCap(front: number, back: number, width: number, depth: number, highest: number) {
  const half = (len: number, h: number, f: boolean) => bisect((w) => length(capCurve(w, h, f)) - len, 20, len)
  const at = (h: number) => ({ h, wf: half(front, h, true), wb: half(back, h, false) })
  const h = bisect((x) => { const c = at(x); return width - c.wf - c.wb }, depth * 0.28, depth * highest)
  return at(h)
}

export function draftTshirt(m: Measurements, input: TshirtOptions): TshirtDraft {
  const o = normalise(input)
  const fit = FIT[o.fit]
  const male = m.figure === 'male'
  const checks: Check[] = []
  const sa = o.sa

  // ---- Key widths and levels. y = 0 is the neck point of the shoulder.
  const chestF = m.chest + (o.chestEase ?? m.chest * fit.chest)
  const ease = o.chestEase === null ? 0 : o.chestEase - m.chest * fit.chest
  const waistMin = m.waist * (1 + Math.min(fit.waist, Math.max(0.02, fit.chest))) + ease * 0.7
  // Over a full belly the shirt hangs down almost straight instead of curving back in.
  const hipF = Math.max(m.hip * (1 + fit.hip) + ease * 0.7, waistMin * 0.97)
  const waistY = NAPE + m.backLength
  const hipY = waistY + m.height * 0.118
  const standard = o.lengthTo === 'crop' ? waistY + 15 : o.lengthTo === 'hip' ? hipY + (male ? 20 : 0) + fit.length : m.height * DOWN[o.lengthTo]
  const ribbed = o.hemStyle === 'rib', ribH = ribbed ? o.hemRib : 0
  // Never longer than the floor. The panel ends where the ribbing starts.
  const hemY = clamp(standard + o.lengthAdj, waistY - 60, m.height * 0.855 - 10), endY = Math.max(waistY - 90, hemY - ribH)
  const waistFollow = Math.max(waistMin, Math.min(chestF, hipF) * 0.82)

  // A fuller bust needs more of the width in front.
  const shift = clamp((m.chest - m.highBust) * 0.1, 0, 14)

  const neckHalf = m.neck / 5 - 3
  const standing = o.neckline === 'high' || o.neckline === 'roll', bare = o.sleeve === 'none'
  const band = o.collar || standing ? 0 : o.bandWidth
  const style = { crew: [0, 0], scoop: [25, 60], v: [10, 90], high: [9, 14], roll: [9, 14] }[o.neckline]
  const slope = Math.tan((((male ? 20 : 19) - (o.fit === 'loose' ? 2 : 0)) * Math.PI) / 180)
  const widest = m.shoulder / 2 + fit.shoulder, along = 1 / Math.hypot(1, slope)
  const neckX = clamp(neckHalf + 5 + band * 0.9 + style[0] + o.neckWidthAdj, neckHalf, widest - (bare ? Math.min(o.strap * along, widest - neckHalf) : 30))
  const shX = bare ? Math.min(widest, neckX + o.strap * along) : widest
  const shoulder = pt(shX, (shX - neckHalf) * slope)
  const neckP = pt(neckX, (neckX - neckHalf) * slope)
  const neckFront = clamp(neckHalf + 12 + band + style[1] + o.neckDepthAdj, neckP.y + 35, waistY - 120)
  const neckBack = Math.max(NAPE + band * 0.5 + style[1] * 0.12, neckP.y + 6)

  // ---- Armhole and sleeve are solved together: the armhole drops until the sleeve fits round the arm.
  const scye = NAPE + m.highBust / 10 + (male ? 120 : 105) + (m.height - 1700) * 0.03
  // A straight side seam runs directly from chest to hips; a shaped one bends in towards the waist.
  const waistStraight = chestF + (hipF - chestF) * clamp((waistY - scye - fit.depth) / (hipY - scye - fit.depth), 0, 1)
  const waistF = Math.max(waistMin, waistStraight + Math.min(0, waistFollow - waistStraight) * o.waistShape)
  const armWanted = m.upperArm * (1 + fit.arm)
  const armMin = m.upperArm * (1 + Math.max(0, fit.arm - 0.1))
  const half = (front: boolean) => chestF / 4 + (front ? shift : -shift)
  const armholeLine = (front: boolean, depth: number): Pt[] => {
    const u = pt(half(front), depth)
    const p = pt(Math.min(shX - (bare ? (front ? 8 : 4) : front ? 20 : 13), u.x - 20), shoulder.y + (depth - shoulder.y) * 0.55)
    const down = unit(pt(-(shoulder.y - neckP.y), shX - neckX))
    const k = (p.y - shoulder.y) * 0.4
    return join(
      bezier(shoulder, add(shoulder, mul(down, k)), pt(p.x, p.y - k), p, 20),
      bezier(p, pt(p.x, p.y + (depth - p.y) * 0.62), pt(u.x - (u.x - p.x) * 0.62, depth), u, 24),
    )
  }
  // Without sleeves the armhole sits closer under the arm; the band on its edge fills part of it again.
  const armBand = o.collar || standing ? 15 : Math.min(30, o.bandWidth)
  const underarm = scye - 6 - Math.max(0, m.highBust - 880) * 0.09
  let depth = bare ? clamp(underarm + Math.min(fit.depth, 26) * 0.5 + armBand + o.armholeAdj, shoulder.y + 110, waistY - 70) : scye + fit.depth
  let af = armholeLine(true, depth), ab = armholeLine(false, depth)
  const capFor = () => solveCap(length(af) * (1 + CAP_EASE), length(ab) * (1 + CAP_EASE), armWanted, depth - shoulder.y, fit.cap)
  let cap = bare ? { h: 0, wf: 0, wb: 0 } : capFor()
  while (!bare && cap.wf + cap.wb < armMin && depth < waistY - 70) {
    depth += 4
    af = armholeLine(true, depth); ab = armholeLine(false, depth); cap = capFor()
  }
  // The finished opening must leave room round the top of the arm.
  while (bare && length(af) + length(ab) < m.upperArm * 1.16 + 2 * armBand && depth < waistY - 70) { depth += 4; af = armholeLine(true, depth); ab = armholeLine(false, depth) }
  const arm = cap.wf + cap.wb
  if (!bare && depth > scye + fit.depth + 30) checks.push({ id: 'armholeLowered', level: 'info', values: { by: depth - scye - fit.depth } })

  // ---- Front and back
  // Extra hem width opens from the waist, and a side seam can only lean so far before it hangs as a flag.
  const drop = endY - waistY, below = endY > hipY + 1
  const most = waistF + 4 * drop * 0.42, wantF = hipF + (below ? o.flare : 0), hemF = Math.max(hipF, Math.min(wantF, most))
  if (wantF - hemF > 20) checks.push({ id: 'flareCapped', level: 'info', values: { most: hemF - hipF } })
  const hipOpen = o.flare > 0 && below ? Math.max(hipF, waistF + ((hemF - waistF) * (hipY - waistY)) / drop) : hipF
  const sideKnots = (d: number) => sideCurve([pt(chestF / 4 + d, depth), pt(waistF / 4 + d, waistY), pt(hipOpen / 4 + d, hipY), ...(below ? [pt(hemF / 4 + d, endY)] : [])])
  const widthAt = (y: number) => {
    const s = sideKnots(0), i = s.findIndex((q) => q.y >= y - 1e-6)
    if (i <= 0) return s[i === 0 ? 0 : s.length - 1].x
    return lerp(s[i - 1], s[i], (y - s[i - 1].y) / (s[i].y - s[i - 1].y)).x
  }
  /** Down to the hem. Below the waist the seam is no longer than centre front, so the hem hangs level. */
  const sideLine = (front: boolean): Pt[] => {
    const d = front ? shift : -shift, full = sideKnots(d)
    if (!below || o.flare <= 0) return [...full.filter((q) => q.y < endY - 0.5), pt(widthAt(endY) + d, endY)]
    const out: Pt[] = []
    let run = 0
    for (const q of full) {
      const last = out[out.length - 1]
      if (last && q.y > waistY + 1e-6) {
        const l = Math.hypot(q.x - last.x, q.y - last.y)
        if (run + l >= drop) return [...out, lerp(last, q, (drop - run) / l)]
        run += l
      }
      out.push(q)
    }
    return out
  }
  /** From the side seam to the fold, leaving the seam at a right angle. */
  const bottomLine = (side: Pt[]): Pt[] => {
    const a = side[side.length - 1], b = pt(0, endY)
    if (endY - a.y < 1) return [a, b]
    const t = unit(sub(a, side[side.length - 2])), k = a.x * 0.4
    return bezier(a, add(a, mul(pt(-t.y, t.x), k)), pt(a.x * 0.4, endY), b, 24)
  }
  const neckLine = (front: boolean): Pt[] => {
    const d = front ? neckFront : neckBack
    const c = pt(0, d), h = d - neckP.y
    const perp = unit(pt(-(shoulder.y - neckP.y), shX - neckX))
    if (front && o.neckline === 'v') return bezier(c, lerp(c, neckP, 0.33), add(lerp(c, neckP, 0.7), pt(-4, 4)), neckP, 32)
    return bezier(c, pt(neckX * (front ? 0.58 : 0.66), d), add(neckP, mul(perp, h * (front ? 0.52 : 0.45))), neckP, 32)
  }
  const nf = neckLine(true), nb = neckLine(false)
  const bodyEdges = (front: boolean): Edge[] => {
    const neck = front ? nf : nb, hole = front ? af : ab, side = sideLine(front)
    const bottom = bottomLine(side)
    return [
      { name: 'neckline', pts: neck, sa },
      line('shoulder', neckP, shoulder, sa),
      { name: 'armhole', pts: hole, sa },
      { name: 'side', pts: side, sa },
      ribbed ? { name: 'rib', pts: bottom, sa } : { name: 'hem', pts: bottom, sa: o.hemDepth, hem: true },
      line('fold', pt(0, endY), neck[0], 0),
    ]
  }

  const waistNotch = waistY - depth
  const bodyPiece = (front: boolean): Piece => ({
    id: front ? 'front' : 'back', no: front ? 1 : 2, edges: bodyEdges(front), fold: 'fold',
    cut: [{ cloth: 'main', count: 1 }],
    grain: [pt(half(front) * 0.3, depth + 20), pt(half(front) * 0.3, Math.min(endY - 40, depth + 260))],
    notches: [
      { edge: 'armhole', at: length(front ? af : ab) * 0.55, double: !front },
      ...(waistY < endY - 40 ? [{ edge: 'side', at: waistNotch }] : []),
    ],
    marks: [], labelAt: pt(half(front) * 0.58, (depth + Math.min(waistY, endY)) / 2),
  })
  const front = bodyPiece(true), back = bodyPiece(false)
  const shell: Record<string, Edge[]> = { front: unfold(front), back: unfold(back) }

  const mirrorPanel = (e: Edge[]): Edge[] => [...e].reverse().map((x) => ({ ...x, pts: [...x.pts].reverse().map((q) => pt(-q.x, q.y)) }))
  const pieces: Piece[] = [front, back]
  const seams: Seam[] = []
  const sew = (pa: string, ea: string, pb: string, eb: string, reverse = false) =>
    seams.push({ a: { panel: pa, edge: ea }, b: { panel: pb, edge: eb, reverse } })
  const ribCloth = o.bandCloth === 'rib' ? 'rib' as const : 'main' as const
  /** A strip that is folded lengthwise: w wide when finished, len long between its end seams. */
  const strip = (id: 'armband' | 'cuff', len: number, w: number, at: number[]): Piece => ({
    id, no: 0,
    edges: [line('inner', pt(0, 0), pt(len, 0), sa), line('end', pt(len, 0), pt(len, 2 * w), sa), line('outer', pt(len, 2 * w), pt(0, 2 * w), sa), line('start', pt(0, 2 * w), pt(0, 0), sa)],
    cut: [{ cloth: ribCloth, count: 2 }], grain: [pt(len * 0.12, 4), pt(len * 0.12, 2 * w - 4)],
    notches: at.flatMap((x) => [{ edge: 'inner', at: x }, { edge: 'outer', at: len - x }]),
    marks: [{ kind: 'line', from: pt(0, w), to: pt(len, w), label: 'foldLine' }], labelAt: pt(len * 0.58, w * 1.5),
  })
  for (const s of ['R', 'L']) {
    sew('front', 'shoulder' + s, 'back', 'shoulder' + s)
    sew('front', 'side' + s, 'back', 'side' + s)
  }

  let sleeveLen = 0, cuff = 0
  if (!bare) {
    // ---- Sleeve. Front of the sleeve is on the right.
    const capF = capCurve(cap.wf, cap.h, true)
    const capB = capCurve(cap.wb, cap.h, false).map((q) => pt(-q.x, q.y)).reverse()
    const cuffed = o.cuffStyle === 'rib', cuffH = cuffed ? o.cuffRib : 0
    const wanted = Math.max(m.armLength * SLEEVE[o.sleeve] - (shX - m.shoulder / 2), cap.h + 50) + o.sleeveAdj
    sleeveLen = Math.max(cap.h + 30 + cuffH, wanted)
    if (wanted < cap.h + 30 + cuffH) checks.push({ id: 'sleeveMin', level: 'info', values: { length: sleeveLen } })
    const bottom = sleeveLen - cuffH
    const down = clamp((sleeveLen - cap.h) / Math.max(1, m.armLength - cap.h), 0, 1)
    const armThere = m.upperArm + (m.wrist - m.upperArm) * down
    // A ribbed cuff gathers a slightly wider sleeve.
    const width = clamp(armThere * (1 + fit.arm * (1 - 0.3 * down)) + (cuffed ? 34 : 12) * down, arm * 0.5, arm * 0.97)
    const centre = (cap.wf - cap.wb) / 2
    const hemL = pt(centre - width / 2, bottom), hemR = pt(centre + width / 2, bottom)
    const sleeve: Piece = {
      id: 'sleeve', no: 3,
      edges: [
        { name: 'capBack', pts: capB, sa },
        { name: 'capFront', pts: capF, sa },
        line('underFront', pt(cap.wf, cap.h), hemR, sa),
        cuffed ? line('rib', hemR, hemL, sa) : line('hem', hemR, hemL, o.hemDepth, true),
        line('underBack', hemL, pt(-cap.wb, cap.h), sa),
      ],
      cut: [{ cloth: 'main', count: 2, pair: true }],
      // Beside the label, in the lower half of the sleeve where there is room.
      grain: [pt(centre - width * 0.34, Math.min(cap.h * 0.9, bottom - 70)), pt(centre - width * 0.34, bottom - 12)],
      notches: [
        { edge: 'capFront', at: 0 },
        { edge: 'capFront', at: length(af) * 0.55 * (1 + CAP_EASE) },
        { edge: 'capBack', at: length(capB) - length(ab) * 0.55 * (1 + CAP_EASE), double: true },
      ],
      marks: [], labelAt: pt(centre * 0.5 + 10, cap.h * 0.72),
    }
    shell.sleeveR = sleeve.edges
    shell.sleeveL = mirrorPanel(sleeve.edges)
    pieces.push(sleeve)
    for (const s of ['R', 'L']) {
      // Armhole edges run shoulder to underarm on the right half, as capFront does; capBack runs the other way.
      sew('front', 'armhole' + s, 'sleeve' + s, 'capFront')
      sew('back', 'armhole' + s, 'sleeve' + s, 'capBack', true)
      sew('sleeve' + s, 'underFront', 'sleeve' + s, 'underBack', true)
    }
    cuff = width
    if (cuffed) {
      cuff = Math.min(width * 0.95, Math.max(armThere * 1.02, width * 0.72))
      pieces.push(strip('cuff', cuff, cuffH, []))
      const tube = [line('join', pt(0, 0), pt(cuff, 0), 0), line('end', pt(cuff, 0), pt(cuff, cuffH), 0), line('open', pt(cuff, cuffH), pt(0, cuffH), 0), line('start', pt(0, cuffH), pt(0, 0), 0)]
      shell.cuffR = tube
      shell.cuffL = mirrorPanel(tube)
      for (const s of ['R', 'L']) { sew('sleeve' + s, 'rib', 'cuff' + s, 'join'); sew('cuff' + s, 'start', 'cuff' + s, 'end', true) }
    }
  } else {
    // ---- Band round the armhole, starting and ending at the side seam
    const ratio = ribCloth === 'rib' ? 0.88 : 0.95, f = length(af) * ratio, b = length(ab) * ratio
    pieces.push(strip('armband', f + b, armBand, [f]))
    const tube = [line('front', pt(0, 0), pt(f, 0), 0), line('back', pt(f, 0), pt(f + b, 0), 0), line('end', pt(f + b, 0), pt(f + b, -armBand), 0), line('open', pt(f + b, -armBand), pt(0, -armBand), 0), line('start', pt(0, -armBand), pt(0, 0), 0)]
    shell.armbandR = tube
    shell.armbandL = mirrorPanel(tube)
    for (const s of ['R', 'L']) {
      sew('front', 'armhole' + s, 'armband' + s, 'front', true)
      sew('back', 'armhole' + s, 'armband' + s, 'back')
      sew('armband' + s, 'start', 'armband' + s, 'end', true)
    }
  }

  // ---- Ribbing at the bottom: a ring, half of it on the fold at centre front
  const around = (p: Piece) => length(p.edges.find((e) => e.name === (ribbed ? 'rib' : 'hem'))!.pts)
  let hemWidth = 2 * (around(front) + around(back))
  if (ribbed) {
    const bodyThere = m.waist + (m.hip - m.waist) * clamp((hemY - waistY) / (hipY - waistY), 0, 1)
    const ring = Math.min(hemWidth * 0.95, Math.max(bodyThere * 0.95, hemWidth * 0.8)), k = ring / hemWidth
    const f = around(front) * k, L = ring / 2
    pieces.push({
      id: 'waistband', no: 0, fold: 'fold',
      edges: [line('inner', pt(0, 0), pt(L, 0), sa), line('backSeam', pt(L, 0), pt(L, 2 * ribH), sa), line('outer', pt(L, 2 * ribH), pt(0, 2 * ribH), sa), line('fold', pt(0, 2 * ribH), pt(0, 0), 0)],
      cut: [{ cloth: ribCloth, count: 1 }], grain: [pt(L * 0.3, 6), pt(L * 0.3, 2 * ribH - 6)],
      notches: [{ edge: 'inner', at: f }, { edge: 'outer', at: L - f }],
      marks: [{ kind: 'line', from: pt(0, ribH), to: pt(L, ribH), label: 'foldLine' }], labelAt: pt(L * 0.62, ribH * 1.5),
    })
    const half: Edge[] = [line('frontR', pt(0, 0), pt(f, 0), 0), line('backR', pt(f, 0), pt(L, 0), 0), line('endR', pt(L, 0), pt(L, ribH), 0), line('openR', pt(L, ribH), pt(0, ribH), 0)]
    shell.waistband = [...half, ...mirrorPanel(half).map((e) => ({ ...e, name: e.name.replace(/R$/, 'L') }))]
    // Hems run side to centre. The ring starts at centre front, so its front part runs the other way.
    for (const s of ['R', 'L']) { sew('front', 'rib' + s, 'waistband', 'front' + s, true); sew('back', 'rib' + s, 'waistband', 'back' + s) }
    sew('waistband', 'endR', 'waistband', 'endL', true)
    hemWidth = ring
  }

  const lf = length(nf), lb = length(nb)
  const neckSeam = 2 * (lf + lb)
  const pw = o.placketWidth

  // ---- Neckband
  const bandStretch = o.bandCloth === 'rib' ? Math.max(60, o.stretch) : o.stretch
  let opening = neckSeam * (1 + o.stretch / 100)
  const seamOpens = neckSeam * (1 + (o.stretch * 1.6) / 100) // a curved edge runs partly across the bias and gives more
  let bandHalf = 0
  if (!o.collar) {
    const ratio = standing ? (o.bandCloth === 'rib' ? 0.92 : 0.98) : o.placket ? 0.95 : o.neckline === 'v' ? 0.93 : o.bandCloth === 'rib' ? 0.85 : 1 - Math.min(0.12, o.stretch / 250)
    const openFront = o.neckline === 'v' || o.placket
    const [first, second] = openFront ? [lb * ratio, lf * ratio] : [lf * ratio, lb * ratio]
    bandHalf = first + second
    // A roll collar is twice as tall, because it is folded down over itself.
    const shown = o.bandWidth, w = o.neckline === 'roll' ? 2 * shown : shown
    const theta = o.neckline === 'v' ? Math.atan2(neckP.x, neckFront - neckP.y) : Math.PI / 2
    const nip = o.neckline === 'v' ? w / Math.tan(theta) : 0
    const extend = o.placket ? pw / 2 : 0
    const L = bandHalf + extend
    const neckband: Piece = {
      id: 'neckband', no: 4, fold: 'fold',
      edges: [
        line('inner', pt(0, 0), pt(L, 0), sa),
        { name: openFront ? 'front' : 'backSeam', pts: nip ? [pt(L, 0), pt(L - nip, w), pt(L, 2 * w)] : [pt(L, 0), pt(L, 2 * w)], sa },
        line('outer', pt(L, 2 * w), pt(0, 2 * w), sa),
        line('fold', pt(0, 2 * w), pt(0, 0), 0),
      ],
      cut: [{ cloth: o.bandCloth === 'rib' ? 'rib' : 'main', count: 1 }],
      grain: [pt(L * 0.3, 4), pt(L * 0.3, 2 * w - 4)],
      notches: [{ edge: 'inner', at: first }, { edge: 'outer', at: L - first }, ...(extend ? [{ edge: 'inner', at: bandHalf }] : [])],
      marks: [{ kind: 'line', from: pt(0, w), to: pt(L - nip, w), label: 'foldLine' }],
      labelAt: pt(L * 0.62, w * 1.5),
    }
    pieces.push(neckband)
    opening = Math.min(2 * bandHalf * (1 + bandStretch / 100), seamOpens)

    const [n1, n2] = openFront ? ['back', 'front'] : ['front', 'back']
    const halfShell: Edge[] = [
      line(n1 + 'R', pt(0, 0), pt(first, 0), 0), line(n2 + 'R', pt(first, 0), pt(bandHalf, 0), 0),
      line('endR', pt(bandHalf, 0), pt(bandHalf - nip, -shown), 0), line('topR', pt(bandHalf - nip, -shown), pt(0, -shown), 0),
    ]
    shell.neckband = [...halfShell, ...mirrorPanel(halfShell).map((e) => ({ ...e, name: e.name.replace(/R$/, 'L') }))]
    // Necklines run centre to shoulder. The band half starts at its own centre, so the second part runs backwards.
    for (const s of ['R', 'L']) {
      sew(n1, 'neckline' + s, 'neckband', n1 + s)
      sew(n2, 'neckline' + s, 'neckband', n2 + s, true)
    }
    sew('neckband', 'endR', 'neckband', 'endL', true)
  }

  // ---- Button placket
  const buttons: number[] = []
  const buttonhole = Math.round((o.buttonSize + 3) * 2) / 2
  if (o.placket) {
    const L = o.placketLength
    const top = o.collar ? 12 + o.buttonSize / 2 : 10 + o.buttonSize / 2
    const bottom = L - Math.max(18, o.buttonSize / 2 + 14)
    const gap = o.buttonGap ?? (o.buttonCount > 1 ? (bottom - top) / (o.buttonCount - 1 + 0.35) : 0)
    for (let i = 0; i < o.buttonCount; i++) buttons.push(top + i * gap)
    if (buttons[buttons.length - 1] > bottom + 0.5) {
      const fits = gap > 0 ? Math.floor((bottom - top) / gap) + 1 : 1
      checks.push({ id: 'buttonsTooLong', level: 'error', values: { fits: Math.max(1, fits), need: buttons[buttons.length - 1] + (L - bottom) } })
    }
    if (o.buttonCount > 1 && gap < buttonhole + 8) checks.push({ id: 'buttonsTooClose', level: 'error', values: { min: buttonhole + 8 } })
    if (pw < o.buttonSize + 10) checks.push({ id: 'placketNarrow', level: 'error', values: { min: o.buttonSize + 10 } })
    if (neckFront + L > endY - (ribbed ? 0 : o.hemDepth) - 40) checks.push({ id: 'placketLong', level: 'error', values: { max: endY - (ribbed ? 0 : o.hemDepth) - 40 - neckFront } })

    const boxY = neckFront + L
    const i = nf.findIndex((q) => q.x > pw / 2)
    const at = lerp(nf[i - 1], nf[i], (pw / 2 - nf[i - 1].x) / (nf[i].x - nf[i - 1].x))
    front.edges = front.edges.map((e) => e.name === 'neckline' ? { ...e, pts: [at, ...nf.slice(i)] }
      : e.name === 'fold' ? line('fold', pt(0, endY), pt(0, boxY), 0) : e)
    const inSa = Math.min(sa, pw / 2 - 4)
    front.edges.push(line('placketEnd', pt(0, boxY), pt(pw / 2, boxY), inSa), line('placketSide', pt(pw / 2, boxY), at, inSa))

    const marks: Mark[] = [{ kind: 'line', from: pt(pw, 0), to: pt(pw, L), label: 'foldLine' }]
    for (const y of buttons) {
      marks.push({ kind: 'buttonhole', at: pt(pw / 2, y), len: buttonhole, vertical: true })
      marks.push({ kind: 'button', at: pt(pw / 2, y), d: o.buttonSize })
    }
    pieces.push({
      id: 'placket', no: 5,
      edges: [
        line('top', pt(0, 0), pt(2 * pw, 0), inSa), line('right', pt(2 * pw, 0), pt(2 * pw, L), inSa),
        line('bottom', pt(2 * pw, L), pt(0, L), inSa), line('left', pt(0, L), pt(0, 0), inSa),
      ],
      cut: [{ cloth: 'main', count: 2 }, { cloth: 'interfacing', count: 2 }],
      grain: [pt(pw * 1.5, L * 0.55), pt(pw * 1.5, L - 8)], notches: [], marks, labelAt: pt(pw * 1.5, L * 0.3),
    })
    opening += 2 * L
  }

  // ---- One-piece polo collar, half on the fold at centre back
  let collarShell: Edge[] | null = null
  if (o.collar) {
    const H = o.collarHeight, rise = 9, want = lf + lb
    const neckEdge = (x: number) => bezier(pt(0, H), pt(x * 0.45, H), pt(x * 0.75, H - rise * 0.55), pt(x, H - rise), 32)
    const x = bisect((v) => length(neckEdge(v)) - want, want * 0.8, want * 1.05)
    const end = pt(x, H - rise)
    const tip = add(end, mul(unit(pt(0.24, -1)), o.collarPoint))
    const collar: Piece = {
      id: 'collar', no: 6, fold: 'fold',
      edges: [
        { name: 'outer', pts: bezier(pt(0, 0), pt(tip.x * 0.4, 0), lerp(tip, pt(0, 0), 0.25), tip, 32), sa },
        line('point', tip, end, sa),
        { name: 'neck', pts: [...neckEdge(x)].reverse(), sa },
        line('fold', pt(0, H), pt(0, 0), 0),
      ],
      cut: [{ cloth: 'main', count: 2 }, { cloth: 'interfacing', count: 1 }],
      grain: [pt(x * 0.25, 12), pt(x * 0.25, H - 10)],
      notches: [{ edge: 'neck', at: lf }], marks: [], labelAt: pt(x * 0.58, H * 0.5),
    }
    pieces.push(collar)
    collarShell = unfold(collar)
  }

  // ---- Checks in terms of the wearer
  if (opening < m.head + 20) checks.push({ id: 'headTight', level: 'error', values: { opening, head: m.head } })
  const need = Math.max(m.chest / chestF, m.hip / (widthAt(Math.min(hipY, endY)) * 4), m.waist / waistF) - 1
  if (need * 100 > o.stretch * 0.5) checks.push({ id: 'needsStretch', level: 'error', values: { need: need * 200 } })
  if (o.stretch < 15) checks.push({ id: 'lowStretch', level: 'warn', values: { stretch: o.stretch } })
  // Room for a step: below the knee a straight tube of jersey holds the legs together.
  const step = 620 + Math.max(0, hemY / m.height - 0.45) * 1900, gives = hemWidth * (1 + o.stretch / 200)
  if (o.lengthTo !== 'crop' && hemY > m.height * 0.5 && gives < step) checks.push({ id: 'hemNarrow', level: 'warn', values: { need: (step / (1 + o.stretch / 200)) - hemWidth } })
  if (m.chest - m.highBust > 90) checks.push({ id: 'fullBust', level: 'warn', values: { diff: m.chest - m.highBust } })

  const finished: Record<string, number> = {
    chest: chestF, waist: waistF, hip: widthAt(Math.min(hipY, endY)) * 4, length: hemY,
    sleeve: sleeveLen, upperArm: arm, cuff, neck: neckSeam, opening, shoulder: length([neckP, shoulder]),
    armholeDepth: depth, capHeight: cap.h, neckDepth: neckFront, neckWidth: neckP.x * 2, waistY, hipY, hemWidth, panelEnd: endY, armBand,
  }
  // Numbered without gaps, so that nobody looks for a piece that is not there.
  pieces.forEach((p, i) => { p.no = i + 1 })
  return { pieces, checks, finished, options: o, shell, seams, buttons, buttonhole, neckSeam, collarShell, shoulderY: sub(shoulder, neckP).y }
}
