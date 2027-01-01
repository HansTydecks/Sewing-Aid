import { bisect, firstCrossing } from '../../pattern/geom'
import { unfold, type Edge, type Notch } from '../../pattern/piece'
import { sideCurve } from '../curves'
import type { Seam } from '../types'
import { add, along, bezier, Build, clamp, curve, flipX, length, lerp, line, mirrorPanel, mm, mul, pt, sewer, sub, unit, whole, type Flat, type Pt } from './build'
import { has, type Say } from './options'
import { collar } from './collars'

export const NAPE = 22
const CAP = (ease: number) => clamp(0.75 - ease * 0.0011, 0.44, 0.74)
const capCurve = (w: number, h: number, front: boolean): Pt[] => (h < 1 ? [pt(0, 0), pt(w, 0)] : bezier(pt(0, 0), pt(w * (front ? 0.46 : 0.52), 0), pt(w * (front ? 0.44 : 0.52), h), pt(w, h), 40))
function solveCap(front: number, back: number, width: number, depth: number, highest: number) {
  const half = (len: number, h: number, f: boolean) => bisect((w) => length(capCurve(w, h, f)) - len, 5, len)
  const at = (h: number) => ({ h, wf: half(front, h, true), wb: half(back, h, false) })
  return at(bisect((x) => { const c = at(x); return width - c.wf - c.wb }, depth * 0.2, depth * highest))
}

/** What the lower part and the trimmings need to know about the finished upper part. */
export interface Upper {
  shell: Record<string, Edge[]>; seams: Seam[]
  waistY: number; endY: number; depth: number
  neckP: Pt; shoulder: Pt; neckFront: number; neckBack: number
  /** Half widths of the front and back at the lower edge, and lengths of half the neckline. */
  bottom: { front: number; back: number }
  neckLen: { front: number; back: number }
  /** Edge of the upper front beyond the middle, from the hem up to where both fronts meet. */
  over: Pt[]
  ext: number; split: boolean; breakY: number
  sideAt: (y: number) => number
  front: Pt[]; buttonsTo: number
}

export function upper(b: Build, joined: boolean): Upper {
  const { w, o } = b, L = o.layer, male = w.figure === 'male', sa = o.sa, s = w.child ? w.height / 1700 : 1, knit = b.cloth.knit, square = o.cut === 'square', bare = o.sleeve === 'none'
  // ---- Widths
  const chestF = w.chest + o.ease, waistY = NAPE + w.backLength, hipY = waistY + w.hipDepth * 0.95
  const hipWant = Math.max(w.hip + o.ease * 0.65, w.waist * 0.97 + o.ease * 0.5)
  const fitted = Math.max(w.waist + Math.max(o.ease * 0.75, knit ? -20 : 40), 100)
  const scye = w.child ? NAPE + w.chest * 0.1 + w.height * 0.055 : NAPE + w.highBust / 10 + (male ? 120 : 105) + (w.height - 1700) * 0.03
  const baseDepth = scye + 8 * s + Math.max(0, o.ease) * 0.17 + L * 6
  const straight = chestF + (hipWant - chestF) * clamp((waistY - baseDepth) / (hipY - baseDepth), 0, 1)
  const waistF = square ? Math.max(chestF, hipWant) : Math.max(fitted, straight + Math.min(0, fitted - straight) * (o.waistFit / 100))
  const hipF = square ? Math.max(chestF, hipWant) : Math.max(hipWant, waistF * 0.97)
  const wide = square ? hipF : chestF

  const floor = waistY + w.waistH - 15
  const hemY = joined ? waistY - o.seamUp : clamp(waistY + (o.len / 100) * w.waistH, baseDepth + 30 * s, floor)
  const gatherHem = o.hem === 'rib' || o.hem === 'band' || o.hem === 'elastic'
  const ribH = !joined && (o.hem === 'rib' || o.hem === 'band') ? o.hemH : 0
  const endY = Math.max(baseDepth + 20 * s, hemY - ribH)
  const shift = clamp((w.chest - w.highBust) * 0.1, 0, 14)

  // ---- Shoulder and neckline
  const neckHalf = w.neck / 5 - 3 * s, slope = Math.tan(((square ? 9 : (male ? 20 : 19) - Math.min(4, Math.max(0, o.ease) * 0.01) - L) * Math.PI) / 180)
  const widest = square ? wide / 4 - 1 : w.shoulder / 2 + clamp((Math.max(0, o.ease) - 60) * 0.1, -3, 22) * s + L * 5
  const boat = o.neck === 'boat'
  const neckX = clamp(neckHalf + (2 + L * 4) * s + (boat ? 45 * s : 0) + (o.neck === 'square' ? 15 * s : 0) + o.neckWide, neckHalf, widest - (bare ? Math.min(o.strap, widest - neckHalf - 2) : 30 * s))
  const shX = bare && !square ? Math.min(widest, neckX + o.strap / Math.hypot(1, slope)) : widest
  const shoulder = pt(shX, (shX - neckHalf) * slope), neckP = pt(neckX, (neckX - neckHalf) * slope)
  const bust = baseDepth + 25 * s
  const low = o.collar === 'lapel' || o.collar === 'shawl'
  // Where a lapel, shawl or wrap starts to fold back.
  const breakY = o.front === 'wrap' ? Math.min(waistY - 15 * s, endY - 20 * s) : clamp(bust + (o.front === 'double' ? 20 : 45) + o.neckDrop, bust - 120 * s, endY - 40 * s)
  const vFront = o.front === 'wrap' || low
  const ext = o.front === 'buttons' ? Math.max(12 * s, o.buttonSize / 2 + 7 + L * 3) : o.front === 'double' ? 72 * s : o.front === 'wrap' ? Math.min(wide / 4 - 15, 150 * s) : 0
  /** The front edge from where it folds back, beyond the middle, up to the neck; drop moves its lower end down. */
  const slantLine = (drop: number): Pt[] => {
    const c = pt(-ext, breakY + drop)
    if (o.front === 'wrap' && !low) return bezier(c, pt(-ext * 0.5, lerp(pt(0, c.y), neckP, 0.25).y), pt(neckX * 0.6, lerp(pt(0, c.y), neckP, 0.62).y), neckP, 30)
    return bezier(c, lerp(c, neckP, 0.33), add(lerp(c, neckP, 0.7), pt(-4 * s, 4 * s)), neckP, 32)
  }
  // Both fronts meet where this edge crosses the middle; the rest of it lies on the other front.
  const slant = vFront ? slantLine(0) : [], past = slant.findIndex((p) => p.x >= 0), meet = vFront ? (past > 0 ? lerp(slant[past - 1], slant[past], -slant[past - 1].x / (slant[past].x - slant[past - 1].x)) : slant[0]) : pt(0, 0)
  const neckFront = vFront ? meet.y : clamp(neckHalf + (12 + L * 4) * s + (boat ? -14 * s : 0) + o.neckDrop, neckP.y + 12 * s, Math.min(waistY - 40 * s, endY - 30 * s))
  const neckBack = Math.max(NAPE * s + o.neckDrop * 0.1, neckP.y + 5 * s)

  // ---- Armhole and sleeve
  const half = (front: boolean) => wide / 4 + (square ? 0 : front ? shift : -shift)
  const armholeLine = (front: boolean, depth: number): Pt[] => {
    const u = pt(half(front), depth)
    if (square) return [pt(shX, shoulder.y), pt(lerp(pt(shX, 0), pt(u.x, 0), 0.5).x, (shoulder.y + depth) / 2), u]
    const p = pt(Math.min(shX - (bare ? (front ? 8 : 4) : front ? 20 : 13) * s, u.x - 12 * s), shoulder.y + (depth - shoulder.y) * 0.55)
    const down = unit(pt(-(shoulder.y - neckP.y), Math.max(1, shX - neckX))), k = (p.y - shoulder.y) * 0.4
    return [...bezier(shoulder, add(shoulder, mul(down, k)), pt(p.x, p.y - k), p, 20).slice(0, -1), ...bezier(p, pt(p.x, p.y + (depth - p.y) * 0.62), pt(u.x - (u.x - p.x) * 0.62, depth), u, 24)]
  }
  const armEase = 1.12 + clamp(o.ease / w.chest, 0, 0.5) * 1.1 + L * 0.03, armWanted = w.upperArm * armEase + Math.min(60, o.sleeveWide * 0.3), capEase = knit ? 1.01 : 1.03
  let depth = bare && !square ? clamp(scye - 4 * s - Math.max(0, w.highBust - 880) * 0.05 + Math.min(40, Math.max(0, o.ease) * 0.12) + L * 10, shoulder.y + 60 * s, waistY - 40 * s) : square ? Math.max(baseDepth, shoulder.y + w.upperArm * 0.78 + 20) : baseDepth
  depth = Math.min(depth, endY - 15 * s)
  let af = armholeLine(true, depth), ab = armholeLine(false, depth)
  const capFor = () => solveCap(length(af) * capEase, length(ab) * capEase, armWanted, depth - shoulder.y, CAP(o.ease))
  let cap = bare || square ? { h: 0, wf: length(af), wb: length(ab) } : capFor()
  const most = Math.min(waistY - 40 * s, endY - 15 * s)
  while (!bare && !square && cap.wf + cap.wb < w.upperArm * (armEase - 0.07) && depth < most) { depth += 4; af = armholeLine(true, depth); ab = armholeLine(false, depth); cap = capFor() }

  // ---- Side seam
  const drop = endY - waistY, below = endY > hipY + 1
  const open = o.flare > 0 && drop > 20, hemF = open ? hipF + Math.min(o.flare, 4 * drop * 0.55) : hipF
  const hipOpen = open && below ? Math.max(hipF, waistF + ((hemF - waistF) * (hipY - waistY)) / drop) : hipF
  const take = Math.max(0, straight - waistF) / 4, dartF = o.cut === 'darts' && !square ? clamp(take * 0.6, 0, 38) : 0, useDarts = dartF >= 6
  const knots = (d: number) => square
    ? [pt(wide / 4, depth), ...(open ? [pt(wide / 4, Math.min(waistY, endY - 5)), pt(hemF / 4, endY)] : [pt(wide / 4, endY)])]
    : sideCurve([pt(chestF / 4 + d, depth), pt(waistF / 4 + d, waistY), pt(hipOpen / 4 + d, hipY), ...(below ? [pt(hemF / 4 + d, endY)] : [])])
  const widthAt = (y: number) => {
    const q = knots(0), i = q.findIndex((p) => p.y >= y - 1e-6)
    if (i <= 0) return q[i === 0 ? 0 : q.length - 1].x
    return lerp(q[i - 1], q[i], (y - q[i - 1].y) / (q[i].y - q[i - 1].y || 1)).x
  }
  const sideLine = (d: number): Pt[] => {
    const full = knots(d)
    if (!open || square) return [...full.filter((q) => q.y < endY - 0.5), pt(widthAt(endY) + d, endY)]
    // The flared side seam is no longer than centre front, so that the hem hangs level.
    const out: Pt[] = []
    let run = 0
    for (const q of full) {
      const last = out[out.length - 1]
      if (last && q.y > waistY + 1e-6) { const l = Math.hypot(q.x - last.x, q.y - last.y); if (run + l >= drop) return [...out, lerp(last, q, (drop - run) / l)]; run += l }
      out.push(q)
    }
    return out
  }
  const bottomLine = (side: Pt[]): Pt[] => {
    const a = side[side.length - 1], c = pt(0, endY)
    if (endY - a.y < 1) return [a, c]
    const t = unit(sub(a, side[side.length - 2])), k = a.x * 0.4
    return bezier(a, add(a, mul(pt(-t.y, t.x), k)), pt(a.x * 0.4, endY), c, 24)
  }
  const neckLine = (front: boolean): Pt[] => {
    const d = front ? neckFront : neckBack, c = pt(0, d), h = d - neckP.y, perp = unit(pt(-(shoulder.y - neckP.y), Math.max(1, shX - neckX)))
    if (front && vFront) return [pt(0, meet.y), ...slant.slice(past).filter((p) => p.x > 0.5)]
    if (front && o.neck === 'v') return bezier(c, lerp(c, neckP, 0.33), add(lerp(c, neckP, 0.7), pt(-4 * s, 4 * s)), neckP, 32)
    if (front && o.neck === 'square') return [c, pt(neckX - 6 * s, d), neckP]
    return bezier(c, pt(neckX * (front ? 0.58 : 0.66), d), add(neckP, mul(perp, h * (front ? 0.52 : 0.45))), neckP, 32)
  }
  const nf = neckLine(true), nb = neckLine(false)

  // ---- The plain front and back, as the 3D fitting sees them: shaped at the sides only
  const gathered = gatherHem || joined, hemName = joined ? 'join' : ribH ? 'rib' : 'hem'
  const shellHalf = (front: boolean): Edge[] => {
    const side = sideLine(square ? 0 : front ? shift : -shift), neck = front ? nf : nb
    return [curve('neckline', neck, sa), line('shoulder', neckP, shoulder, sa), curve('armhole', front ? af : ab, sa), curve('side', side, sa), curve(hemName, bottomLine(side), 0), line('fold', pt(0, endY), neck[0], 0)]
  }
  const shell: Record<string, Edge[]> = {}, seams: Seam[] = [], sew = sewer(seams)
  const opens = o.front === 'open'
  const roundFront = has(o.trim, 'curved')
  // Tailcoats end at the waist in front, morning coats slant away from there.
  const away = opens && !joined && endY > waistY + 200 * s ? (has(o.trim, 'tails') ? 'tails' : has(o.trim, 'cutaway') ? 'cutaway' : null) : null, awayY = waistY + 45 * s
  const awayLine = (sideX: number, d = 0): Pt[] => {
    const a = pt(sideX * (away === 'tails' ? 0.62 : 0.55), endY + d), c = pt(0, awayY + d)
    return away === 'tails' ? [a, pt(sideX * 0.74, awayY + d + 30 * s), pt(sideX * 0.7, awayY + d + 22 * s), c] : bezier(a, pt(a.x, lerp(a, c, 0.55).y), pt(a.x * 0.75, c.y + 18 * s), c, 30)
  }
  if (opens) {
    const e = shellHalf(true).filter((x) => x.name !== 'fold')
    // The fronts hang free from the neck down.
    const bottom = e.find((x) => x.name === hemName)!
    if (away) { const a = bottom.pts[0], q = awayLine(a.x); bottom.pts = [a, q[0]]; e.push(curve('open', [...q, nf[0]], sa)) }
    else if (roundFront) { const a = bottom.pts[0], from = lerp(a, pt(0, endY), 0.25); bottom.pts = [a, from]; e.shift(); e.push(curve('neckline', bezier(from, pt(0, endY), pt(-4, depth * 0.9), neckP, 30), sa)) }
    else e.push(line('open', pt(0, endY), nf[0], sa))
    shell.frontR = e.map((x) => ({ ...x, name: x.name + 'R' }))
    shell.frontL = mirrorPanel(shell.frontR, (n) => n.replace(/R$/, 'L'))
  } else shell.front = unfold({ edges: shellHalf(true), fold: 'fold' } as Parameters<typeof unfold>[0])
  shell.back = unfold({ edges: shellHalf(false), fold: 'fold' } as Parameters<typeof unfold>[0])
  const F = (side: string) => (opens ? 'front' + side : 'front')
  for (const k of ['R', 'L']) { sew(F(k), 'shoulder' + k, 'back', 'shoulder' + k); sew(F(k), 'side' + k, 'back', 'side' + k) }

  // ---- Darts
  const bustDart = !knit && !square && !male && !w.child && o.ease < 200 && !(o.front === 'open') ? clamp((w.chest - w.highBust) * 0.3, 0, 48) : 0, hasBust = bustDart >= 12
  const dartY = depth + 55, bustP = pt(w.chest * 0.1, bust)
  /** Side seam of the real pattern piece: wider by the waist dart, longer by the bust dart. */
  const pieceSide = (front: boolean): Pt[] => {
    const q = sideLine(square ? 0 : front ? shift : -shift)
    const out = q.map((p) => pt(p.x + (useDarts ? dartF * 2 * clamp(1 - Math.abs(p.y - waistY) / Math.max(1, waistY - depth), 0, 1) : 0), p.y))
    if (!front || !hasBust || endY < dartY + 30) return out
    const i = out.findIndex((p) => p.y > dartY), a = lerp(out[i - 1], out[i], (dartY - out[i - 1].y) / (out[i].y - out[i - 1].y))
    return [...out.slice(0, i), a, pt(a.x + 2, a.y + bustDart), ...out.slice(i).map((p) => pt(p.x, p.y + bustDart))]
  }
  const withBust = hasBust && endY > dartY + 30, lowBy = withBust ? bustDart : 0
  const dartMarks = (front: boolean) => {
    const marks: { kind: 'dart'; a: Pt; tip: Pt; b: Pt }[] = []
    const x = front ? w.chest * 0.1 : chestF * 0.11, y = waistY + (front ? lowBy : 0), d = dartF
    if (useDarts && endY > waistY - 60) {
      const yy = Math.min(y, endY + (front ? lowBy : 0))
      marks.push({ kind: 'dart', a: pt(x - d, yy), tip: pt(x, front ? bust + lowBy + 22 : depth + 10), b: pt(x + d, yy) })
      if (endY > waistY + 40) marks.push({ kind: 'dart', a: pt(x - d, yy), tip: pt(x, yy + Math.min(front ? 100 : 130, endY - waistY - 15)), b: pt(x + d, yy) })
    }
    if (front && withBust) { const q = pieceSide(true), i = q.findIndex((p) => Math.abs(p.y - dartY) < 0.01); marks.push({ kind: 'dart', a: q[i], tip: pt(bustP.x + 25, Math.min(bust + bustDart / 2, dartY + bustDart / 2 - 4)), b: q[i + 1] }) }
    return marks
  }

  // ---- Front opening
  const split = !['plain', 'placket'].includes(o.front), buttonsOn = o.front === 'buttons' || o.front === 'double'
  const shirtBand = o.front === 'buttons' && L === 0 && !low
  const faced = split && !shirtBand && o.front !== 'zip' && !(knit && o.front !== 'wrap')
  const fy = (y: number) => y + lowBy

  /** The front as it is cut. */
  const frontEdges = (): { edges: Edge[]; fold?: string } => {
    const side = pieceSide(true), bottom = bottomLine(side.map((p) => p)).map((p, i, a) => (i === a.length - 1 ? pt(0, fy(endY)) : p))
    const flatBottom = side[side.length - 1].y >= fy(endY) - 1 ? [side[side.length - 1], pt(0, fy(endY))] : bezier(side[side.length - 1], lerp(side[side.length - 1], pt(0, fy(endY)), 0.3), pt(side[side.length - 1].x * 0.35, fy(endY)), pt(0, fy(endY)), 24)
    void bottom
    const hem = (pts: Pt[]) => (joined ? curve('waist', pts, sa) : ribH ? curve('rib', pts, sa) : curve('hem', pts, o.hem === 'elastic' ? 25 : o.hemDepth, true))
    const top: Edge[] = [line('shoulder', neckP, shoulder, sa), curve('armhole', af, sa), curve('side', side, sa)]
    if (!split) return { edges: [curve('neckline', nf, sa), ...top, hem(flatBottom), line('fold', pt(0, fy(endY)), nf[0], 0)], fold: 'fold' }
    const end = pt(-ext, fy(endY)), bot = hem(ext ? [...flatBottom, end] : flatBottom)
    const edgeSa = o.front === 'zip' ? 15 : o.front === 'buttons' && shirtBand ? 4 * ext : sa
    if (away) { const a = side[side.length - 1], q = awayLine(a.x, lowBy); bot.pts = [a, q[0]]; end.y = q[q.length - 1].y; top.push(bot, curve('tails', q, 15, true)) }
    const last = away ? [] : [bot]
    if (roundFront && opens && !away) { const from = lerp(side[side.length - 1], pt(0, fy(endY)), 0.25); return { edges: [...top, hem([side[side.length - 1], from]), curve('neckline', bezier(from, pt(0, fy(endY)), pt(-4, depth * 0.9), neckP, 30), sa)] } }
    if (o.front === 'wrap' && !low) return { edges: [curve('neckline', slantLine(lowBy), sa), ...top, bot, line('front', end, pt(-ext, breakY + lowBy), sa)] }
    if (low) {
      const B = pt(-ext, breakY + (breakY > dartY ? lowBy : 0)), roll = unit(sub(pt(neckX - 16 * s, neckP.y - 8 * s), B)), n = pt(roll.y, -roll.x), lw = (o.collar === 'shawl' ? 62 : 78) * s * (o.collarH / 40)
      const gorge = pt(neckX - 10 * s, neckP.y + 48 * s)
      if (o.collar === 'shawl') {
        // The collar grows out of the front and carries on round the back of the neck.
        const back = length(nb), up = add(neckP, mul(unit(pt(0.12, -1)), back)), outer = add(up, pt(-lw, 4 * s))
        return { edges: [line('neckline', up, neckP, sa), ...top, ...last, line('front', end, B, sa), curve('roll', bezier(B, add(B, add(mul(roll, 90 * s), mul(n, lw * 0.9))), add(outer, pt(-6 * s, back + 30 * s)), outer, 30), sa), line('centreCollar', outer, up, sa)] }
      }
      const tip = add(add(B, mul(roll, length([B, gorge]) * 0.93)), mul(n, lw))
      return { edges: [curve('neckline', [tip, gorge, neckP], sa), ...top, ...last, line('front', end, B, sa), curve('lapel', bezier(B, add(B, add(mul(roll, 40 * s), mul(n, 6 * s))), lerp(tip, B, 0.35), tip, 20), sa)] }
    }
    return { edges: [curve('neckline', ext ? [pt(-ext, nf[0].y), ...nf] : nf, sa), ...top, ...last, { ...line('front', end, pt(-ext, nf[0].y), edgeSa), hem: shirtBand }] }
  }
  const FE = frontEdges(), frontPiece = b.piece('front', FE.edges, {
    name: ['Front', 'Vorderteil'], fold: FE.fold, count: split ? 2 : 1, marks: dartMarks(true), labelAt: pt(half(true) * 0.55, (depth + Math.min(waistY, endY)) / 2), grain: [pt(half(true) * 0.28, depth + 15 * s), pt(half(true) * 0.28, Math.max(depth + 40 * s, Math.min(endY - 20, depth + 260)))],
    notches: [...(bare ? [] : [{ edge: 'armhole', at: length(af) * 0.55 }]), ...(waistY < endY - 40 ? [{ edge: 'side', at: waistY - depth + lowBy }] : [])],
  })
  if (split && !roundFront && !away) frontPiece.marks.push({ kind: 'line', from: pt(0, fy(endY) - 5), to: pt(0, (vFront ? breakY : neckFront) + 5), label: 'centre' })

  // ---- Back
  const backSplit = o.back !== 'plain', backSide = pieceSide(false), bHem = bottomLine(backSide)
  const hemEdge = (pts: Pt[]) => (joined ? curve('waist', pts, sa) : ribH ? curve('rib', pts, sa) : curve('hem', pts, o.hem === 'elastic' ? 25 : o.hemDepth, true))
  const yokeY = Math.min(depth - 60 * s, neckP.y + 95 * s), yoked = o.yoke && !backSplit && !bare && !square
  let backNotchAt = length(ab) * 0.55
  const bk: Edge[] = [curve('neckline', nb, sa), line('shoulder', neckP, shoulder, sa), curve('armhole', ab, sa), curve('side', backSide, sa), hemEdge(bHem), line(backSplit ? 'centre' : 'fold', pt(0, endY), nb[0], backSplit ? 20 : 0)]
  const backNotches: Notch[] = [...(bare ? [] : [{ edge: 'armhole', at: backNotchAt, double: true }]), ...(waistY < endY - 40 ? [{ edge: 'side', at: waistY - depth }] : [])]
  if (yoked) {
    const i = ab.findIndex((p) => p.y > yokeY), cutAt = lerp(ab[i - 1], ab[i], (yokeY - ab[i - 1].y) / (ab[i].y - ab[i - 1].y)), y0 = pt(0, yokeY)
    const upper_ = length([...ab.slice(0, i), cutAt])
    backNotchAt -= upper_
    b.piece('back', [line('yoke', y0, cutAt, sa), curve('armhole', [cutAt, ...ab.slice(i)], sa), curve('side', backSide, sa), hemEdge(bHem), line('fold', pt(0, endY), y0, 0)], {
      name: ['Back', 'Rückenteil'], fold: 'fold', marks: dartMarks(false), labelAt: pt(half(false) * 0.58, (depth + Math.min(waistY, endY)) / 2), notches: backNotches.map((n) => (n.edge === 'armhole' ? { ...n, at: backNotchAt } : n)).filter((n) => n.at > 4),
    })
    b.piece('yoke', [curve('neckline', nb, sa), line('shoulder', neckP, shoulder, sa), curve('armhole', [...ab.slice(0, i), cutAt], sa), line('yoke', cutAt, y0, sa), line('fold', y0, nb[0], 0)], { name: ['Back yoke', 'Rückenpasse'], fold: 'fold', count: 2, labelAt: pt(half(false) * 0.5, (neckBack + yokeY) / 2 + 4) })
    b.extra({ k: 'line', panel: 'back', pts: [pt(-cutAt.x, yokeY), pt(cutAt.x, yokeY)], seam: true })
  } else b.piece('back', bk, { name: ['Back', 'Rückenteil'], fold: backSplit ? undefined : 'fold', count: backSplit ? 2 : 1, marks: dartMarks(false), labelAt: pt(half(false) * 0.58, (depth + Math.min(waistY, endY)) / 2), notches: backNotches })

  // Darts, drawn on the finished garment.
  for (const front of [true, false]) if (!opens) for (const d of dartMarks(front)) {
    const shiftX = (p: Pt) => (p.y > depth + 5 && Math.abs(p.y - (waistY + (front ? lowBy : 0))) > 1 ? p : p)
    const mid = mul(add(d.a, d.b), 0.5), bustOne = Math.abs(d.a.x - d.b.x) < 5
    const pts = (bustOne ? [pt(widthAt(Math.min(dartY, endY)) + shift, dartY), pt(d.tip.x, d.tip.y - bustDart / 2)] : [pt(mid.x, mid.y - (front ? lowBy : 0)), pt(d.tip.x, d.tip.y - (front ? lowBy : 0))]).map(shiftX)
    for (const k of [1, -1]) b.extra({ k: 'line', panel: front ? 'front' : 'back', pts: k > 0 ? pts : flipX(pts), seam: true })
  }

  // ---- Sleeves
  let sleeveLen = 0, sleeveEnd = 0, cuffLen = 0
  const gatherCap = o.sleeve === 'puff', rows: [string, string][] = []
  if (!bare) {
    const plus = gatherCap ? 0.35 + o.sleeveWide / 600 : 0, kw = 1 + plus, kh = gatherCap ? 25 * s : 0
    const wf = cap.wf * kw, wb = cap.wb * kw, ch = cap.h + kh
    const capF = capCurve(wf, ch, true), capB = flipX(capCurve(wb, ch, false)).reverse()
    const cuffed = o.cuff === 'rib' || o.cuff === 'band', ch2 = cuffed ? o.cuffH : 0
    sleeveLen = Math.max(ch + 25 * s + ch2, (w.armLength * o.sleeveLen) / 100 - (shX - w.shoulder / 2) + (L ? 10 : 0))
    const bottom = sleeveLen - ch2, dn = clamp((sleeveLen - ch) / Math.max(1, w.armLength - ch), 0, 1), there = w.upperArm + (w.wrist - w.upperArm) * dn
    const armW = wf + wb, snug = there * (1 + clamp(o.ease / w.chest, 0, 0.4) * (1 - 0.3 * dn)) + (cuffed ? 34 : knit ? 12 : 45) * dn * s + L * 20
    sleeveEnd = square && o.sleeve === 'bell' ? armW + o.sleeveWide : o.sleeve === 'bag' ? armW + Math.max(40 * s, o.sleeveWide) : square ? clamp(snug + o.sleeveWide, armW * 0.4, armW * 1.4) : o.sleeve === 'bell' ? Math.max(snug, armW * 0.8) + 120 * s + o.sleeveWide : o.sleeve === 'bishop' || gatherCap ? Math.max(snug * 1.25, armW * 0.95) + o.sleeveWide * 0.5 : clamp(snug + o.sleeveWide * dn, armW * 0.45, armW * 1.15)
    const c = (wf - wb) / 2, hl = pt(c - sleeveEnd / 2, bottom), hr = pt(c + sleeveEnd / 2, bottom), end = cuffed ? 'rib' : 'hem'
    const bell = o.sleeve === 'bell', under = (from: Pt, to: Pt) => (o.sleeve === 'bag' ? [from, pt(to.x, from.y + 4), to] : bell && !square ? bezier(from, lerp(from, pt(from.x, to.y), 0.55), lerp(to, pt(from.x, to.y), 0.5), to, 20) : [from, to])
    const edges: Edge[] = [curve('capBack', capB, sa), curve('capFront', capF, sa), curve('underFront', under(pt(wf, ch), hr), sa), line(end, hr, hl, cuffed ? sa : o.cuff === 'elastic' ? 25 : o.hemDepth, !cuffed), curve('underBack', [...under(pt(-wb, ch), hl)].reverse(), sa)]
    b.piece('sleeve', edges, {
      name: ['Sleeve', 'Ärmel'], count: 2, pair: true, grain: [pt(c - sleeveEnd * 0.3, Math.max(ch * 0.9, 20)), pt(c - sleeveEnd * 0.3, bottom - 8)], labelAt: pt(c * 0.5 + 8, Math.max(ch * 0.75, bottom * 0.45)),
      notches: [{ edge: 'capFront', at: 0 }, ...(square ? [] : [{ edge: 'capFront', at: length(capF) * 0.55 }, { edge: 'capBack', at: length(capB) * 0.45, double: true }])],
    })
    const flatE = edges.map((e) => ({ ...e, sa: 0 }))
    shell.sleeveR = flatE
    shell.sleeveL = mirrorPanel(flatE)
    for (const k of ['R', 'L']) { sew(F(k), 'armhole' + k, 'sleeve' + k, 'capFront'); sew('back', 'armhole' + k, 'sleeve' + k, 'capBack', true); sew('sleeve' + k, 'underFront', 'sleeve' + k, 'underBack', true) }
    if (cuffed || o.cuff === 'elastic') {
      const wear = there * (o.cuff === 'rib' ? 1.02 : o.cuff === 'elastic' ? 1.08 : 1.12) + (o.cuff === 'band' ? 12 : 0)
      cuffLen = Math.min(sleeveEnd * 0.96, Math.max(wear, o.cuff === 'rib' ? sleeveEnd * 0.68 : 0))
      const h = cuffed ? ch2 : 22
      if (o.cuff === 'rib') b.strip('cuff', ['Sleeve cuff', 'Ärmelbündchen'], cuffLen, 2 * h, { count: 2, cloth: 'rib', crease: true })
      if (o.cuff === 'band') {
        b.strip('cuff', ['Cuff', 'Manschette'], cuffLen + 30, 2 * h, { cut: [{ cloth: 'main', count: 2 }, { cloth: 'interfacing', count: 2 }], crease: true, marks: [{ kind: 'buttonhole', at: pt(15, h * 1.5), len: o.buttonSize + 3, vertical: false }, { kind: 'button', at: pt(cuffLen + 15, h * 1.5), d: o.buttonSize }] })
        b.strip('slitBinding', ['Sleeve slit binding', 'Ärmelschlitz-Besatz'], 180 * s, 30, { count: 2, sa: 6 })
      }
      if (cuffed) {
        const tube = [line('join', pt(0, 0), pt(cuffLen, 0), 0), line('end', pt(cuffLen, 0), pt(cuffLen, h), 0), line('open', pt(cuffLen, h), pt(0, h), 0), line('start', pt(0, h), pt(0, 0), 0)]
        shell.cuffR = tube; shell.cuffL = mirrorPanel(tube)
        for (const k of ['R', 'L']) { sew('sleeve' + k, 'rib', 'cuff' + k, 'join'); sew('cuff' + k, 'start', 'cuff' + k, 'end', true) }
      } else {
        // An elastic in the hem pulls it together: a narrow tube stands for it in 3D.
        const tube = [line('join', pt(0, 0), pt(cuffLen, 0), 0), line('end', pt(cuffLen, 0), pt(cuffLen, h), 0), line('open', pt(cuffLen, h), pt(0, h), 0), line('start', pt(0, h), pt(0, 0), 0)]
        for (const k of ['sleeveR', 'sleeveL']) shell[k] = shell[k].map((e) => (e.name === 'hem' ? { ...e, name: 'rib' } : e))
        shell.cuffR = tube; shell.cuffL = mirrorPanel(tube)
        for (const k of ['R', 'L']) { sew('sleeve' + k, 'rib', 'cuff' + k, 'join'); sew('cuff' + k, 'start', 'cuff' + k, 'end', true) }
        b.need([`Elastic for the sleeves, 8 mm wide, 2 × ${mm(cuffLen + 20)}`, `Gummiband für die Ärmel, 8 mm breit, 2 × ${mm(cuffLen + 20)}`])
      }
      rows.push(['cuff', o.cuff])
    }
  }

  // ---- Lower edge: ribbing, band or elastic
  const sideF = sideLine(square ? 0 : shift), sideB = sideLine(square ? 0 : -shift), bottom = { front: length(bottomLine(sideF)), back: length(bottomLine(sideB)) }
  let hemWidth = 2 * (bottom.front + bottom.back)
  if (!joined && (ribH || o.hem === 'elastic') && !opens) {
    const there = w.waist + (w.hip - w.waist) * clamp((hemY - waistY) / (hipY - waistY), 0, 1), ring = Math.min(hemWidth * 0.96, Math.max(there * (o.hem === 'rib' ? 0.95 : 1.02) + (o.hem === 'band' ? 20 : 0), hemWidth * (o.hem === 'rib' ? 0.76 : 0.8))), h = ribH || 22, f = ring / 2 * (bottom.front / (bottom.front + bottom.back))
    if (o.hem !== 'elastic') b.strip('waistband', o.hem === 'rib' ? ['Hem ribbing', 'Saumbündchen'] : ['Hem band', 'Saumbund'], ring / 2 + (split && o.hem === 'band' ? ext : 0), 2 * h, { fold: 'fold', cut: [{ cloth: o.hem === 'rib' ? 'rib' : 'main', count: 1 }, ...(o.hem === 'band' ? [{ cloth: 'interfacing' as const, count: 1 }] : [])], crease: true, notches: [{ edge: 'top', at: ring / 2 - f }] })
    else b.need([`Elastic for the hem, 10 mm wide, ${mm(ring + 20)}`, `Gummiband für den Saum, 10 mm breit, ${mm(ring + 20)}`])
    const R: Edge[] = [line('frontR', pt(0, 0), pt(f, 0), 0), line('backR', pt(f, 0), pt(ring / 2, 0), 0), line('endR', pt(ring / 2, 0), pt(ring / 2, h), 0), line('openR', pt(ring / 2, h), pt(0, h), 0)]
    shell.waistband = [...R, ...mirrorPanel(R, (n) => n.replace(/R$/, 'L'))]
    for (const p of ['front', 'back']) shell[p] = shell[p].map((e) => (/^hem[RL]$/.test(e.name) ? { ...e, name: e.name.replace('hem', 'rib') } : e))
    for (const k of ['R', 'L']) { sew('front', 'rib' + k, 'waistband', 'front' + k, true); sew('back', 'rib' + k, 'waistband', 'back' + k) }
    sew('waistband', 'endR', 'waistband', 'endL', true)
    hemWidth = ring
  }
  void gathered

  // ---- Facings
  if (faced) {
    const e = FE.edges, neck = e.find((x) => x.name === 'neckline')!, fw = 65 * s, botX = Math.min(half(true) * 0.5, fw)
    const low_ = away ? pt(0, fy(awayY)) : pt(0, fy(endY)), botY = low_.y
    const innerBy = (more: number) => bezier(pt(botX, botY), pt(botX + more, lerp(low_, pt(0, depth), 0.6).y), pt(Math.min(half(true) * 0.45, fw + 15) + more, depth * 0.9), lerp(neckP, shoulder, 0.55), 24)
    // Below a wide neckline the facing has to reach further out.
    const clear = (c: Pt[]) => neck.pts.every((q) => c.every((v) => Math.hypot(v.x - q.x, v.y - q.y) > 22 * s)) && !firstCrossing([...neck.pts, ...[...c].reverse()])
    const inner = roundFront ? null : innerBy([0, 30, 60, 90, 120, 150].find((more) => clear(innerBy(more * s))) ?? 0)
    if (inner) b.piece('frontFacing', [
      neck, line('shoulder', neckP, lerp(neckP, shoulder, 0.55), sa), curve('inner', [...inner].reverse(), 0), joined ? line('waist', pt(botX, botY), pt(-ext, botY), sa) : line(away ? 'end' : 'hem', pt(botX, botY), pt(-ext, botY), away ? sa : o.hemDepth, !away), ...e.filter((x) => ['front', 'lapel', 'roll', 'centreCollar'].includes(x.name)),
    ], { name: ['Front facing', 'Vorderer Beleg'], cut: [{ cloth: 'main', count: 2, pair: true }, { cloth: 'interfacing', count: 2, pair: true }], labelAt: pt((botX - ext) / 2, (depth + botY) / 2), grain: [pt(-ext * 0.5 + 6, depth + 30 * s), pt(-ext * 0.5 + 6, Math.max(depth + 60 * s, botY - 30))] })
  }
  const needBackFacing = (faced && !knit) || (o.collar === 'none' && !knit)
  if (needBackFacing) {
    const inner = bezier(pt(0, neckBack + 60 * s), pt(neckX * 0.7, neckBack + 60 * s), add(lerp(neckP, shoulder, 0.55), pt(-10 * s, 45 * s)), lerp(neckP, shoulder, 0.55), 20)
    b.piece('backFacing', [curve('neckline', nb, sa), line('shoulder', neckP, lerp(neckP, shoulder, 0.55), sa), curve('inner', [...inner].reverse(), 0), line('fold', pt(0, neckBack + 60 * s), nb[0], 0)], { name: ['Back neck facing', 'Hinterer Halsbeleg'], fold: 'fold', cut: [{ cloth: 'main', count: 1 }, { cloth: 'interfacing', count: 1 }], labelAt: pt(neckX * 0.55, neckBack + 30 * s), grain: [pt(8 * s, neckBack + 12 * s), pt(8 * s, neckBack + 48 * s)] })
    if (!split) {
      const q = Math.min(endY - 5, neckFront + 60 * s), f2 = o.neck === 'v' ? add(nf[0], pt(0, 75 * s)) : pt(0, q)
      b.piece('neckFacing', [curve('neckline', nf, sa), line('shoulder', neckP, lerp(neckP, shoulder, 0.55), sa), curve('inner', o.neck === 'square' ? [lerp(neckP, shoulder, 0.55), pt(Math.max(lerp(neckP, shoulder, 0.55).x, neckX + 30 * s), neckFront), pt(neckX - 6 * s, f2.y), f2] : bezier(lerp(neckP, shoulder, 0.55), add(lerp(neckP, shoulder, 0.55), pt(0, 50 * s)), pt(neckX * 0.8, f2.y), f2, 20), 0), line('fold', f2, nf[0], 0)], { name: ['Front neck facing', 'Vorderer Halsbeleg'], fold: 'fold', cut: [{ cloth: 'main', count: 1 }, { cloth: 'interfacing', count: 1 }], labelAt: pt(neckX * 0.6, (f2.y + nf[0].y) / 2), grain: [pt(8 * s, nf[0].y + 10 * s), pt(8 * s, f2.y - 8 * s)] })
    }
  }

  const neckLen = { front: o.front === 'wrap' ? length(slantLine(lowBy)) : length(nf), back: length(nb) }
  const u: Upper = { shell, seams, waistY, endY, depth, neckP, shoulder, neckFront, neckBack, bottom, neckLen, ext, split, breakY, over: vFront && ext ? [pt(-ext, endY), ...slant.slice(0, past), pt(0, meet.y)] : [], sideAt: widthAt, front: nf, buttonsTo: endY }

  // ---- The garment laid flat
  const outline = [...nf, shoulder, ...af.slice(1), ...sideF.slice(1), ...(away ? awayLine(sideF[sideF.length - 1].x, 0) : bottomLine(sideF).slice(1))], backTop = [...nb, shoulder, ...ab.slice(1), ...sideB.slice(1), ...bottomLine(sideB).slice(1)]
  b.flat.push({ poly: whole(backTop), fill: 'wrong' })
  if (!bare) {
    const a = ((square ? 8 : 52) * Math.PI) / 180, dir = pt(Math.cos(a), Math.sin(a)), n = pt(-dir.y, dir.x), tip = add(shoulder, mul(dir, sleeveLen * (gatherCap ? 1.02 : 1))), wEnd = (cuffLen || sleeveEnd) / 2, arm = pt(half(true), depth)
    const fullEnd = add(shoulder, mul(dir, sleeveLen - (cuffLen ? 40 * s : 0)))
    const poly = [shoulder, ...(gatherCap ? [add(shoulder, pt(25 * s, -12 * s)), add(lerp(shoulder, tip, 0.4), mul(n, -22 * s))] : []), ...(cuffLen ? [fullEnd, tip, add(tip, mul(n, wEnd)), add(fullEnd, mul(n, Math.min(sleeveEnd / 2, wEnd * 1.6)))] : [tip, add(tip, mul(n, wEnd))]), arm]
    for (const k of [1, -1]) b.flat.push({ poly: k > 0 ? poly : flipX(poly), fill: 'right', lines: cuffLen ? [[fullEnd, add(fullEnd, mul(n, Math.min(sleeveEnd / 2, wEnd * 1.6)))].map((p) => pt(p.x * k, p.y))] : [] })
  }
  const front: Flat = { poly: whole(outline), fill: 'right', lines: [] }
  if (split && !vFront) front.lines!.push([pt(0, neckFront), pt(0, endY)])
  const onTop = o.overlap === 'left' ? 1 : -1
  if (o.front === 'wrap') { const edge = (low ? u.over.slice(0, 2) : u.over).map((p) => pt(p.x * onTop, p.y)); front.lines!.push(edge); b.extra({ k: 'line', panel: 'front', pts: edge, seam: true }) }
  b.flat.push(front)
  if (ribH && shell.waistband) { const x = hemWidth / 4; b.flat.push({ poly: [pt(-bottom.front, endY), pt(bottom.front, endY), pt(x, endY + ribH), pt(-x, endY + ribH)], fill: o.hem === 'rib' ? 'rib' : 'right' }) }

  Object.assign(b.finished, {
    chest: chestF, waist: square ? 0 : waistF, hip: endY > hipY ? widthAt(hipY) * 4 : 0, length: hemY, sleeve: sleeveLen, upperArm: bare ? 0 : cap.wf + cap.wb, cuff: bare ? 0 : cuffLen || sleeveEnd,
    shoulder: length([neckP, shoulder]), armholeDepth: depth, neckDepth: neckFront, neckWidth: neckP.x * 2, waistY, hipY, panelEnd: endY, hemWidth: joined ? 0 : hemWidth, neck: 2 * (neckLen.front + neckLen.back),
  })
  steps(b, u, { useDarts, withBust, yoked, faced, shirtBand, needBackFacing, buttonsOn, gatherCap, joined, bare, ribH, edgeLow: low })
  openings(b, u, { shirtBand, buttonsOn })
  collar(b, u)
  checks(b, u, { body: w.waist + (w.hip - w.waist) * clamp((Math.min(hipY, endY) - waistY) / (hipY - waistY), 0, 1), chestF, waistF, hipF: widthAt(Math.min(hipY, endY)) * 4, hemWidth, hemY, joined })
  return u
}

function openings(b: Build, u: Upper, x: { shirtBand: boolean; buttonsOn: boolean }) {
  const { o, w } = b, s = w.child ? w.height / 1700 : 1, L = o.layer, top = o.collar === 'lapel' || o.collar === 'shawl' || o.front === 'wrap' ? u.breakY : u.neckFront, slot = Math.round((o.buttonSize + 3) * 2) / 2
  const lowBy = b.pieces[0].edges.find((e) => e.name === 'side')!.pts.at(-1)!.y - b.pieces.find((p) => p.id === 'back')!.edges.find((e) => e.name === 'side')!.pts.at(-1)!.y
  const joined = o.lower !== 'none' && !o.apart, more = joined && o.lower === 'legs' ? Math.round((w.rise * 0.55) / 10) * 10 : 0
  const long = has(o.trim, 'frogs'), toggles = has(o.trim, 'toggles')
  if (x.buttonsOn || o.front === 'placket') {
    const first = top + (o.front === 'placket' ? 14 : o.collar === 'lapel' || o.collar === 'shawl' ? 4 : L ? 22 : 16) * s, last = o.front === 'placket' ? top + o.placketLen - 22 * s : Math.min(u.endY - (u.endY > u.waistY + 250 ? Math.max(90, (u.endY - u.waistY) * 0.45) : Math.max(30, (u.endY - top) * 0.12)), u.endY - 25 * s)
    const n = Math.max(1, Math.round(o.buttonCount)), rows = o.front === 'double' ? Math.max(1, Math.round(n / 2)) : n, auto = rows > 1 ? (last - first) / (rows - 1) : 0, gap = o.buttonGap ?? auto
    const ys = Array.from({ length: rows }, (_, i) => first + i * gap), fits = gap ? Math.floor((u.endY - 20 * s - first) / gap) + 1 : 1
    if (ys[ys.length - 1] > (o.front === 'placket' ? top + o.placketLen - 8 : u.endY - 12 * s) + 1) b.check('error', 'buttonsTooLong', [`The buttons run past the edge. ${Math.max(1, fits)} fit with this spacing.`, `Die Knöpfe reichen über die Kante hinaus. Mit diesem Abstand passen ${Math.max(1, fits)}.`])
    if (rows > 1 && gap < slot + 8) b.check('error', 'buttonsTooClose', [`The buttons are too close together. They need at least ${mm(slot + 8)}.`, `Die Knöpfe sitzen zu dicht. Sie brauchen mindestens ${mm(slot + 8)}.`])
    const d2 = o.front === 'double' ? u.ext * 0.62 : 0, side = o.overlap === 'left' ? 1 : -1
    b.extra({ k: 'buttons', panel: 'front', at: ys.flatMap((y) => (d2 ? [pt(d2, y), pt(-d2, y)] : [pt(0, y)])), size: o.buttonSize, slot, across: !x.shirtBand && o.front !== 'placket', toggle: toggles || long })
    const f = b.pieces.find((p) => p.id === 'front')!
    if (o.front === 'placket') {
      const pw = 26 * s, h = o.placketLen
      b.strip('placket', ['Placket strip', 'Knopfleistenstreifen'], 2 * pw, h, { cut: [{ cloth: 'main', count: 2 }, { cloth: 'interfacing', count: 2 }], grain: [pt(pw * 1.5, h * 0.6), pt(pw * 1.5, h * 0.95)], marks: [{ kind: 'line', from: pt(pw, 0), to: pt(pw, h), label: 'foldLine' }, ...ys.flatMap((y) => [{ kind: 'buttonhole' as const, at: pt(pw / 2, y - top), len: slot, vertical: true }, { kind: 'button' as const, at: pt(pw / 2, y - top), d: o.buttonSize }])] })
      f.marks.push({ kind: 'line', from: pt(pw / 2, top), to: pt(pw / 2, top + h) }, { kind: 'line', from: pt(0, top + h), to: pt(pw / 2, top + h) })
      b.extra({ k: 'patch', panel: 'front', poly: [pt(-pw / 2, top + 2), pt(pw / 2, top + 2), pt(pw / 2, top + h), pt(-pw / 2, top + h)], tint: 'trim' })
      b.step(18, 'placket', ['Sew the button placket', 'Knopfleiste nähen'], [
        ['Iron interfacing to the wrong side of both strips, then fold and press them lengthwise.', 'Vlieseline auf die linke Seite beider Streifen bügeln, dann längs falten und bügeln.'],
        [`Cut the front open along the centre, ${mm(h - 10)} deep, then diagonally into the two lower corners of the marked box.`, `Das Vorderteil in der Mitte ${mm(h - 10)} tief einschneiden, dann schräg in die beiden unteren Ecken des markierten Kästchens.`],
        ['Sew one strip to each side of the opening, right sides together, exactly down to the corners.', 'Auf jede Seite der Öffnung einen Streifen rechts auf rechts nähen, genau bis zu den Ecken.'],
        ['Fold the strips to the inside over the seam, lay one over the other and sew through the lower ends and the small triangle.', 'Die Streifen über die Naht nach innen falten, übereinanderlegen und unten durch beide Enden und das kleine Dreieck nähen.'],
      ], { pieces: ['front', 'placket'], edges: ['top'] })
    } else {
      for (const y of ys) { const yy = y + (y > u.depth + 55 ? lowBy : 0); f.marks.push({ kind: 'button', at: pt(-d2, yy), d: o.buttonSize }, { kind: 'buttonhole', at: pt(o.front === 'double' ? -u.ext + 14 * s + slot / 2 : 0, yy), len: slot, vertical: x.shirtBand }) }
      // The edge that lies on top, as a fine line.
      b.extra({ k: 'line', panel: 'front', pts: [pt(-side * u.ext, top + 3), pt(-side * u.ext, u.endY)], seam: true })
    }
    b.need([`${ys.length * (d2 ? 2 : 1)} ${long ? 'frog fasteners' : toggles ? 'toggles with loops' : 'buttons'}, ${o.buttonSize} mm`, `${ys.length * (d2 ? 2 : 1)} ${long ? 'Posamentenverschlüsse' : toggles ? 'Knebel mit Schlaufen' : 'Knöpfe'}, ${o.buttonSize} mm`])
    const which: Say = o.overlap === 'left' ? ['left', 'linke'] : ['right', 'rechte']
    if (more) b.need(['3 press studs for the front crotch seam', '3 Druckknöpfe für die vordere Schrittnaht'])
    b.step(joined ? 174 : 90, 'buttons', long || toggles ? ['Sew on the fasteners', 'Verschlüsse annähen'] : ['Buttonholes and buttons', 'Knopflöcher und Knöpfe'], long || toggles ? [['Lay the fronts over each other, centre on centre, and pin.', 'Die Vorderteile Mitte auf Mitte übereinanderlegen und stecken.'], [`Sew the loops to the ${which[0]} front (seen by the wearer) and the other halves opposite, at the marks.`, `Die Schlaufen auf das ${which[1]} Vorderteil nähen (von der Trägerin oder dem Träger aus gesehen), die Gegenstücke gegenüber an die Markierungen.`]] : [
      [`The ${which[0]} front lies on top, seen by the wearer. Mark the buttonholes on it, ${mm(slot)} long${ys.length > 1 ? `, one every ${mm(ys[1] - ys[0])}` : ''}.`, `Das ${which[1]} Vorderteil liegt oben (von der Trägerin oder dem Träger aus gesehen). Darauf die Knopflöcher markieren, ${mm(slot)} lang${ys.length > 1 ? `, alle ${mm(ys[1] - ys[0])} eines` : ''}.`],
      ['Sew a test buttonhole on a scrap with interfacing. Then sew the real ones and cut them open; a pin across the end stops you from cutting too far.', 'Auf einem Rest mit Vlieseline ein Probeknopfloch nähen. Dann die richtigen nähen und aufschneiden; eine quer gesteckte Nadel am Ende verhindert, dass du zu weit schneidest.'],
      ['Close the front, mark through the holes and sew on the buttons.', 'Die Front schließen, durch die Löcher markieren und die Knöpfe annähen.'],
      more > 0 && [`Leave the upper ${mm(more)} of the front crotch seam open as well, so that you can step in. Close it with press studs.`, `Auch die oberen ${mm(more)} der vorderen Schrittnaht offen lassen, damit du einsteigen kannst. Dort mit Druckknöpfen schließen.`],
      has(o.cuff, 'band') && ['Do the same on the cuffs, one button each.', 'An den Manschetten genauso, je ein Knopf.'],
    ])
  }
  if (o.front === 'zip') {
    const l = Math.max(50, Math.round((u.endY - top + (o.hem === 'rib' && !joined ? o.hemH : 0) + more) / 10) * 10)
    b.need(joined ? [`Zip, ${mm(l)} long`, `Reißverschluss, ${mm(l)} lang`] : [`Open-ended zip, ${mm(l)} long`, `Teilbarer Reißverschluss, ${mm(l)} lang`]); b.need(['Zip foot for the machine', 'Reißverschlussfuß für die Maschine'])
    b.extra({ k: 'zip', panel: 'front', pts: [pt(0, top + 2), pt(0, u.endY - 1)] })
    if (more) b.extra({ k: 'zip', panel: 'legFrontR', pts: [pt(0, 2), pt(0, more)] })
    b.step(joined ? 172 : 60, 'zip', ['Sew in the zip', 'Reißverschluss einnähen'], [
      more > 0 && [`Leave the upper ${mm(more)} of the front crotch seam open: the zip runs on into the trousers.`, `Die oberen ${mm(more)} der vorderen Schrittnaht offen lassen: Der Reißverschluss reicht bis in die Hose.`],
      ['Press the front edges 1.5 cm to the wrong side.', 'Die vorderen Kanten 1,5 cm auf links bügeln.'],
      [`Open the zip. Pin one half under each front edge so that the fold lies right beside the teeth. The zip is ${mm(l)} long; shorten it at the top if needed.`, `Den Reißverschluss öffnen. Je eine Hälfte so unter die Kante stecken, dass der Bruch direkt neben den Zähnchen liegt. Er ist ${mm(l)} lang; bei Bedarf oben kürzen.`],
      ['Sew 5 mm from the fold with the zip foot. Close the zip and check that hem and neckline meet before you sew the second side.', 'Mit dem Reißverschlussfuß 5 mm neben dem Bruch nähen. Den Reißverschluss schließen und prüfen, ob Saum und Ausschnitt aufeinandertreffen, bevor du die zweite Seite nähst.'],
    ], { pieces: ['front'], edges: ['front'] })
  }
  if (o.front === 'lace' || o.back === 'lace') {
    const front = o.front === 'lace', y1 = Math.min(u.endY, u.waistY + 15)
    b.extra({ k: 'lacing', panel: front ? 'front' : 'back', x: 12 * s, y0: (front ? top : u.neckBack) + 12, y1: y1 - 8, gap: 26 * s })
    const n = Math.max(3, Math.round((y1 - (front ? top : u.neckBack)) / (26 * s)))
    b.need([`${2 * n} eyelets, 5 mm, and ${mm(n * 160 * s + 600)} of cord or ribbon`, `${2 * n} Ösen, 5 mm, und ${mm(n * 160 * s + 600)} Kordel oder Band`])
    b.step(92, 'lacing', ['Set the eyelets and lace up', 'Ösen setzen und schnüren'], [[`Mark ${n} eyelets on each side, 12 mm from the edge and about ${mm(26 * s)} apart.`, `Auf jeder Seite ${n} Ösen markieren, 12 mm von der Kante und etwa ${mm(26 * s)} auseinander.`], ['Punch the holes through all layers, set the eyelets and thread the cord crosswise from the top.', 'Die Löcher durch alle Lagen stanzen, Ösen einschlagen und die Kordel von oben über Kreuz einziehen.']])
  }
  if (o.back === 'zip' || o.back === 'buttons') {
    const l = Math.round((Math.min(u.endY + (o.lower === 'none' ? 0 : 180), u.waistY + 180 * s) - u.neckBack) / 50) * 50
    if (o.back === 'zip') { b.need([`Concealed zip, ${mm(l)} long`, `Nahtverdeckter Reißverschluss, ${mm(l)} lang`]); b.need(['Foot for concealed zips', 'Fuß für nahtverdeckte Reißverschlüsse']) }
    else b.need([`${Math.round(l / 50)} small buttons and elastic loops for the back`, `${Math.round(l / 50)} kleine Knöpfe und Gummischlaufen für den Rücken`])
    b.extra({ k: 'line', panel: 'back', pts: [pt(0, u.neckBack), pt(0, u.endY)], seam: true })
    if (o.back === 'buttons') b.extra({ k: 'buttons', panel: 'back', at: Array.from({ length: Math.round((Math.min(u.endY, u.waistY) - u.neckBack) / 50) }, (_, i) => pt(0, u.neckBack + 14 + i * 50)), size: 10, slot: 0 })
    b.step(joined ? 172 : 50, 'backZip', o.back === 'zip' ? ['Sew in the back zip', 'Rückenreißverschluss einnähen'] : ['Close the back with buttons', 'Rücken mit Knöpfen schließen'], o.back === 'zip' ? [
      ['Press the allowances at centre back to the wrong side and open them again.', 'Die Nahtzugaben der hinteren Mitte auf links bügeln und wieder aufklappen.'],
      ['Lay the open zip on the right side, teeth on the crease, and sew close to the teeth from the top down. Do the second side the same way.', 'Den geöffneten Reißverschluss rechts auf rechts legen, Zähnchen auf den Bruch, und von oben dicht an den Zähnchen entlangnähen. Die zweite Seite genauso.'],
      ['Close the zip and sew the rest of the centre back seam below it.', 'Den Reißverschluss schließen und die restliche hintere Mittelnaht darunter nähen.'],
    ] : [['Turn the centre back edges under and sew elastic loops to one side, every 5 cm.', 'Die hinteren Kanten umschlagen und an eine Seite alle 5 cm eine Gummischlaufe nähen.'], ['Sew the buttons to the other side, opposite the loops.', 'Die Knöpfe an der anderen Seite gegenüber den Schlaufen annähen.']], { pieces: ['back'], edges: ['centre'] })
  }
}

function checks(b: Build, u: Upper, x: { body: number; chestF: number; waistF: number; hipF: number; hemWidth: number; hemY: number; joined: boolean }) {
  const { o, w } = b, closed = !u.split && o.back === 'plain', give = b.cloth.knit ? o.stretch / 100 : 0.02
  if (closed) {
    const neck = 2 * (u.neckLen.front + u.neckLen.back) * (1 + give * 1.4) + (o.front === 'placket' ? 2 * o.placketLen : 0)
    if (neck < w.head + 15 && o.cut !== 'square') b.check('error', 'headTight', [`The head will not fit through: the neckline opens to ${mm(neck)}, the head needs ${mm(w.head)}. Make the neckline wider or deeper, or choose an opening.`, `Der Kopf passt nicht hindurch: Der Ausschnitt öffnet sich auf ${mm(neck)}, der Kopf braucht ${mm(w.head)}. Mach den Ausschnitt weiter oder tiefer oder wähle eine Öffnung.`])
    const narrow = Math.min(x.waistF, x.joined ? x.waistF : x.hipF) * (1 + give), over = w.chest + 20
    if (!b.cloth.knit && narrow < over * 0.97) b.check('error', 'overChest', [`Without an opening this garment cannot be pulled over the chest: it is ${mm(narrow)} wide at the waist. Choose a zip, or follow the waist less.`, `Ohne Öffnung geht dieses Teil nicht über die Brust: An der Taille ist es ${mm(narrow)} weit. Wähle einen Reißverschluss oder folge der Taille weniger.`])
  }
  const need = Math.max(w.chest / x.chestF, w.waist / x.waistF, x.joined ? 0 : x.body / x.hipF) - 1
  if (need > give * 0.55 + 0.001) b.check('error', 'tight', [`This is too tight for the fabric. Add at least ${mm(need * w.chest)} of width.`, `Das ist für den Stoff zu eng. Gib mindestens ${mm(need * w.chest)} Weite dazu.`])
  const reach = (x.hemY - u.waistY) / w.waistH
  if (!x.joined && !u.split && reach > 0.5 && !o.slit) { const step = (620 + Math.max(0, reach - 0.35) * 1100) * (w.child ? w.height / 1700 : 1), gives = x.hemWidth * (1 + give * 0.5); if (gives < step) b.check('warn', 'hemNarrow', [`The hem is narrow for walking at this length. Add about ${mm(step - gives)} of hem width, or a slit.`, `Der Saum ist bei dieser Länge eng zum Gehen. Gib etwa ${mm(step - gives)} Saumweite dazu oder einen Schlitz.`]) }
}

function steps(b: Build, u: Upper, x: { useDarts: boolean; withBust: boolean; yoked: boolean; faced: boolean; shirtBand: boolean; needBackFacing: boolean; buttonsOn: boolean; gatherCap: boolean; joined: boolean; bare: boolean; ribH: number; edgeLow: boolean }) {
  const { o } = b, sa = mm(o.sa), knit = b.cloth.knit
  if (x.useDarts || x.withBust) b.step(14, 'darts', ['Sew the darts', 'Abnäher nähen'], [
    ['Fold each dart right sides together so that its lines lie on top of each other, and pin.', 'Jeden Abnäher rechts auf rechts so falten, dass die Linien aufeinanderliegen, und stecken.'],
    ['Sew towards the tip. Let the last stitches run along the fold and knot the threads by hand.', 'Zur Spitze hin nähen. Die letzten Stiche im Bruch auslaufen lassen und die Fäden von Hand verknoten.'],
    x.withBust && ['Press the bust darts downwards.', 'Die Brustabnäher nach unten bügeln.'],
    x.useDarts && ['Press the waist darts towards the middle.', 'Die Taillenabnäher zur Mitte bügeln.'],
  ], { pieces: ['front', 'back'] })
  if (x.shirtBand) b.step(20, 'frontBand', ['Make the button bands', 'Knopfleisten arbeiten'], [[`Turn each front edge to the wrong side twice, ${mm(2 * u.ext)} each time, and press.`, `Jede vordere Kante zweimal je ${mm(2 * u.ext)} auf links umschlagen und bügeln.`], ['Sew close to the inner fold. Three layers of fabric now carry the buttons, so no interfacing is needed.', 'Knapp neben dem inneren Bruch absteppen. Nun tragen drei Stofflagen die Knöpfe, Vlieseline ist nicht nötig.']], { pieces: ['front'], edges: ['front'] })
  if (x.yoked) b.step(24, 'yoke', ['Sew on the yoke', 'Passe annähen'], [['Lay the back between the two yoke pieces, right sides of the yokes inside, and sew all three layers.', 'Das Rückenteil zwischen die beiden Passenteile legen, rechte Seiten der Passen innen, und alle drei Lagen zusammennähen.'], [`Press the yokes up. Sew the shoulders of the outer yoke to the fronts with ${sa} allowance, then turn the inner yoke under and sew it down over the seam.`, `Die Passen nach oben bügeln. Die Schultern der äußeren Passe mit ${sa} Zugabe an die Vorderteile nähen, dann die innere Passe einschlagen und über der Naht feststeppen.`]], { pieces: ['back', 'yoke'], edges: ['yoke'] })
  else b.step(24, 'shoulders', ['Close the shoulders', 'Schulternähte schließen'], [['Lay front and back right sides together and pin the shoulders.', 'Vorder- und Rückenteil rechts auf rechts legen und die Schultern stecken.'], [`Sew both shoulder seams with ${sa} allowance and press them ${knit ? 'to the back' : 'open'}.`, `Beide Schulternähte mit ${sa} Zugabe nähen und ${knit ? 'nach hinten' : 'auseinander'}bügeln.`], knit && ['Sew a strip of the selvedge into the seam so that the shoulders do not stretch.', 'Einen Streifen der Webkante mitfassen, damit die Schultern nicht ausleiern.']], { pieces: ['front', 'back'], edges: ['shoulder'] })
  if (x.faced || x.needBackFacing) b.step(34, 'facings', ['Sew on the facings', 'Belege annähen'], [
    ['Sew the facings together at the shoulders, right sides facing. Neaten their free outer edge.', 'Die Belege an den Schultern rechts auf rechts zusammennähen. Die freie Außenkante versäubern.'],
    x.edgeLow || o.collar !== 'none' ? ['Lay the facing on the garment, right sides together, with the collar between them, and sew neckline and front edges in one go.', 'Den Beleg rechts auf rechts auf das Kleidungsstück legen, der Kragen liegt dazwischen. Halsausschnitt und vordere Kanten in einem Zug nähen.'] : u.split ? ['Lay the facing on the garment, right sides together, and sew neckline and front edges in one go.', 'Den Beleg rechts auf rechts auflegen und Halsausschnitt und vordere Kanten in einem Zug nähen.'] : ['Lay the facing on the neckline, right sides together, and sew all round.', 'Den Beleg rechts auf rechts auf den Ausschnitt legen und rundherum nähen.'],
    ['Clip the curves, trim corners, turn the facing to the inside and press. Sew it to the allowances close to the seam so that it stays inside.', 'Rundungen einschneiden, Ecken zurückschneiden, Beleg nach innen wenden und bügeln. Ihn knapp neben der Naht auf die Zugaben steppen, damit er innen bleibt.'],
  ], { pieces: [x.faced ? 'frontFacing' : 'neckFacing', 'backFacing'], edges: ['neckline', 'front', 'lapel', 'roll'] })
  if (!x.bare) {
    b.step(40, 'sleeves', ['Set in the sleeves', 'Ärmel einsetzen'], [
      x.gatherCap && ['Sew two rows of the longest stitch along the top of the sleeve between the notches and pull them up until it fits the armhole.', 'Oben am Ärmel zwischen den Knipsen zwei Reihen mit dem längsten Stich nähen und so weit einkräuseln, bis er in das Armloch passt.'],
      ['Lay the sleeve on the open armhole, right sides together. The middle of the sleeve meets the shoulder seam, one notch the front, two notches the back.', 'Den Ärmel rechts auf rechts an das offene Armloch legen. Die Ärmelmitte trifft auf die Schulternaht, ein Knips auf das Vorderteil, zwei Knipse auf das Rückenteil.'],
      [`Pin from the middle outwards and sew with ${sa} allowance. Ease in the little extra length without folds.`, `Von der Mitte nach außen stecken und mit ${sa} Zugabe nähen. Die kleine Mehrweite ohne Falten einhalten.`],
    ], { pieces: ['front', 'sleeve', 'back'], edges: ['armhole', 'capFront', 'capBack'] })
    if (o.cuff === 'band') b.step(44, 'sleeveSlit', ['Bind the sleeve slits', 'Ärmelschlitze einfassen'], [['Cut a slit 8 cm deep at the lower edge of each sleeve, a quarter of the width in from the back seam.', 'An der Unterkante jedes Ärmels einen 8 cm tiefen Schlitz einschneiden, ein Viertel der Breite von der hinteren Naht entfernt.'], ['Open the slit to a straight line, sew the strip along it, fold it over the edge and sew it down.', 'Den Schlitz zu einer geraden Linie aufziehen, den Streifen annähen, um die Kante legen und feststeppen.']], { pieces: ['sleeve', 'slitBinding'] })
  }
  b.step(54, 'sides', x.bare ? ['Close the sides', 'Seitennähte schließen'] : ['Close sides and sleeves', 'Seiten und Ärmel schließen'], [
    ['Lay front and back right sides together and match armhole, waist and hem.', 'Vorder- und Rückenteil rechts auf rechts legen, Armloch, Taille und Saum treffen aufeinander.'],
    x.bare ? [`Sew both side seams with ${sa} allowance.`, `Beide Seitennähte mit ${sa} Zugabe nähen.`] : [`Sew in one go from the sleeve end round the corner to the hem, with ${sa} allowance.`, `In einem Zug vom Ärmelende um die Ecke bis zum Saum nähen, mit ${sa} Zugabe.`],
    o.slit > 0 && !x.joined && [`Stop ${mm(o.slit)} above the hem for the side slits. Press the allowances there to the inside and sew them down.`, `Für die Seitenschlitze ${mm(o.slit)} über dem Saum aufhören. Die Zugaben dort nach innen bügeln und feststeppen.`],
    ['Try it on now: this is the moment to take in the sides.', 'Jetzt anprobieren: Hier lassen sich die Seiten noch enger nähen.'],
  ], { pieces: x.bare ? ['front', 'back'] : ['front', 'sleeve', 'back'], edges: ['side', 'underFront', 'underBack'] })
  if (x.bare && !knit) {
    b.step(58, 'armholes', ['Finish the armholes', 'Armlöcher versäubern'], [[`Cut two bias strips 4 cm wide and ${mm(b.len('front', 'armhole') + b.len('back', 'armhole') + 30)} long, or use ready-made bias tape.`, `Zwei Schrägstreifen schneiden, 4 cm breit und ${mm(b.len('front', 'armhole') + b.len('back', 'armhole') + 30)} lang, oder fertiges Schrägband nehmen.`], ['Sew the strip to the right side of the armhole, clip the curve, turn it completely to the inside and sew it down.', 'Den Streifen rechts auf rechts an das Armloch nähen, die Rundung einschneiden, ganz nach innen klappen und feststeppen.']], { pieces: ['front', 'back'], edges: ['armhole'] })
    b.need(['Bias tape for the armholes, or strips of the main fabric cut on the bias', 'Schrägband für die Armlöcher oder Schrägstreifen aus dem Oberstoff'])
  } else if (x.bare) b.step(58, 'armholes', ['Finish the armholes', 'Armlöcher versäubern'], [['Cut two strips of the fabric, 4 cm wide and as long as 9/10 of each armhole, and sew them into rings.', 'Zwei Streifen aus dem Stoff schneiden, 4 cm breit und so lang wie 9/10 des Armlochs, und zu Ringen nähen.'], ['Fold them lengthwise, stretch them evenly into the armholes and sew. Press the allowance inwards.', 'Längs falten, gleichmäßig gedehnt in die Armlöcher nähen. Die Zugabe nach innen bügeln.']], { pieces: ['front', 'back'], edges: ['armhole'] })
  if (o.cuff === 'band' && !x.bare) b.step(62, 'cuffs', ['Sew on the cuffs', 'Manschetten annähen'], [['Iron interfacing to the cuffs. Fold them lengthwise, right sides together, sew the short ends, turn and press.', 'Vlieseline auf die Manschetten bügeln. Längs rechts auf rechts falten, die kurzen Enden nähen, wenden und bügeln.'], ['Gather or pleat the sleeve end to the length of the cuff. Leave 2 cm of the cuff standing out on the back side for the button.', 'Das Ärmelende auf die Länge der Manschette einkräuseln oder in Falten legen. Auf der hinteren Seite 2 cm der Manschette für den Knopf überstehen lassen.'], ['Sew the outer layer to the sleeve, turn the inner layer under and sew it down.', 'Die äußere Lage an den Ärmel nähen, die innere einschlagen und feststeppen.']], { pieces: ['sleeve', 'cuff'], edges: ['rib', 'top'] })
  if (o.cuff === 'rib' && !x.bare || (x.ribH && o.hem === 'rib')) b.step(62, 'ribs', ['Sew on the ribbing', 'Bündchen annähen'], [['Sew the short ends of each ribbing strip together and fold it lengthwise, wrong sides together.', 'Die kurzen Enden jedes Bündchenstreifens zusammennähen und ihn längs links auf links falten.'], ['Mark quarters on ribbing and garment. Pin right sides together and stretch the ribbing evenly while you sew.', 'Viertel an Bündchen und Kleidungsstück markieren. Rechts auf rechts stecken und das Bündchen beim Nähen gleichmäßig dehnen.'], u.split && ['With an open front the hem ribbing stays open too: close its ends level with the front edges.', 'Bei offener Front bleibt auch das Saumbündchen offen: Die Enden bündig mit den vorderen Kanten schließen.']], { pieces: ['cuff', 'waistband'].filter((i) => b.pieces.some((p) => p.id === i)), edges: ['top', 'bottom'] })
  if (x.ribH && o.hem === 'band') b.step(64, 'hemBand', ['Sew on the hem band', 'Saumbund annähen'], [['Iron interfacing to the band and fold it lengthwise.', 'Vlieseline auf den Bund bügeln und ihn längs falten.'], ['Gather the lower edge of the garment a little, sew the outer layer of the band to it, turn the inner layer under and sew it down.', 'Die Unterkante leicht einkräuseln, die äußere Bundlage annähen, die innere einschlagen und feststeppen.']], { pieces: ['waistband'], edges: ['top'] })
  const hems = !x.joined && !x.ribH, sleeveHem = !x.bare && (o.cuff === 'hem' || o.cuff === 'elastic')
  if (b.pieces.some((p) => p.edges.some((e) => e.name === 'tails'))) b.step(78, 'tails', ['Hem the front edges of the tails', 'Vordere Kanten der Schöße säumen'], [['Below the facing, turn the front edge to the inside by 1.5 cm and press. Clip the allowance at the corners and curves so that it lies flat.', 'Unterhalb des Belegs die vordere Kante 1,5 cm nach innen bügeln. Die Zugabe an Ecken und Rundungen einschneiden, damit sie flach liegt.'], ['Sew it down by hand with small stitches, or catch it in the lining.', 'Mit kleinen Handstichen annähen oder im Futter mitfassen.']], { pieces: ['front'], edges: ['tails'] })
  if (hems || sleeveHem) b.step(80, 'hems', ['Sew the hems', 'Säume nähen'], [
    hems && o.hem === 'hem' && [`Turn up ${mm(o.hemDepth)} at the lower edge${knit ? '' : ', fold the raw edge under'}, press and sew.`, `An der Unterkante ${mm(o.hemDepth)} umschlagen${knit ? '' : ', die Schnittkante einschlagen'}, bügeln und nähen.`],
    sleeveHem && o.cuff === 'hem' && [`Do the same at the sleeves, ${mm(o.hemDepth)}.`, `An den Ärmeln genauso, ${mm(o.hemDepth)}.`],
    ((hems && o.hem === 'elastic') || (sleeveHem && o.cuff === 'elastic')) && ['Turn up 2.5 cm for the elastic, sew it down but leave a gap, draw in the elastic, sew its ends together and close the gap.', 'Für das Gummiband 2,5 cm umschlagen, feststeppen und eine Lücke lassen. Gummiband einziehen, die Enden zusammennähen und die Lücke schließen.'],
    knit && ['Use a twin needle or a narrow zigzag so that the hem can stretch.', 'Eine Zwillingsnadel oder schmalen Zickzackstich nehmen, damit der Saum dehnbar bleibt.'],
  ], { pieces: [...(hems ? ['front', 'back'] : []), ...(sleeveHem ? ['sleeve'] : [])], edges: ['hem'] })
  void along
}
