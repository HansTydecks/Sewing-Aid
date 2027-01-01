import { bisect, firstCrossing } from '../../pattern/geom'
import type { Edge } from '../../pattern/piece'
import { add, along, bezier, bounds, Build, clamp, curve, flipX, length, lerp, line, mirrorPanel, mm, mul, pt, sewer, sub, unit, whole, type Pt } from './build'
import { has } from './options'
import type { Upper } from './upper'

/** Points beside a line, d to its right as it runs. */
const beside = (p: Pt[], d: (t: number) => number) => p.map((q, i) => { const t = unit(sub(p[Math.min(p.length - 1, i + 1)], p[Math.max(0, i - 1)])), k = d(i / (p.length - 1)); return pt(q.x + t.y * k, q.y - t.x * k) })
/** Mirror image across the line through a and b. */
const reflect = (p: Pt, a: Pt, b: Pt) => { const d = unit(sub(b, a)), q = sub(p, a), k = q.x * d.x + q.y * d.y; return pt(a.x + 2 * k * d.x - q.x, a.y + 2 * k * d.y - q.y) }

/** A turned-down collar, half on the fold at centre back: its neck edge is exactly as long as asked. */
export function fallCollar(want: number, H: number, point: number, rise = 9) {
  const neck = (x: number) => bezier(pt(0, H), pt(x * 0.45, H), pt(x * 0.75, H - rise * 0.55), pt(x, H - rise), 32)
  const x = bisect((v) => length(neck(v)) - want, want * 0.8, want * 1.05), end = pt(x, H - rise), tip = add(end, mul(unit(pt(0.24, -1)), point))
  return { outer: bezier(pt(0, 0), pt(tip.x * 0.4, 0), lerp(tip, pt(0, 0), 0.25), tip, 32), point: [tip, end], neck: neck(x).reverse(), fold: [pt(0, H), pt(0, 0)] }
}

export interface CollarPlan { shell: Edge[]; height: number }

export function collar(b: Build, u: Upper) {
  const { o, w } = b, s = w.child ? w.height / 1700 : 1, sa = o.sa, L = u.neckLen.front + u.neckLen.back, H = o.collarH, knit = b.cloth.knit, free = !!u.shell.frontR
  const nb = u.shell.back.find((e) => e.name === 'necklineR')!.pts, nf = u.front, both = (panel: string, poly: Pt[], tint: 'main' | 'trim' = 'trim', lift = 3) => { for (const k of [1, -1]) b.extra({ k: 'patch', panel: free && panel === 'front' ? 'front' + (k > 0 ? 'R' : 'L') : panel, poly: k > 0 ? poly : flipX(poly), tint, lift }) }
  const sew = sewer(u.seams)
  /** A ring round the neck in the simulation: bands and stand-up collars. */
  const ring = (ratio: number, h: number) => {
    const f = u.neckLen.front * ratio, bk = u.neckLen.back * ratio, v = o.neck === 'v' && o.collar === 'band', nip = v ? h / Math.tan(Math.atan2(u.neckP.x, u.neckFront - u.neckP.y)) : 0
    const R = [line('backR', pt(0, 0), pt(bk, 0), 0), line('frontR', pt(bk, 0), pt(bk + f, 0), 0), line('endR', pt(bk + f, 0), pt(bk + f - nip, -h), 0), line('topR', pt(bk + f - nip, -h), pt(0, -h), 0)]
    u.shell.neckband = [...R, ...mirrorPanel(R, (n) => n.replace(/R$/, 'L'))]
    for (const k of ['R', 'L']) { sew('back', 'neckline' + k, 'neckband', 'back' + k); sew('front', 'neckline' + k, 'neckband', 'front' + k, true) }
    sew('neckband', 'endR', 'neckband', 'endL', true)
  }
  const at = 30
  const interfacing = (what: readonly [string, string], area: string) => b.need([`Iron-on interfacing for ${what[0]}, ${area}`, `Vlieseline für ${what[1]}, ${area}`])

  if (o.collar === 'none') {
    if (knit) {
      const len = L * 0.9
      b.strip('binding', ['Neck binding', 'Halsstreifen'], len, 40 * Math.max(0.7, s), { fold: 'fold', crease: true })
      b.step(at, 'binding', ['Bind the neckline', 'Ausschnitt einfassen'], [u.split ? ['Turn in the short ends of the strip, fold it lengthwise and sew it to the neckline, stretching it slightly.', 'Die kurzen Enden des Streifens einschlagen, ihn längs falten und leicht gedehnt an den Ausschnitt nähen.'] : ['Sew the short ends of the strip into a ring and fold it lengthwise, wrong sides together.', 'Die kurzen Enden des Streifens zum Ring nähen und ihn längs links auf links falten.'], ['Spread it evenly round the neckline, sew it on and press the allowance down. Topstitch close to the seam.', 'Gleichmäßig auf den Ausschnitt verteilen, annähen und die Zugabe nach unten bügeln. Knapp neben der Naht absteppen.']], { pieces: ['binding', 'front'], edges: ['top', 'neckline'] })
    }
    return
  }
  if (o.collar === 'band') {
    const h = H
    if (u.split) {
      const wrap = o.front === 'wrap', down = u.endY - (wrap ? u.breakY : u.neckFront), half = L * 0.95 + down
      b.strip('neckBand', ['Front and neck band', 'Blende für Front und Hals'], half, 2 * h, { fold: 'fold', crease: true, cloth: knit ? 'rib' : 'main', notches: [{ edge: 'top', at: u.neckLen.back * 0.95 }] })
      both('front', [...nf, ...beside(nf, () => -h * 0.9).reverse()])
      if (wrap) { const path = [...u.over, ...nf.slice(1)], q = [...path, ...beside(path, () => -h * 0.9).reverse()]; b.extra({ k: 'patch', panel: 'front', poly: o.overlap === 'left' ? q : flipX(q), tint: 'trim', lift: 4.5 }) }
      else if (!free) b.extra({ k: 'patch', panel: 'front', poly: [pt(-h / 2, u.neckFront), pt(h / 2, u.neckFront), pt(h / 2, u.endY), pt(-h / 2, u.endY)], tint: 'trim', lift: 3 })
      both('back', [...nb, ...beside(nb, () => -h * 0.9).reverse()])
    } else {
      const ratio = o.neck === 'v' ? 0.93 : knit ? 0.86 : 0.97
      b.strip('neckBand', ['Neckband', 'Halsbündchen'], L * ratio, 2 * h, { fold: 'fold', crease: true, cloth: knit ? 'rib' : 'main', notches: [{ edge: 'top', at: u.neckLen.back * ratio }] })
      ring(ratio, h)
    }
    b.step(at, 'band', ['Sew on the band', 'Blende annähen'], [u.split ? ['Fold the band lengthwise, right sides together, sew its short ends, turn it and press. If it is longer than your fabric is wide, join it at centre back.', 'Die Blende längs rechts auf rechts falten, die kurzen Enden nähen, wenden und bügeln. Ist sie länger als der Stoff breit, hinten in der Mitte zusammensetzen.'] : ['Sew the short ends of the band into a ring and fold it lengthwise, wrong sides together.', 'Die kurzen Enden des Bündchens zum Ring nähen und ihn längs links auf links falten.'], ['Pin it to the right side of the edge, middle to middle and notches to the shoulder seams.', 'Rechts auf rechts an die Kante stecken, Mitte auf Mitte, Knipse an die Schulternähte.'], ['Sew, stretching the band slightly round the neck. Press the allowance away from the band.', 'Annähen und dabei am Hals leicht dehnen. Die Zugabe von der Blende weg bügeln.']], { pieces: ['neckBand', 'front'], edges: ['top', 'neckline'] })
    b.flat.push({ poly: [...whole([...nf].reverse()), ...whole([...beside(nf, () => h * 0.7)].reverse()).reverse()], fill: 'rib' })
    return
  }
  if (o.collar === 'stand') {
    const len = L + u.ext, rise = 14 * s, edgeC = (x: number, y: number) => bezier(pt(0, y), pt(x * 0.45, y), pt(x * 0.75, y - rise * 0.55), pt(x, y - rise), 30), x = bisect((v) => length(edgeC(v, H)) - len, len * 0.8, len * 1.05)
    const up = edgeC(x, 0).map((p) => pt(p.x * 0.985, p.y))
    b.piece('standCollar', [curve('outer', up, sa), line('end', up[up.length - 1], pt(x, H - rise), sa), curve('neck', edgeC(x, H).reverse(), sa), line('fold', pt(0, H), pt(0, 0), 0)], { name: ['Stand-up collar', 'Stehkragen'], fold: 'fold', cut: [{ cloth: 'main', count: 2 }, { cloth: 'interfacing', count: 1 }], notches: [{ edge: 'neck', at: u.ext + u.neckLen.front }], labelAt: pt(x * 0.55, H * 0.45), grain: [pt(x * 0.15, H * 0.15), pt(x * 0.15, H * 0.85)] })
    interfacing(['the collar', 'den Kragen'], `${Math.ceil((2 * x) / 10)} × ${Math.ceil(H / 10 + 2)} cm`)
    if (!free) ring(0.99, H)
    b.step(at, 'collar', ['Make and sew on the collar', 'Kragen nähen und annähen'], [['Iron interfacing to one collar piece. Lay both pieces right sides together and sew the ends and the upper edge.', 'Vlieseline auf ein Kragenteil bügeln. Beide Teile rechts auf rechts legen und die Enden und die Oberkante nähen.'], ['Trim the allowance, turn the collar and press it.', 'Die Zugabe zurückschneiden, den Kragen wenden und bügeln.'], ['Sew the outer layer to the neckline, notches to the shoulder seams. Turn the inner layer under and sew it down by hand or close to the edge.', 'Die äußere Lage an den Ausschnitt nähen, Knipse an die Schulternähte. Die innere Lage einschlagen und von Hand oder knappkantig annähen.']], { pieces: ['standCollar', 'front'], edges: ['neck', 'neckline'] })
    b.flat.push({ poly: [...whole([...nf].reverse()).slice(0), ...whole([pt(u.neckP.x * 0.94, u.neckP.y - H), pt(0, u.neckFront - H * 1.02)]).reverse()], fill: 'right' })
    return
  }
  if (o.collar === 'shirt') {
    const st = Math.min(32, H * 0.55) * Math.max(0.75, s), fall = H + 8, one = fallCollar(L, st + fall - 6, H + 22 * s)
    const len = L + u.ext, e = fallCollar(len, st, st - 9, 11)
    b.piece('collarStand', [curve('outer', e.outer, sa), line('end', e.point[0], e.point[1], sa), curve('neck', e.neck, sa), line('fold', e.fold[0], e.fold[1], 0)], { name: ['Collar stand', 'Kragensteg'], fold: 'fold', cut: [{ cloth: 'main', count: 2 }, { cloth: 'interfacing', count: 1 }], notches: [{ edge: 'neck', at: u.ext + u.neckLen.front }], marks: [{ kind: 'buttonhole', at: pt(len - u.ext - 6, st / 2 - 3), len: Math.min(o.buttonSize + 3, 16), vertical: false }], labelAt: pt(len * 0.5, st * 0.5), grain: [pt(len * 0.12, st * 0.2), pt(len * 0.12, st * 0.8)] })
    const c = fallCollar(L - 4, fall, H + 20 * s, 5)
    b.piece('collar', [curve('outer', c.outer, sa), line('point', c.point[0], c.point[1], sa), curve('neck', c.neck, sa), line('fold', c.fold[0], c.fold[1], 0)], { name: ['Collar', 'Kragen'], fold: 'fold', cut: [{ cloth: 'main', count: 2 }, { cloth: 'interfacing', count: 1 }], labelAt: pt(L * 0.5, fall * 0.5), grain: [pt(L * 0.15, fall * 0.15), pt(L * 0.15, fall * 0.85)] })
    interfacing(['collar and stand', 'Kragen und Steg'], `${Math.ceil((2 * len) / 10 + 4)} × ${Math.ceil((st + fall) / 10 + 4)} cm`)
    if (!free) u.shell.__collar = [{ name: 'outer', pts: one.outer, sa: 0 }, line('point', one.point[0], one.point[1], 0), { name: 'neck', pts: one.neck, sa: 0 }, line('fold', one.fold[0], one.fold[1], 0)]
    b.step(at, 'collar', ['Make the collar', 'Kragen nähen'], [['Iron interfacing to one collar and one stand piece.', 'Vlieseline auf ein Kragenteil und einen Steg bügeln.'], ['Lay the collar pieces right sides together, sew the outer edge and both points, trim the corners, turn and press.', 'Die Kragenteile rechts auf rechts legen, Außenkante und Ecken nähen, Ecken zurückschneiden, wenden und bügeln.'], ['Lay the collar between the two stand pieces, right sides of the stand inside, and sew the upper curve through all layers. Turn and press.', 'Den Kragen zwischen die beiden Stege legen, rechte Stegseiten innen, und die obere Rundung durch alle Lagen nähen. Wenden und bügeln.']], { pieces: ['collar', 'collarStand'], edges: ['outer', 'neck', 'point'] })
    b.step(at + 1, 'collarSew', ['Sew on the collar', 'Kragen annähen'], [['Sew the outer stand to the neckline, right sides together. The ends finish level with the front edges, notches meet the shoulder seams.', 'Den äußeren Steg rechts auf rechts an den Ausschnitt nähen. Die Enden schließen bündig mit den vorderen Kanten ab, Knipse treffen die Schulternähte.'], ['Press the allowance up into the stand, turn the inner stand under and topstitch all round.', 'Die Zugabe nach oben in den Steg bügeln, den inneren Steg einschlagen und rundherum absteppen.']], { pieces: ['collarStand', 'front', 'back'], edges: ['neck', 'neckline'] })
    b.flat.push({ poly: whole([pt(0, u.neckFront), pt(H * 0.7, u.neckFront + H * 0.75), pt(u.neckP.x + H * 0.55, u.neckP.y + 6), pt(u.neckP.x * 0.95, u.neckP.y - st), pt(0, u.neckP.y - st * 0.75)]), fill: 'right', lines: [[pt(0, u.neckFront), pt(u.neckP.x * 0.92, u.neckP.y - st * 0.5)], flipX([pt(0, u.neckFront), pt(u.neckP.x * 0.92, u.neckP.y - st * 0.5)])] })
    return
  }
  if (o.collar === 'flat' || o.collar === 'sailor') {
    const sailor = o.collar === 'sailor', S = lerp(u.neckP, u.shoulder, clamp(H / length([u.neckP, u.shoulder]), 0.2, 0.92))
    const point = (t: number) => bezier(pt(0, u.neckFront + 4), pt(H * (0.35 + 0.5 * t), u.neckFront - 5 + H * 0.8 * t), add(S, pt(0, (u.neckFront - S.y) * (0.5 + 0.4 * t))), S, 24)
    // Round a small neckline the points of a sailor collar have to hang lower, or they would run into it.
    const hang = [0, 0.2, 0.4, 0.6, 0.8, 1].find((t) => !firstCrossing([...nf, ...[...point(t)].reverse()])) ?? 1
    const frontOut = sailor ? point(hang) : bezier(pt(3, u.neckFront + 3), pt(H * 0.75, u.neckFront + H * 1.15), add(S, pt(2, (u.neckFront + H - S.y) * 0.62)), S, 28)
    const deep = u.neckBack + (sailor ? H * 1.7 : H), backOut = sailor ? [pt(0, deep), pt(S.x - 2, deep), S] : bezier(pt(0, deep), pt(S.x * 0.55, deep), add(S, pt(-2, (deep - S.y) * 0.45)), S, 24)
    const fPoly = [...nf, ...[...frontOut].reverse()], bPoly = [...nb, ...[...backOut].reverse()]
    both('front', fPoly); both('back', bPoly)
    // The back part is folded up over the shoulder line, so that the collar is one piece with the fold at centre back.
    const up = (p: Pt) => reflect(p, u.neckP, S), c0 = up(nb[0]), c1 = up(backOut[0]), d = unit(sub(c0, c1)), turn = (p: Pt) => { const q = sub(p, c1); return pt(-(q.x * d.y - q.y * d.x), q.x * d.x + q.y * d.y) }
    let neck = [...nf, ...[...nb].reverse().slice(1).map(up)].map(turn), outer = [...[...backOut].map(up), ...[...frontOut].reverse().slice(1)].map(turn)
    if (neck[0].x < 0) { neck = flipX(neck); outer = flipX(outer) }
    b.piece('flatCollar', [curve('neck', neck, sa), line('fold', neck[neck.length - 1], outer[0], 0), curve('outer', [...outer, neck[0]], sa)], { name: sailor ? ['Sailor collar', 'Matrosenkragen'] : ['Flat collar', 'Bubikragen'], fold: 'fold', cut: [{ cloth: 'main', count: 2 }, { cloth: 'interfacing', count: 1 }], labelAt: (() => { const a = along(outer, length(outer) * 0.3).p, c = along(neck, length(neck) * 0.75).p; return lerp(a, c, 0.5) })(), grain: [lerp(neck[neck.length - 1], outer[0], 0.2), lerp(neck[neck.length - 1], outer[0], 0.8)].map((p) => pt(p.x + 8 * s, p.y)) as [Pt, Pt] })
    const box = bounds([...outer, ...neck]); interfacing(['the collar', 'den Kragen'], `${Math.ceil((2 * box.x1) / 10)} × ${Math.ceil((box.y1 - box.y0) / 10)} cm`)
    b.step(at, 'collar', ['Make and sew on the collar', 'Kragen nähen und annähen'], [['Iron interfacing to one collar piece. Lay both right sides together and sew the outer edge; leave the neck edge open.', 'Vlieseline auf ein Kragenteil bügeln. Beide rechts auf rechts legen und die Außenkante nähen, die Halskante bleibt offen.'], ['Trim and clip the allowance, turn the collar and press it.', 'Die Zugabe zurückschneiden und einschneiden, den Kragen wenden und bügeln.'], sailor && ['Sew on braid now if you want the classic stripes.', 'Jetzt Litze aufnähen, wenn du die klassischen Streifen möchtest.'], ['Pin the collar to the right side of the neckline, middle to middle, and sew it on together with the facing.', 'Den Kragen auf die rechte Seite des Ausschnitts stecken, Mitte auf Mitte, und zusammen mit dem Beleg annähen.']], { pieces: ['flatCollar', 'front'], edges: ['outer', 'neck', 'neckline'] })
    for (const k of [1, -1]) b.flat.push({ poly: k > 0 ? fPoly : flipX(fPoly), fill: 'paper' })
    return
  }
  if (o.collar === 'lapel' || o.collar === 'shawl') {
    const B = pt(-u.ext, u.breakY), R = pt(u.neckP.x - 16 * s, u.neckP.y - 8 * s), roll = unit(sub(R, B)), n = pt(roll.y, -roll.x), lw = (o.collar === 'shawl' ? 62 : 78) * s * (H / 40), G = pt(u.neckP.x - 10 * s, u.neckP.y + 48 * s), onS = lerp(u.neckP, u.shoulder, 0.42), side = o.overlap === 'left' ? 1 : -1
    const fall = 46 * s * (H / 40), backPoly = [...nb, onS, ...bezier(onS, pt(onS.x * 0.8, u.neckBack + fall), pt(onS.x * 0.4, u.neckBack + fall), pt(0, u.neckBack + fall), 16).slice(1)]
    both('back', backPoly, 'trim', 6)
    let front: Pt[][]
    if (o.collar === 'shawl') front = [[...bezier(B, add(B, add(mul(roll, 90 * s), mul(n, -lw * 0.9))), add(onS, pt(8 * s, 70 * s)), onS, 24), u.neckP, lerp(R, B, 0.02)]]
    else {
      const tip = add(add(B, mul(roll, length([B, G]) * 0.93)), mul(n, -lw)), notch = lerp(G, tip, 0.55), cw = add(notch, add(mul(roll, 34 * s), mul(n, -14 * s)))
      front = [[B, ...bezier(B, add(B, add(mul(roll, 40 * s), mul(n, -6 * s))), lerp(tip, B, 0.35), tip, 16), G, R], [u.neckP, G, notch, cw, onS]]
      const cl = u.neckLen.back + length([u.neckP, G]) + length([G, notch]), c = fallCollar(cl, 78 * s * (H / 40), 60 * s, 14)
      b.piece('collar', [curve('outer', c.outer, sa), line('point', c.point[0], c.point[1], sa), curve('neck', c.neck, sa), line('fold', c.fold[0], c.fold[1], 0)], { name: ['Collar', 'Kragen'], fold: 'fold', cut: [{ cloth: 'main', count: 2 }, { cloth: 'interfacing', count: 1 }], notches: [{ edge: 'neck', at: cl - u.neckLen.back }], labelAt: pt(cl * 0.5, 38 * s), grain: [pt(cl * 0.15, 12), pt(cl * 0.15, 60 * s)] })
    }
    // Lapels of both fronts; the one that lies on top is drawn higher.
    const under = (y: number) => { const i = u.over.findIndex((v) => v.y <= y); return y <= u.neckFront || i < 1 ? 0 : -lerp(u.over[i], u.over[i - 1], (y - u.over[i].y) / Math.max(1e-6, u.over[i - 1].y - u.over[i].y)).x }
    for (const k of [side, -side]) front.forEach((p, i) => { const q = (k === side ? p : p.flatMap((v, j) => Array.from({ length: 12 }, (_, t) => lerp(v, p[(j + 1) % p.length], t / 12)))).map((v) => pt(Math.max(v.x, k === side ? -u.ext : under(v.y)), v.y)); b.extra({ k: 'patch', panel: free ? (k > 0 ? 'frontR' : 'frontL') : 'front', poly: k > 0 ? q : flipX(q), tint: 'trim', lift: (k === side ? 8 : 6) + i * 1.5 }) })
    b.step(at, 'collar', o.collar === 'shawl' ? ['Close the shawl collar', 'Schalkragen schließen'] : ['Make the collar', 'Kragen nähen'], o.collar === 'shawl' ? [['Lay the fronts right sides together at the collar extensions and sew the centre back seam of the collar. Do the same with the front facings.', 'Die Vorderteile an den Kragenverlängerungen rechts auf rechts legen und die hintere Mittelnaht des Kragens nähen. Mit den Belegen genauso.'], ['Clip into the corner at the neck point and sew the lower edge of the collar to the back neckline.', 'Am Halspunkt bis zur Ecke einschneiden und die Kragenunterkante an den hinteren Ausschnitt nähen.']] : [['Iron interfacing to one collar piece and to both front facings.', 'Vlieseline auf ein Kragenteil und beide vorderen Belege bügeln.'], ['Sew one collar piece to the neckline of the garment, the other to the neckline of the facings, up to the mark where collar and lapel meet.', 'Ein Kragenteil an den Ausschnitt des Kleidungsstücks nähen, das andere an den Ausschnitt der Belege, bis zur Markierung, an der Kragen und Revers zusammentreffen.'], ['Lay both right sides together. Sew the collar from notch to notch, then each lapel and front edge down to the hem.', 'Beide rechts auf rechts legen. Den Kragen von Einschnitt zu Einschnitt nähen, dann jedes Revers und die vordere Kante bis zum Saum.'], ['Trim the corners, turn and press. Roll the seam slightly to the underside so that it does not show.', 'Ecken zurückschneiden, wenden und bügeln. Die Naht etwas zur Unterseite rollen, damit sie nicht zu sehen ist.']], { pieces: o.collar === 'shawl' ? ['front', 'frontFacing'] : ['collar', 'front'], edges: ['centreCollar', 'neck', 'neckline', 'lapel', 'roll'] })
    const collarTop = whole([pt(0, u.neckBack - 12), u.neckP, onS, pt(u.neckP.x, u.neckP.y - 14 * s), pt(0, u.neckP.y - 10 * s)])
    b.flat.push({ poly: collarTop, fill: 'right' })
    for (const k of [-side, side]) for (const p of front) b.flat.push({ poly: k > 0 ? p : flipX(p), fill: 'right' })
    return
  }
  if (o.collar === 'hood') {
    const tall = w.head * 0.6 + 15, deep = w.head * 0.43 + 20 * s, want = L, lift = 18 * s
    const neck = (x: number) => bezier(pt(0, 0), pt(x * 0.35, lift * 1.2), pt(x * 0.75, lift * 0.4), pt(x, -lift * 0.3), 30), x = bisect((v) => length(neck(v)) - want, want * 0.7, want * 1.05)
    const end = neck(x).at(-1)!, back = bezier(end, pt(Math.max(deep, x) + 22 * s, -tall * 0.35), pt(deep + 40 * s, -tall * 0.97), pt(deep * 0.45, -tall), 36)
    b.piece('hood', [curve('neck', neck(x), sa), curve('back', [...back, pt(0, -tall + 12 * s)], sa), line('face', pt(0, -tall + 12 * s), pt(0, 0), 25, true)], { name: ['Hood', 'Kapuze'], count: 2, pair: true, notches: [{ edge: 'neck', at: u.neckLen.front }], labelAt: pt(deep * 0.55, -tall * 0.5), grain: [pt(deep * 0.25, -tall * 0.75), pt(deep * 0.25, -tall * 0.2)] })
    b.extra({ k: 'hood', face: has(o.trim, 'deepHood') ? 1.25 : 1, roomy: has(o.trim, 'deepHood') ? 1.2 : 1 })
    if (has(o.trim, 'cord')) b.need([`Cord for the hood, ${mm(tall * 2 + 400)}`, `Kordel für die Kapuze, ${mm(tall * 2 + 400)}`])
    b.step(at, 'hood', ['Sew the hood', 'Kapuze nähen'], [['Lay both hood pieces right sides together and sew the long curve from the neck over the head to the face edge.', 'Beide Kapuzenteile rechts auf rechts legen und die lange Rundung vom Nacken über den Kopf bis zur Gesichtskante nähen.'], has(o.trim, 'cord') ? ['Make two buttonholes near the lower ends of the face edge for the cord, then turn the edge 2.5 cm to the inside and sew it down.', 'Nahe den unteren Enden der Gesichtskante zwei Knopflöcher für die Kordel nähen, dann die Kante 2,5 cm nach innen umschlagen und feststeppen.'] : ['Turn the face edge 2.5 cm to the inside and sew it down.', 'Die Gesichtskante 2,5 cm nach innen umschlagen und feststeppen.'], ['Pin the hood to the neckline, right sides together: seam to centre back, notches to the shoulder seams, edges to centre front. Sew and press the allowance down.', 'Die Kapuze rechts auf rechts an den Ausschnitt stecken: Naht auf die hintere Mitte, Knipse an die Schulternähte, Kanten an die vordere Mitte. Annähen und die Zugabe nach unten bügeln.'], has(o.trim, 'cord') && ['Draw in the cord and knot its ends.', 'Die Kordel einziehen und die Enden verknoten.']], { pieces: ['hood', 'front'], edges: ['back', 'neck', 'neckline'] })
    const X = u.neckP.x, Y = u.neckP.y
    b.flat.splice(1, 0, { poly: whole([pt(0, Y - tall * 0.78), pt(X * 0.9, Y - tall * 0.7), pt(X * 1.5, Y - tall * 0.35), pt(X * 1.25, Y), pt(0, Y + 15)]), fill: 'right' })
    b.flat.push({ poly: whole([pt(0, u.neckFront), pt(X * 1.12, Y + 8), pt(X * 1.3, Y - tall * 0.3), pt(X * 0.95, Y - tall * 0.55), pt(0, Y - tall * 0.63)]), fill: 'wrong' })
    return
  }
  // ---- Ruffle
  const full = 2.2
  b.strip('ruffle', ['Neck ruffle', 'Halsrüsche'], L * full, H, { fold: 'fold', gathered: true })
  b.extra({ k: 'ruff', h: H, full })
  b.step(at, 'ruffle', ['Gather and sew on the ruffle', 'Rüsche kräuseln und annähen'], [['Join the strips to one long strip and hem one long edge and the ends narrowly.', 'Die Streifen zu einem langen Streifen zusammennähen, eine lange Kante und die Enden schmal säumen.'], ['Sew two rows of the longest stitch along the other edge and pull them up to the length of the neckline.', 'An der anderen Kante zwei Reihen mit dem längsten Stich nähen und auf die Länge des Ausschnitts zusammenziehen.'], ['Spread the gathers evenly, sew the ruffle to the neckline and cover the seam with bias tape.', 'Die Kräusel gleichmäßig verteilen, die Rüsche an den Ausschnitt nähen und die Naht mit Schrägband verdecken.']], { pieces: ['ruffle', 'front'], edges: ['top', 'neckline'] })
  const wave = whole([...nf].reverse()), N = 60
  b.flat.push({ poly: [...wave, ...Array.from({ length: N + 1 }, (_, i) => { const a = along(wave, (length(wave) * (N - i)) / N); return pt(a.p.x + -a.t.y * (H * (0.72 + (i % 2) * 0.28)) * -1, a.p.y + a.t.x * (H * (0.72 + (i % 2) * 0.28)) * -1) })], fill: 'paper' })
}
