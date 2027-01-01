import { type Edge, type Notch } from '../../pattern/piece'
import { sideCurve } from '../curves'
import { add, bezier, Build, clamp, curve, length, lerp, line, mm, pt, whole, type Pt } from './build'
import { has, type Say } from './options'

/**
 * Close-fitting stretch garments: leotards, swimwear, bands and briefs.
 * y runs down from the neck point of the shoulder, x from the middle to the side; the pattern is smaller than the body.
 */
export function close(b: Build) {
  const { w } = b, o = b.o.top === 'tank' || b.o.top === 'high' ? b.o : { ...b.o, sleeve: 'none' as const }, s = w.child ? w.height / 1700 : 1, male = w.figure === 'male', sa = o.sa, k = 1 - clamp(o.stretch, 0, 80) * 0.0024 + o.ease / w.chest
  const waistY = 22 * s + w.backLength, hipY = waistY + w.hipDepth * 0.95, crotchY = waistY + w.rise, NH = w.neck / 5 - 3 * s, slope = Math.tan((20 * Math.PI) / 180)
  const arm = (w.child ? w.chest * 0.1 + w.height * 0.055 : w.highBust / 10 + (male ? 120 : 105)) + 12 * s, bust = arm + 30 * s, underY = arm + 95 * s, floor = (y: number) => waistY + w.waistH - y
  const q = (v: number) => (v * k) / 4
  const width = sideCurve([pt(q(w.chest), arm), ...(underY < waistY - 30 * s ? [pt(q(w.under) + 2, underY)] : []), pt(q(w.waist), waistY), pt(q(w.hip), hipY), pt(q(w.hip) * 0.98, crotchY)])
  const at = (y: number) => { if (y <= arm) return q(w.chest); const i = Math.max(1, width.findIndex((p) => p.y >= y)); return lerp(width[i - 1], width[i], clamp((y - width[i - 1].y) / (width[i].y - width[i - 1].y || 1), 0, 1)).x }
  const sideBetween = (a: number, z: number) => [pt(at(a), a), ...width.filter((p) => p.y > a + 1 && p.y < z - 1), pt(at(z), z)]
  const steps = { top: [] as Pt[], backTop: [] as Pt[] }, brief = o.low === 'brief' || o.low === 'thong', thong = o.low === 'thong'
  const two = o.apart && o.top !== 'none'
  // ---- Lower edge of the trunk piece
  const lowY = two || o.low === 'bust' ? underY + 12 * s : o.low === 'skirt' ? waistY : o.low === 'waist' ? waistY - 15 * s + o.len : o.low === 'hip' ? hipY - 30 * s : 0
  const legSide = brief ? floor(0) && clamp(hipY - 20 * s - o.p1, waistY + 30 * s, crotchY - 15 * s) : 0, gus = (thong ? 22 : 34) * s, join = crotchY + 12 * s
  const startY = o.top === 'none' || two ? waistY + Math.max(0, -o.riseAdj) : 0
  const legHole = (front: boolean): Pt[] => {
    const a = pt(at(legSide), legSide), z = pt(gus, join)
    if (thong && !front) return bezier(a, pt(a.x * 0.45, legSide + 15 * s), pt(gus + 4, legSide + (join - legSide) * 0.35), z, 28)
    return front ? bezier(a, pt(a.x * 0.66, legSide + (join - legSide) * 0.25), pt(gus + 4, legSide + (join - legSide) * 0.58), z, 28) : bezier(a, pt(a.x * 0.86, legSide + (join - legSide) * 0.55), pt(a.x * 0.45, join - 18 * s), z, 28)
  }
  const fin = (name: string, pts: Pt[]): Edge => curve(name, pts, 12)
  const lower = (front: boolean): Edge[] => brief ? [fin('leg', legHole(front)), line('crotch', pt(gus, join), pt(0, join), sa), line('fold', pt(0, join), pt(0, startY), 0)] : []

  // Upper edges stay clear of the lower one, however short the garment is.
  const room = Math.max(0, (two || !brief ? lowY : waistY) - arm - 55 * s), dip = Math.min(o.p2, room)
  const body = (front: boolean): { edges: Edge[]; notches: Notch[] } => {
    const end = brief && !two ? legSide : lowY
    let top: Edge[], from: number, c: Pt
    if (o.top === 'tank' || o.top === 'high' || o.top === 'halter') {
      const high = o.top === 'high', nx = NH + (high ? 3 : 18) * s + o.neckWide, n = pt(nx, (nx - NH) * slope), halter = o.top === 'halter' && !front
      const sx = o.sleeve === 'none' ? nx + (o.top === 'halter' ? 26 * s : o.strap) : w.shoulder / 2 - 8 * s, sh = pt(sx, (sx - NH) * slope), drop = front ? (high ? NH + 8 * s : NH + 50 * s + o.neckDrop) : high ? 22 * s : Math.min(waistY - 60 * s, 60 * s + dip)
      c = pt(0, Math.min(drop, bust + 40 * s))
      if (front || !halter) { c = pt(0, front ? c.y : drop) }
      const nl = o.neck === 'v' && front ? [c, n] : bezier(c, pt(nx * 0.6, c.y), add(n, pt(-2, (c.y - n.y) * 0.5)), n, 26)
      const u = pt(at(arm), arm), pinch = o.top === 'halter' ? 0.62 : 0.84, mid = pt(Math.min(sx, u.x - 10) * (o.sleeve === 'none' ? pinch + 0.1 : 0.9), sh.y + (arm - sh.y) * 0.6)
      if (halter) { c = pt(0, arm + 20 * s + dip); top = [curve('top', bezier(c, pt(at(arm) * 0.5, c.y), pt(at(arm) * 0.8, arm + 6), u, 20), 12)] }
      else top = [fin('neckline', nl), line('shoulder', n, sh, sa), curve('armhole', bezier(sh, pt(mid.x, sh.y + (arm - sh.y) * 0.3), pt(mid.x + 2, arm - 6 * s), u, 30), o.sleeve === 'none' ? 12 : sa)]
      from = arm
      if (front) steps.top = nl; else steps.backTop = nl
    } else {
      const y = o.top === 'offShoulder' ? arm - 62 * s : arm - 22 * s, e = pt(at(arm), arm - 6 * s)
      c = pt(0, front ? y + Math.min(o.neckDrop, room) : arm + dip)
      top = [curve('top', front ? bezier(c, pt(e.x * 0.35, c.y - (o.top === 'bustStraps' ? 24 * s : 0)), pt(e.x * 0.6, y - 10 * s), e, 26) : bezier(c, pt(e.x * 0.5, c.y), pt(e.x * 0.8, e.y + (c.y - e.y) * 0.3), e, 20), 12)]
      from = e.y
    }
    const side = curve('side', from < arm ? [pt(at(arm), from), ...sideBetween(arm, end)] : sideBetween(arm, end), sa)
    const edges = brief && !two ? [...top, side, fin('leg', legHole(front)), line('crotch', pt(gus, join), pt(0, join), sa), line('fold', pt(0, join), c, 0)] : [...top, side, fin('hem', [pt(at(end), end), pt(0, end)]), line('fold', pt(0, end), c, 0)]
    return { edges, notches: end > waistY + 20 ? [{ edge: 'side', at: waistY - from }] : [] }
  }
  const pieces: Say[] = []
  const put = (id: string, name: Say, edges: Edge[], notches: Notch[] = []) => { const ys = edges.flatMap((e) => e.pts.map((p) => p.y)), y0 = Math.min(...ys), y1 = Math.max(...ys); pieces.push(name); b.piece(id, edges, { name, fold: 'fold', notches, labelAt: pt(at((y0 + y1) / 2) * 0.5, y0 + (y1 - y0) * (brief && o.top === 'none' ? 0.3 : 0.55)), grain: [pt(12 * s, y0 + (y1 - y0) * 0.35), pt(12 * s, y0 + (y1 - y0) * 0.75)], count: o.lining ? 2 : 1 }) }
  const names: [Say, Say] = two ? [['Top front', 'Oberteil vorn'], ['Top back', 'Oberteil hinten']] : [['Front', 'Vorderteil'], ['Back', 'Rückenteil']]
  if (o.top !== 'none') { const f = body(true), g = body(false); put('front', names[0], f.edges, f.notches); put('back', names[1], g.edges, g.notches) }
  // A band round the waist, without a top and without a crotch.
  if (!brief && o.top === 'none') for (const front of [true, false]) { const c = pt(0, startY), dip = (front ? 26 : 10) * s; put(front ? 'front' : 'back', names[front ? 0 : 1], [fin('top', [c, pt(at(startY), startY)]), curve('side', sideBetween(startY, lowY), sa), fin('hem', bezier(pt(at(lowY), lowY), pt(at(lowY) * 0.7, lowY + 4), pt(at(lowY) * 0.3, lowY - dip), pt(0, lowY - dip), 20)), line('fold', pt(0, lowY - dip), c, 0)]) }
  if (brief && (two || o.top === 'none')) {
    const e = (front: boolean): Edge[] => [fin('top', front ? [pt(0, startY + (front ? 8 * s : 0)), pt(at(startY), startY)] : [pt(0, startY - 4 * s), pt(at(startY), startY)]), curve('side', sideBetween(startY, legSide), sa), ...lower(front)].map((x) => (x.name === 'fold' ? line('fold', pt(0, join), pt(0, startY + (front ? 8 * s : -4 * s)), 0) : x))
    put('briefFront', two ? ['Bottoms front', 'Höschen vorn'] : ['Front', 'Vorderteil'], e(true)); put('briefBack', two ? ['Bottoms back', 'Höschen hinten'] : ['Back', 'Rückenteil'], e(false))
  }
  if (brief) {
    const g = 110 * s
    b.piece('gusset', [line('crotch', pt(0, 0), pt(gus, 0), sa), curve('leg', bezier(pt(gus, 0), pt(gus - 3, g * 0.3), pt(gus - 1, g * 0.7), pt(gus + 5, g), 12), 12), line('inner', pt(gus + 5, g), pt(0, g), 5), line('fold', pt(0, g), pt(0, 0), 0)], { name: ['Gusset lining', 'Zwickelfutter'], fold: 'fold', cloth: 'lining', labelAt: pt(gus * 0.5, g * 0.5) })
  }
  // ---- Sleeves follow the arm
  let sleeve = 0
  if (o.sleeve !== 'none' && o.top !== 'none') {
    const la = length(b.pieces[0].edges.find((e) => e.name === 'armhole')!.pts) + length(b.pieces[1].edges.find((e) => e.name === 'armhole')!.pts), W = Math.min(la * 0.47, (w.upperArm * k * 1.02) / 2), L = (w.armLength * o.sleeveLen) / 100, t = o.sleeveLen / 100, E = ((w.upperArm + (w.wrist - w.upperArm) * t) * k * 1.04) / 2
    // The cap is as long as the armhole: its height follows from the width.
    let h = 40; const cap = (H: number) => bezier(pt(0, 0), pt(W * 0.5, 0), pt(W * 0.5, H), pt(W, H), 28); while (length(cap(h)) < la / 2 && h < 220) h += 0.5
    sleeve = L
    b.piece('sleeve', [curve('cap', cap(h), sa), line('under', pt(W, h), pt(E, Math.max(L, h + 15)), sa), line('hem', pt(E, Math.max(L, h + 15)), pt(0, Math.max(L, h + 15)), 20, true), line('fold', pt(0, Math.max(L, h + 15)), pt(0, 0), 0)], { name: ['Sleeve', 'Ärmel'], fold: 'fold', count: 2, pair: false, labelAt: pt(W * 0.45, Math.max(h, L * 0.45)) })
  }
  // ---- Straps and bands
  const strap = o.top === 'straps' || o.top === 'bustStraps', strapL = strap ? (arm + 30 * s) * 2 * 0.95 : 0
  if (strap) b.strip('strap', ['Strap', 'Träger'], 40 * s, strapL, { count: 2, sa: 5, grain: [pt(12 * s, strapL * 0.3), pt(12 * s, strapL * 0.7)] })
  if (o.top === 'halter') b.need(['Hook or snap to close the halter at the neck', 'Haken oder Druckknopf zum Schließen im Nacken'])
  // A gathered flounce goes round chest and upper arms and holds the top in place.
  const round = w.chest * 0.96 + w.upperArm * 2
  if (o.top === 'offShoulder') {
    b.strip('flounce', ['Flounce', 'Volant'], round * 0.75, 170 * s, { count: 2, sa })
    b.step(56, 'flounce', ['Sew on the flounce', 'Volant annähen'], [
      ['Sew the two strips into a ring. Hem the lower edge.', 'Die beiden Streifen zum Ring schließen. Die Unterkante säumen.'],
      [`Turn the upper edge down 1.5 cm, sew the casing and leave a gap. Pull in ${mm(round * 0.85)} of elastic, 10 mm wide.`, `Die Oberkante 1,5 cm umschlagen, den Tunnel nähen und eine Öffnung lassen. ${mm(round * 0.85)} Gummiband, 10 mm breit, einziehen.`],
      ['Sew the flounce to the upper edge of the top in the middle of the front and of the back. At the arms it stays free, so that your arms pass through.', 'Den Volant in der vorderen und hinteren Mitte an die Oberkante des Oberteils nähen. An den Armen bleibt er frei, damit die Arme hindurchpassen.'],
    ], { pieces: ['flounce', 'front'], edges: ['top'] })
    b.need([`Elastic 10 mm wide for the flounce: ${mm(round * 0.85)}`, `Gummiband, 10 mm breit, für den Volant: ${mm(round * 0.85)}`])
    b.scene.hulls.push({ from: floor(arm + 90 * s), to: floor(arm - 72 * s), span: 1, arms: true, gap: 7, flare: 26, folds: 22 })
  }
  const around = (y: number) => at(y) * 4, el: number[] = []
  if (o.top === 'none' || two) el.push(around(startY) * 0.95); if (o.top === 'strapless' || o.top === 'offShoulder' || strap) el.push(around(arm) * 0.95)
  if (o.low === 'skirt') b.need([`Clear elastic for the waist seam: ${mm(around(waistY))}`, `Framilonband für die Taillennaht: ${mm(around(waistY))}`])
  if (two || o.low === 'bust') el.push(w.under * 0.86); if (brief) el.push(...[1, 2].map(() => (length(legHole(true)) + length(legHole(false)) + 2 * gus) * 0.92))
  if (el.length) b.need([`Elastic 8 to 10 mm wide${has(o.trim, 'swim') ? ' for swimwear' : ''}: ${el.map((v) => mm(v)).join(', ')}`, `${has(o.trim, 'swim') ? 'Badegummi' : 'Gummiband'}, 8 bis 10 mm breit: ${el.map((v) => mm(v)).join(', ')}`])
  if (has(o.trim, 'clips')) { b.need(['4 garter straps with clips', '4 Strapshalter mit Clips']); b.step(70, 'clips', ['Attach the garter straps', 'Strapse annähen'], [['Sew two straps to the lower edge at the front and two at the back, above the middle of each thigh.', 'Zwei Strapse vorn und zwei hinten an die Unterkante nähen, über der Mitte jedes Oberschenkels.']]) }

  // ---- 3D
  const H = (y: number) => floor(y)
  const common = { lift: 2.5 }, lowEdge = brief ? { kind: 'brief' as const, side: H(legSide), gusset: gus * 1.05, front: 1.25, back: thong ? 5 : 0.5 } : { kind: 'level' as const, from: 'neck' as const, at: lowY }
  const tops = (): NonNullable<typeof b.scene.skins[number]['top']> => o.top === 'tank' || o.top === 'high' || o.top === 'halter' ? { kind: 'neck', drop: steps.top[0]?.y ?? 90, dropBack: o.top === 'halter' ? arm + 20 * s + dip : steps.backTop[0]?.y ?? 60, wide: steps.top.at(-1)?.x ?? NH, strap: o.top === 'halter' ? 26 * s : o.strap, armhole: arm, halter: o.top === 'halter' } : { kind: 'level', front: o.top === 'offShoulder' ? arm - 62 * s : arm - 22 * s + o.neckDrop, back: arm + dip, side: 12 * s }
  if (o.top !== 'none') b.scene.skins.push({ ...common, top: tops(), low: two ? { kind: 'level', from: 'neck', at: lowY } : lowEdge, sleeve: o.sleeve === 'none' ? undefined : sleeve, seams: has(o.trim, 'panels') ? [0.45] : undefined })
  if (brief && (two || o.top === 'none')) b.scene.skins.push({ ...common, top: { kind: 'floor', front: H(startY + 8 * s), back: H(startY - 4 * s) }, low: lowEdge })
  if (!brief && o.top === 'none') b.scene.skins.push({ ...common, top: { kind: 'floor', front: H(startY), back: H(startY) }, low: { kind: 'level', from: 'neck', at: lowY } })
  const edge = strap && o.top !== 'none' ? tops() : null
  if (strap) b.extra({ k: 'strap', level: edge?.kind === 'level' ? { front: edge.front, back: edge.back, side: edge.side ?? 0 } : undefined, x: Math.min(w.chest * 0.095, w.shoulder / 2 - 45 * s), from: H(arm - 24 * s), to: H(arm + dip), w: 10 * s, lift: 3.5 })
  b.scene.focus = o.top === 'none' ? 'lower' : brief ? 'whole' : 'upper'
  b.scene.alone = b.scene.alone || has(o.trim, 'alone')
  // A short skirt over a leotard
  const dress = o.low === 'skirt'
  if (dress || has(o.trim, 'skirt') || has(o.trim, 'tutu')) {
    const tutu = has(o.trim, 'tutu'), r = around(dress ? waistY : waistY + 40 * s) / 2 / Math.PI, L = dress ? Math.min((w.waistH * o.skirtLen) / 100, b.fabric / 2 - r - 30) : (tutu ? 340 : 260) * s, layers = tutu ? 7 : 1, seg = (a: number, d: number) => pt(Math.sin(a) * d, Math.cos(a) * d)
    const arc = (R: number, back = false) => Array.from({ length: 25 }, (_, i) => seg((Math.PI / 2) * (back ? 1 - i / 24 : i / 24), R))
    b.piece('overSkirt', [curve('waist', arc(r), sa), line('side', seg(Math.PI / 2, r), seg(Math.PI / 2, r + L), sa), curve('hem', arc(r + L, true), 0), line('fold', seg(0, r + L), seg(0, r), 0)], { name: tutu ? ['Tulle ring', 'Tüllring'] : dress ? ['Skirt', 'Rock'] : ['Skirt', 'Röckchen'], fold: 'fold', count: 2 * layers, pair: false, cloth: tutu ? 'contrast' : 'main', labelAt: seg(0.7, r + L / 2), grain: [seg(0.15, r + 25), pt(seg(0.15, r + 25).x, r + L * 0.8)] })
    if (dress) b.scene.hulls.push({ from: H(waistY + L * 0.94), to: H(waistY) + 3, span: 1, gap: 4, flare: Math.min(190, L * 0.3), folds: 14 })
    else b.scene.hulls.push(tutu ? { from: H(waistY + 62 * s), to: H(waistY + 38 * s), span: 1, gap: 6, flare: L * 0.95, folds: 34, tint: 'trim' } : { from: H(waistY + 40 * s + L * 0.85), to: H(waistY + 30 * s), span: 1, gap: 6, flare: L * 0.5, folds: 14, tint: 'trim' })
    if (dress) b.step(52, 'overskirt', ['Sew on the skirt', 'Rock annähen'], [
      ['Close the side seams of the skirt. Mark quarters on its waist edge and on the lower edge of the top.', 'Die Seitennähte des Rocks schließen. Viertel an der Taillenkante und an der Unterkante des Oberteils markieren.'],
      ['Pin top and skirt together, right sides facing, and sew with a zigzag stitch or overlocker. Sew clear elastic into this seam: it carries the weight of the skirt.', 'Oberteil und Rock rechts auf rechts stecken und mit Zickzackstich oder Overlock nähen. Framilonband in diese Naht mitfassen: Es trägt das Gewicht des Rocks.'],
      ['Let the dress hang for a day, even out the lower edge and hem it narrowly, or leave it raw: knit fabric does not fray.', 'Das Kleid einen Tag hängen lassen, die Unterkante begradigen und schmal säumen oder offen lassen: Maschenware franst nicht.'],
    ], { pieces: ['overSkirt', 'front'], edges: ['waist', 'hem'] })
    else b.step(66, 'overskirt', tutu ? ['Gather and sew on the tulle', 'Tüll kräuseln und annähen'] : ['Sew on the skirt', 'Röckchen annähen'], [tutu ? [`Cut ${layers} rings of tulle, each 2 cm smaller than the one above, and gather their inner edges to the hip line.`, `${layers} Tüllringe schneiden, jeder 2 cm kleiner als der darüber, und die inneren Kanten auf die Hüftlinie einkräuseln.`] : ['Close the side seams of the skirt. The cut edge of stretch fabric does not fray and can stay raw.', 'Die Seitennähte des Röckchens schließen. Die Schnittkante von Stretchstoff franst nicht und darf offen bleiben.'], tutu ? ['Sew the rings on one above the other, 1 cm apart, the smallest lowest. Hold the layers together with loose hand stitches.', 'Die Ringe im Abstand von 1 cm übereinander aufnähen, den kleinsten zuunterst. Die Lagen mit lockeren Handstichen verbinden.'] : ['Mark the line 4 cm below the waist and sew the skirt on with a zigzag stitch that stretches.', 'Die Linie 4 cm unter der Taille markieren und das Röckchen mit dehnbarem Zickzackstich annähen.']], { pieces: ['overSkirt'] })
  }

  // ---- Steps
  const St: Say = ['Use a stretch needle and a narrow zigzag or an overlocker for every seam: the fabric has to stretch when you put it on.', 'Für alle Nähte eine Stretchnadel und einen schmalen Zickzackstich oder die Overlock nehmen: Der Stoff muss sich beim Anziehen dehnen.']
  const P = b.pieces.map((p) => p.id), fb = P.filter((i) => ['front', 'back', 'briefFront', 'briefBack'].includes(i))
  if (brief) b.step(10, 'gusset', ['Sew the crotch seam with its lining', 'Schrittnaht mit Zwickelfutter nähen'], [['Lay front and back right sides together at the crotch. Lay the lining on the wrong side of the back.', 'Vorder- und Rückenteil am Schritt rechts auf rechts legen. Das Futter auf die linke Seite des Rückenteils legen.'], ['Sew all layers together, fold the lining to the front over the seam and baste its edges to the leg openings.', 'Alle Lagen zusammennähen, das Futter über die Naht nach vorn klappen und seine Kanten an den Beinausschnitten heften.']], { pieces: [fb[0], 'gusset'], edges: ['crotch'] }, St)
  if (b.pieces[0].edges.some((e) => e.name === 'shoulder')) b.step(20, 'shoulders', ['Close the shoulders', 'Schulternähte schließen'], [[`Sew the shoulder seams right sides together with ${mm(sa)} allowance.`, `Die Schulternähte rechts auf rechts mit ${mm(sa)} Zugabe nähen.`]], { pieces: ['front', 'back'], edges: ['shoulder'] }, brief ? undefined : St)
  if (sleeve) b.step(30, 'sleeves', ['Set in the sleeves', 'Ärmel einsetzen'], [['Pin the sleeve cap to the open armhole, middle to shoulder seam, and sew while stretching both layers slightly.', 'Die Ärmelkugel an das offene Armloch stecken, Mitte auf Schulternaht, und beim Nähen beide Lagen leicht dehnen.']], { pieces: ['front', 'sleeve'], edges: ['armhole', 'cap'] })
  b.step(40, 'sides', ['Close the sides', 'Seitennähte schließen'], [sleeve ? ['Sew side and sleeve in one go from the wrist to the lower edge.', 'Seite und Ärmel in einem Zug vom Handgelenk bis zur Unterkante nähen.'] : [`Sew both side seams with ${mm(sa)} allowance.`, `Beide Seitennähte mit ${mm(sa)} Zugabe nähen.`], ['Try it on. Stretch fabrics differ a lot, so take in the sides now if it is loose.', 'Anprobieren. Stretchstoffe verhalten sich sehr verschieden, also die Seiten jetzt enger nähen, falls es locker sitzt.']], { pieces: fb, edges: ['side', 'under'] })
  if (strap) b.step(44, 'straps', ['Make the straps', 'Träger nähen'], [['Fold each strap lengthwise, right sides together, sew it with a zigzag stitch and turn it with a safety pin.', 'Jeden Träger längs rechts auf rechts falten, mit Zickzackstich nähen und mit einer Sicherheitsnadel wenden.'], [`Pin them to the upper edge, try on and shorten them. Start with ${mm(strapL)}.`, `An die Oberkante stecken, anprobieren und kürzen. Mit ${mm(strapL)} anfangen.`]], { pieces: ['strap'] })
  b.step(50, 'elastic', ['Sew in the elastic', 'Gummiband einnähen'], [['Sew each elastic into a ring. Mark quarters on elastic and edge.', 'Jedes Gummiband zum Ring nähen. Viertel an Gummiband und Kante markieren.'], ['Lay it on the wrong side along the edge, quarter to quarter, and sew it on with a zigzag stitch, stretching only the elastic.', 'Auf der linken Seite an die Kante legen, Viertel auf Viertel, und mit Zickzackstich annähen; dabei nur das Gummiband dehnen.'], ['Turn the edge to the inside once and sew it again from the right side with a twin needle or zigzag.', 'Die Kante einmal nach innen klappen und von rechts mit Zwillingsnadel oder Zickzackstich absteppen.']], { pieces: fb, edges: ['leg', 'top', 'neckline', 'armhole', 'hem'] })
  if (sleeve) b.step(60, 'sleeveHem', ['Hem the sleeves', 'Ärmel säumen'], [['Turn up 2 cm and sew with a twin needle or zigzag.', '2 cm umschlagen und mit Zwillingsnadel oder Zickzackstich nähen.']], { pieces: ['sleeve'], edges: ['hem'] })
  if (o.lining) b.step(5, 'double', ['Work with two layers', 'Zwei Lagen verarbeiten'], [['Front and back are cut twice. Baste both layers together along the edges, wrong sides facing, and treat them as one.', 'Vorder- und Rückenteil werden doppelt zugeschnitten. Beide Lagen links auf links an den Kanten zusammenheften und wie eine behandeln.']], { pieces: fb })

  // ---- Flat drawing, sizes, checks
  const outline = (id: string) => whole(b.pieces.find((p) => p.id === id)!.edges.filter((e) => e.name !== 'fold').flatMap((e, i) => (i ? e.pts.slice(1) : e.pts)))
  if (P.includes('back')) b.flat.push({ poly: outline('back'), fill: 'wrong' }, { poly: outline('front'), fill: 'right' })
  if (dress || has(o.trim, 'skirt') || has(o.trim, 'tutu')) {
    const y = dress ? waistY : waistY + 40 * s, x = around(y) / 4, L = dress ? (w.waistH * o.skirtLen) / 100 : (has(o.trim, 'tutu') ? 60 : 240) * s, X = has(o.trim, 'tutu') ? x + 330 * s : x + L * 0.5
    b.flat.push({ poly: whole([pt(0, y), pt(x, y), pt(X, y + L * 0.97), pt(0, y + L)]), fill: dress ? 'right' : 'paper', lines: [-0.6, -0.3, 0, 0.3, 0.6].map((r) => [pt(x * r, y + 2), pt(X * r, y + L * 0.9)]) })
  }
  if (strap) for (const g of [1, -1]) { const x = Math.min(w.chest * 0.095, w.shoulder / 2 - 45 * s); b.flat.unshift({ poly: [pt(g * (x - 7 * s), 14 * s), pt(g * (x + 7 * s), 14 * s), pt(g * (x + 7 * s), arm), pt(g * (x - 7 * s), arm)], fill: 'right' }) }
  if (o.top === 'offShoulder') { const y = arm - 64 * s, x = w.shoulder / 2 + 25 * s; b.flat.push({ poly: whole([pt(0, y), pt(x, y), pt(x + 45 * s, y + 150 * s), pt(0, y + 165 * s)]), fill: 'right', lines: [-0.7, -0.35, 0, 0.35, 0.7].map((r) => [pt(x * r, y + 4), pt((x + 45 * s) * r, y + 140 * s)]) }) }
  if (P.includes('briefBack')) b.flat.push({ poly: outline('briefBack'), fill: 'wrong' }, { poly: outline('briefFront'), fill: 'right' })
  Object.assign(b.finished, { ...(o.top === 'none' ? {} : { chest: around(arm) }), waist: lowY && lowY < waistY - 40 ? 0 : around(waistY), ...(brief || o.low === 'hip' ? { hip: around(hipY) } : {}), sleeve })
  if ((1 / k - 1) * 100 > o.stretch * 0.6) b.check('error', 'stretchy', [`This cut needs a fabric that stretches by at least ${Math.ceil(((1 / k - 1) * 100) / 0.6 / 5) * 5} %.`, `Dieser Schnitt braucht einen Stoff mit mindestens ${Math.ceil(((1 / k - 1) * 100) / 0.6 / 5) * 5} % Dehnung.`])
  void pieces
}
