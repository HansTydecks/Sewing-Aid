import { bisect } from '../../pattern/geom'
import type { Edge, Mark } from '../../pattern/piece'
import { sideCurve } from '../curves'
import type { Seam } from '../types'
import { add, bezier, Build, clamp, curve, flipX, length, lerp, line, mirrorPanel, mm, pt, sewer, unit, sub, mul, whole, type Pt } from './build'
import { has } from './options'
import type { Upper } from './upper'
import { waistEnd, type Lower } from './waist'

/** Body width round one leg, t from the crotch (0) to the floor (1). */
function legAt(b: Build, t: number) {
  const { w } = b, k = [[0, w.thigh], [0.45, w.knee], [0.62, w.calf], [0.92, w.ankle], [1, w.ankle]]
  const i = Math.max(1, k.findIndex((q) => q[0] >= t)), a = k[i - 1], c = k[i]
  return a[1] + ((c[1] - a[1]) * (t - a[0])) / (c[0] - a[0] || 1)
}

export function legs(b: Build, up?: Upper): Lower {
  const { w, o } = b, s = w.child ? w.height / 1700 : 1, sa = o.sa, knit = b.cloth.knit, joined = !!up && !o.apart
  const soft = o.waistEnd === 'elastic' || o.waistEnd === 'drawstring' || o.waistEnd === 'tie'
  // ---- Heights from the upper edge of the leg pieces
  const bandH = joined ? 0 : o.bandH, lowered = (joined ? -o.seamUp : Math.max(0, -Math.min(0, o.riseAdj))), from = lowered + bandH
  const crotch = w.rise + 12 * s + Math.max(0, o.hipEase) * 0.08 + Math.max(0, o.riseAdj) - from, hy = Math.min(crotch - 35 * s, Math.max(30 * s, w.hipDepth * 0.95 - from))
  const long = Math.max(25 * s, (o.legLen / 100) * w.inseam - Math.max(0, o.riseAdj)), cuffed = o.legEnd === 'rib' || o.legEnd === 'band', ch = cuffed ? o.legEndH : 0, hemY = crotch + Math.max(20 * s, long - ch)
  const kneeY = crotch + w.inseam * 0.45 - Math.max(0, o.riseAdj) * 0.5
  // ---- Widths
  const give = knit ? o.stretch / 100 : 0.01
  const hipF = Math.max(w.hip + o.hipEase, soft && !joined && !knit ? w.hip + 40 * s : 0), firmW = w.waist + 12 + (w.hip - w.waist) * clamp(lowered / Math.max(1, w.hipDepth), 0, 1)
  const waistF = joined ? 2 * (up!.bottom.front + up!.bottom.back) : soft ? Math.min(hipF, Math.max(w.waist * 1.02, (w.hip + 15) / (1 + give * 0.7), hipF - 200 * s)) : firmW
  const thighF = w.thigh + Math.max(o.hipEase * 0.55, knit ? -w.thigh * 0.12 : 25), FW = hipF / 4 - 5 * s, BW = hipF / 4 + 5 * s
  const extF = Math.max(hipF / 21, 18 * s), extB = Math.max(hipF / 10.5, thighF - (FW + BW + extF), 30 * s)
  const t = (hemY - crotch) / w.inseam, hemC0 = Math.max(legAt(b, t) + o.hemEase, legAt(b, t) * (knit ? 0.82 : 1.02)), hasKnee = hemY > kneeY + 60 * s
  const top = FW + BW + extF + extB, kneeC = hasKnee ? Math.max(w.knee + o.kneeEase, w.knee * (knit ? 0.85 : 1.04)) : 0
  // A long leg without an opening has to let the heel through.
  const heel = (w.foot * 1.32) / (1 + give * 1.2) + 4, tightEnd = long / w.inseam > 0.8 && o.legEnd !== 'rib' && hemC0 < heel, hemC = tightEnd ? heel : hemC0
  const hemAt = Math.min(hemC, o.legEnd === 'hem' || o.legEnd === 'turnup' ? 1e9 : Math.max(hemC, top * 0.5))
  // ---- How the surplus between hips and waist is taken in
  const make = (front: boolean) => {
    const W = front ? FW : BW, ext = front ? extF : extB, want = joined ? (front ? up!.bottom.front : up!.bottom.back) : waistF / 4, D = Math.max(0, W - want), tilt = soft && !joined ? (front ? 0 : 12 * s) : Math.min(front ? 8 * s : 26 * s, D * (front ? 0.15 : 0.4)), side = Math.min(D - tilt, 24 * s)
    const rest = D - tilt - Math.max(0, side), gather = knit || soft, dart = rest > 7 && !gather ? Math.min(rest, front ? 30 : 60) : 0, spread = gather || joined ? rest - dart : rest - dart
    const pleat = front ? o.pleats * 28 * s : 0, xs = tilt + want + dart + spread + pleat
    const rise = front ? 0 : 22 * s, c = (W - ext) / 2, share = front ? -6 * s : 6 * s, kHalf = kneeC / 4 + share / 2, hHalf = hemAt / 4 + share / 2, hemHalf = Math.max(20 * s, hHalf)
    const outerAt = (shell: boolean) => { const q = sideCurve([pt(tilt + want + (shell ? 0 : xs - tilt - want), 0), pt(W + (shell ? 0 : Math.max(0, pleat * 0.5)), hy), ...(hasKnee ? [pt(c + kHalf, kneeY)] : []), pt(c + hemHalf, hemY)]); return q }
    const tip = (y: number) => pt(-ext, y)
    const inner = (y: number): Pt[] => { const to = hasKnee ? pt(c - kHalf, kneeY) : pt(c - hemHalf, hemY), a = tip(y), first = bezier(a, pt(a.x + (to.x - a.x) * 0.45, a.y + (to.y - a.y) * 0.28), pt(to.x - (hasKnee ? (c - hemHalf - to.x) * 0.15 : 0), a.y + (to.y - a.y) * 0.68), to, 24); return hasKnee ? [...first, ...bezier(to, pt(to.x + (c - hemHalf - to.x) * 0.2, lerp(to, pt(0, hemY), 0.35).y), pt(c - hemHalf, lerp(to, pt(0, hemY), 0.7).y), pt(c - hemHalf, hemY), 14).slice(1)] : first }
    const waist0 = pt(tilt, -rise)
    const fork = (y: number): Pt[] => { const knee = pt(front ? 0 : 4 * s, hy + (crotch - hy) * 0.25); return [tip(y), ...bezier(tip(y), pt(-ext * 0.42, y - (front ? 2 : 6) * s), pt(knee.x - (front ? 0 : 3 * s), y - (crotch - knee.y) * 0.45), knee, 26).slice(1), waist0] }
    return { W, tilt, want, dart, pleat, xs, rise, c, outerAt, inner, fork, waist0, hemHalf, hem: [pt(c + hemHalf, hemY), pt(c - hemHalf, hemY)] as [Pt, Pt] }
  }
  const f = make(true), k = make(false)
  // Both inner leg seams are sewn together, so the back one starts a little lower.
  const lf = length(f.inner(crotch)), yb = bisect((y) => lf - length(k.inner(y)), crotch - 40, Math.min(hemY - 8, crotch + 60))
  const shell: Record<string, Edge[]> = {}, seams: Seam[] = [], sew = sewer(seams), end = cuffed || o.legEnd === 'elastic' ? 'cuff' : 'hem'
  const hemSa = o.legEnd === 'turnup' ? 2 * o.legEndH + 25 : o.legEnd === 'elastic' ? 25 : o.hemDepth
  for (const [q, id, y, name] of [[f, 'legFront', crotch, ['Front leg', 'Vorderhose']], [k, 'legBack', yb, ['Back leg', 'Hinterhose']]] as const) {
    const front = id === 'legFront', waistPts = [q.waist0, pt(q.xs, 0)], marks: Mark[] = []
    const X = (x: number) => lerp(waistPts[0], waistPts[1], (x - q.tilt) / (q.xs - q.tilt))
    if (q.dart) { const n = q.dart > 32 ? 2 : 1; for (let i = 0; i < n; i++) { const m = q.tilt + (q.xs - q.tilt) * (n === 1 ? 0.5 : 0.36 + i * 0.3), d = q.dart / n / 2; marks.push({ kind: 'dart', a: X(m - d), tip: pt(m + (front ? 0 : 4), Math.min(hy - 30 * s, (front ? 85 : 115) * s)), b: X(m + d) }); for (const g of [1, -1]) b.extra({ k: 'line', panel: id + (g > 0 ? 'R' : 'L'), pts: [pt((m - q.dart / 2) * g, 2), pt(m * g, Math.min(hy - 30 * s, (front ? 85 : 115) * s))], seam: true }) } }
    for (let i = 0; i < (front ? o.pleats : 0); i++) { const m = q.tilt + (q.xs - q.tilt) * (0.42 + i * 0.25); marks.push({ kind: 'line', from: X(m), to: pt(m, 60 * s) }, { kind: 'line', from: X(m + 28 * s), to: pt(m + 28 * s, 60 * s) }); for (const g of [1, -1]) b.extra({ k: 'line', panel: id + (g > 0 ? 'R' : 'L'), pts: [pt((m - 14 * s * i) * g, 2), pt(q.c * g, hy + 60 * s)], seam: true }) }
    b.piece(id, [line('waist', waistPts[0], waistPts[1], sa), curve('side', q.outerAt(false), sa), { ...line(end, q.hem[0], q.hem[1], end === 'hem' || o.legEnd === 'elastic' ? hemSa : sa), hem: end === 'hem' || o.legEnd === 'elastic' }, curve('inseam', [...q.inner(y)].reverse(), sa), curve('crotch', q.fork(y), sa)], {
      name, count: 2, pair: true, marks, labelAt: pt(q.c + 10 * s, crotch * 0.72), grain: [pt(q.c, Math.min(crotch + 15 * s, hemY - 20 * s)), pt(q.c, hemY - 10 * s)].map((v, i) => (hemY - crotch < 120 * s ? pt(q.c - 20 * s, i ? crotch : hy * 0.5) : v)) as [Pt, Pt],
      notches: [{ edge: 'side', at: hy, double: !front }, ...(hasKnee ? [{ edge: 'inseam', at: hemY - kneeY, double: !front }] : []), { edge: 'crotch', at: length(q.fork(y)) * 0.35, double: !front }],
    })
    const sh: Edge[] = [line('waist', q.waist0, pt(q.tilt + q.want, 0), 0), curve('side', q.outerAt(true), 0), line(end, q.hem[0], q.hem[1], 0), curve('inseam', [...q.inner(y)].reverse(), 0), curve('crotch', q.fork(y), 0)]
    shell[id + 'R'] = sh; shell[id + 'L'] = mirrorPanel(sh)
  }
  for (const g of ['R', 'L']) { sew('legFront' + g, 'side', 'legBack' + g, 'side'); sew('legFront' + g, 'inseam', 'legBack' + g, 'inseam') }
  sew('legFrontR', 'crotch', 'legFrontL', 'crotch', true); sew('legBackR', 'crotch', 'legBackL', 'crotch', true)

  // ---- Lower end of the legs
  const around = f.hemHalf * 2 + k.hemHalf * 2, there = legAt(b, clamp(long / w.inseam, 0, 1)), ring = end === 'cuff' ? Math.min(around * 0.97, Math.max(o.legEnd === 'band' ? Math.max(there * 1.06, heel) : there * (o.legEnd === 'rib' ? 0.98 : 1.06), around * (o.legEnd === 'rib' ? 0.55 : 0.4))) : 0
  if (end === 'cuff') {
    const h = ch || 20, a = (ring * f.hemHalf) / (f.hemHalf + k.hemHalf)
    if (cuffed) b.strip('legCuff', o.legEnd === 'rib' ? ['Leg cuff', 'Beinbündchen'] : ['Leg band', 'Beinbund'], ring, 2 * h, { count: 2, cloth: o.legEnd === 'rib' ? 'rib' : 'main', crease: true })
    else b.need([`Elastic for the legs, 10 mm wide, 2 × ${mm(ring + 20)}`, `Gummiband für die Beine, 10 mm breit, 2 × ${mm(ring + 20)}`])
    // Once round the leg from the inner seam: first the front, then the back.
    const tube: Edge[] = [line('front', pt(0, 0), pt(a, 0), 0), line('back', pt(a, 0), pt(ring, 0), 0), line('end', pt(ring, 0), pt(ring, h), 0), line('open', pt(ring, h), pt(0, h), 0), line('start', pt(0, h), pt(0, 0), 0)]
    shell.cuffLegR = tube; shell.cuffLegL = mirrorPanel(tube)
    for (const g of ['R', 'L']) { sew('legFront' + g, 'cuff', 'cuffLeg' + g, 'front', true); sew('legBack' + g, 'cuff', 'cuffLeg' + g, 'back'); sew('cuffLeg' + g, 'start', 'cuffLeg' + g, 'end', true) }
  }

  const hipDown = pt(0, hy), tops = { front: f.want, back: k.want }
  const low: Lower = { shell, seams, top: tops, from, lowered: joined ? 0 : from, hipY: hy, endY: hemY, panels: { front: ['legFrontR', 'legFrontL'], back: ['legBackR', 'legBackL'] }, halfAt: (y, front) => { const q = (front ? f : k).outerAt(true), i = Math.max(1, q.findIndex((p) => p.y >= y)); return lerp(q[i - 1], q[i], clamp((y - q[i - 1].y) / (q[i].y - q[i - 1].y || 1), 0, 1)).x }, centreAt: () => 0, legs: true, waist: waistF, hip: hipF, crotch }
  void hipDown

  // ---- Steps
  const S = mm(sa)
  if (f.dart || k.dart || o.pleats) b.step(114, 'legDarts', ['Sew darts and pleats', 'Abnäher und Falten nähen'], [(f.dart || k.dart) ? ['Fold the darts right sides together, sew towards the tip and press them to the middle.', 'Die Abnäher rechts auf rechts falten, zur Spitze hin nähen und zur Mitte bügeln.'] : null, o.pleats ? ['Lay each front pleat along its marks towards the side seam and sew it down within the allowance.', 'Jede Bundfalte an den Markierungen zur Seitennaht hin legen und innerhalb der Zugabe feststeppen.'] : null], { pieces: ['legFront', 'legBack'] })
  b.step(124, 'legSides', ['Sew the legs', 'Beine nähen'], [['Lay one front and one back leg right sides together.', 'Je eine Vorder- und eine Hinterhose rechts auf rechts legen.'], [`Sew the side seam and the inner leg seam with ${S} allowance, matching the notches. Press the seams ${knit ? 'to the back' : 'open'}.`, `Seitennaht und innere Beinnaht mit ${S} Zugabe nähen, Knipse aufeinander. Die Nähte ${knit ? 'nach hinten' : 'auseinander'}bügeln.`]], { pieces: ['legFront', 'legBack'], edges: ['side', 'inseam'] })
  b.step(128, 'crotch', ['Close the crotch seam', 'Schrittnaht schließen'], [['Turn one leg right side out and slide it into the other, so that right sides face each other.', 'Ein Bein auf rechts wenden und in das andere schieben, sodass die rechten Seiten aufeinanderliegen.'], [o.waistEnd === 'fly' && !joined ? 'Match the inner leg seams and sew from the back waist round to the lower end of the fly.' : 'Match the inner leg seams and sew the whole curve from front waist to back waist.', o.waistEnd === 'fly' && !joined ? 'Die inneren Beinnähte treffen aufeinander. Von der hinteren Taille bis zum unteren Ende des Schlitzes nähen.' : 'Die inneren Beinnähte treffen aufeinander. Die ganze Rundung von der vorderen bis zur hinteren Taille nähen.'], ['Sew a second time 2 mm beside the first seam: this seam carries the most strain.', 'Ein zweites Mal 2 mm daneben nähen: Diese Naht wird am stärksten belastet.'], ['Try it on now and check the seat and the length.', 'Jetzt anprobieren und Sitz und Länge prüfen.']], { pieces: ['legFront', 'legBack'], edges: ['crotch'] })
  b.step(150, 'legHems', cuffed ? ['Sew on the leg cuffs', 'Beinbündchen annähen'] : ['Finish the legs', 'Beine säumen'], [
    cuffed && ['Sew each cuff into a ring and fold it lengthwise, wrong sides together.', 'Jedes Bündchen zum Ring nähen und längs links auf links falten.'],
    cuffed && (o.legEnd === 'rib' ? ['Pin it to the leg end, seam to inner seam, and stretch it evenly while you sew.', 'An das Beinende stecken, Naht auf Innennaht, und beim Nähen gleichmäßig dehnen.'] : ['Gather the leg end to the length of the band and sew the band on.', 'Das Beinende auf die Länge des Bundes einkräuseln und den Bund annähen.']),
    o.legEnd === 'elastic' && ['Turn up 2.5 cm, sew it down but leave a gap, draw in the elastic, sew its ends together and close the gap.', '2,5 cm umschlagen, feststeppen und eine Lücke lassen. Gummiband einziehen, die Enden zusammennähen und die Lücke schließen.'],
    o.legEnd === 'hem' && [`Turn up ${mm(o.hemDepth)}${knit ? '' : ', fold the raw edge under'} and sew.`, `${mm(o.hemDepth)} umschlagen${knit ? '' : ', die Schnittkante einschlagen'} und nähen.`],
    o.legEnd === 'turnup' && [`Sew a hem of 2.5 cm, then fold the leg up twice by ${mm(o.legEndH)} on the outside and fix it with a few stitches at the seams.`, `Einen Saum von 2,5 cm nähen, dann das Bein außen um ${mm(o.legEndH)} hochschlagen und an den Nähten mit ein paar Stichen fixieren.`],
  ], { pieces: cuffed ? ['legFront', 'legBack', 'legCuff'] : ['legFront', 'legBack'], edges: [end, 'top'] })

  // ---- Flat drawing
  const Y = up && joined ? up.waistY - o.seamUp : 0, at = (p: Pt) => pt(p.x, p.y + Y), out = f.outerAt(true), inn = f.inner(crotch).map((p) => pt(Math.max(2, p.x + extF * 0.4), p.y)).filter((p) => p.y > crotch)
  const poly = [pt(0, 0), ...out, pt(Math.max(4, f.hem[1].x), hemY), ...[...inn].reverse(), pt(0, crotch)]
  for (const g of [1, -1]) b.flat.push({ poly: (g > 0 ? poly : flipX(poly)).map(at), fill: 'right', lines: [[pt(0, 0), pt(0, crotch)].map(at)] })
  if (cuffed) for (const g of [1, -1]) { const c = f.c, q = [pt(c - ring / 4, hemY), pt(c + ring / 4, hemY), pt(c + ring / 4, hemY + ch), pt(c - ring / 4, hemY + ch)]; b.flat.push({ poly: (g > 0 ? q : flipX(q)).map(at), fill: o.legEnd === 'rib' ? 'rib' : 'right' }) }

  // ---- Checks
  const scale = w.child ? s : 1
  if (soft && !joined && waistF * (1 + give) < w.hip + 5) b.check('error', 'hipTight', [`The upper edge opens to ${mm(waistF * (1 + give))}, but the hips need ${mm(w.hip)}. Choose more width or a closing.`, `Die Oberkante öffnet sich auf ${mm(waistF * (1 + give))}, die Hüfte braucht ${mm(w.hip)}. Wähle mehr Weite oder einen Verschluss.`])
  if (hipF < w.hip + (knit ? -w.hip * give * 0.45 : 15 * scale)) b.check('error', 'hipNarrow', [`Too tight at the hips for this fabric. Add at least ${mm(w.hip + (knit ? -w.hip * give * 0.45 : 15 * scale) - hipF)}.`, `An der Hüfte zu eng für diesen Stoff. Gib mindestens ${mm(w.hip + (knit ? -w.hip * give * 0.45 : 15 * scale) - hipF)} dazu.`])
  if (tightEnd) b.check('info', 'footNarrow', [`The leg end is ${mm(around)} wide, so that your foot fits through. For a narrower leg, sew in a short zip or slit at the ankle.`, `Das Beinende ist ${mm(around)} weit, damit dein Fuß hindurchpasst. Für ein engeres Bein unten einen kurzen Reißverschluss oder Schlitz einnähen.`])
  Object.assign(b.finished, { hip: hipF, legHem: cuffed ? ring : around, inseam: long, legLength: hemY + ch + from, rise: crotch + from, ...(joined ? {} : { waist: soft ? w.waist : waistF }) })
  waistEnd(b, low, up)
  void add; void unit; void sub; void mul; void whole; void has
  return low
}
