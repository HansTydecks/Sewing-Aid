import type { Edge } from '../../pattern/piece'
import { sideCurve } from '../curves'
import { Build, clamp, curve, line, mm, pt } from './build'
import { has, type Say } from './options'

/** Boned bodices cut in narrow vertical panels. p1 waist reduction, p2 height above the waist, p3 below it, p4 lacing gap, parts panels per half. */
export function corset(b: Build) {
  const { w, o } = b, n = Math.round(clamp(o.parts, 3, 7)), sa = o.sa, gap = o.p4, up = Math.min(o.p2 || w.backLength * 0.5, w.backLength * 0.62), down = o.p3 || 110, over = up > w.backLength * 0.42
  const bustF = (over ? w.chest : w.under) + o.ease, waistF = w.waist - o.p1, hipAt = w.waist + (w.hip - w.waist) * clamp(down / w.hipDepth, 0, 1.05) + 10
  // Above the fullest part the top narrows again.
  const above = over ? up - w.backLength * 0.485 : 0, topF = above > 15 ? 0.965 : 1
  const half = (v: number, i: number, back = 0) => ((v - gap) / 2) * (1 / n + back)
  const names: string[] = []
  let x0 = 0
  for (let i = 0; i < n; i++) {
    // Front panels take a little more at the bust, the back ones at the hips.
    const t = i / (n - 1), B = half(bustF, i, over ? (0.5 - t) * 0.06 : 0), W = half(waistF, i), H = half(hipAt, i, (t - 0.5) * 0.05), point = i === 0 ? o.hemH * 0.5 : 0, next = i === 0 ? 0 : 0
    const side = (s: number) => sideCurve([pt((s * B * topF) / 2, 0), ...(topF < 1 ? [pt((s * B) / 2, above)] : []), pt((s * W) / 2, up), pt((s * H) / 2, up + down)])
    const topL = over ? Math.max(0, 18 * Math.sin(Math.PI * clamp(t * 2.2, 0, 1))) : 0, topR = over ? Math.max(0, 18 * Math.sin(Math.PI * clamp(((i + 1) / (n - 1)) * 2.2, 0, 1))) : 0
    const R = side(1), L = side(-1).reverse()
    R[0] = pt(R[0].x, -topR + (i === n - 1 ? 0 : 0)); L[L.length - 1] = pt(L[L.length - 1].x, -topL)
    const end: Edge = curve('low', [R[R.length - 1], pt(R[R.length - 1].x * 0.1, up + down + point * 0.6), pt(L[0].x, up + down + point + next)], 0)
    L[0] = end.pts[2]
    const id = 'panel' + (i + 1); names.push(id)
    b.piece(id, [line('top', L[L.length - 1], R[0], 0), curve('right', R, sa), end, curve('left', L, sa)], {
      name: [`Panel ${i + 1}${i === 0 ? ' (front)' : i === n - 1 ? ' (back)' : ''}`, `Bahn ${i + 1}${i === 0 ? ' (vorn)' : i === n - 1 ? ' (hinten)' : ''}`], cut: [{ cloth: 'main', count: 2, pair: true }, { cloth: 'inner', count: 2, pair: true }],
      labelAt: pt(0, up * 0.45), grain: [pt(-W * 0.2, up * 0.6), pt(-W * 0.2, up + down * 0.5)], notches: [{ edge: 'right', at: up }, { edge: 'left', at: down }],
    })
    x0 += W
  }
  void x0
  const len = up + down, bones = 2 * n + 2, front = o.front === 'lace' ? 'front' : 'back', eyes = Math.round(len / 25)
  b.strip('binding', ['Binding', 'Einfassung'], Math.max(bustF, hipAt) / 2 + 20, 40, { count: 4, sa: 0, edges: ['top', 'end', 'bottom', 'start'] })
  b.need(['Firm woven fabric for the inner layer (coutil, drill or strong cotton)', 'Fester Webstoff für die innere Lage (Coutil, Köper oder kräftige Baumwolle)'])
  b.need([`${bones} bones, spiral steel or synthetic whalebone, each ${mm(len - 20)} long`, `${bones} Stäbe, Spiralfeder oder Kunstfischbein, je ${mm(len - 20)} lang`])
  b.need([`${2 * eyes} eyelets, 5 mm, and ${mm(eyes * 2 * 130 + 1500)} of corset lace`, `${2 * eyes} Ösen, 5 mm, und ${mm(eyes * 2 * 130 + 1500)} Korsettschnur`])
  if (o.front === 'buttons') b.need([`Busk for a length of ${mm(len)}`, `Planchet für ${mm(len)} Länge`])
  if (o.front === 'zip') b.need([`Strong open-ended zip, ${mm(len)}`, `Kräftiger teilbarer Reißverschluss, ${mm(len)}`])
  const S = mm(sa), st: Say = ['A corset is stitched with short stitches (2 mm) and strong thread: every seam carries tension.', 'Ein Korsett wird mit kurzen Stichen (2 mm) und festem Garn genäht: Jede Naht steht unter Zug.']
  b.step(10, 'panels', ['Sew the panels', 'Bahnen nähen'], [['Pin the panels in order, waist notches together. Neighbouring edges are always curved differently, so use many pins.', 'Die Bahnen der Reihe nach zusammenstecken, Taillenknipse aufeinander. Benachbarte Kanten sind immer verschieden gebogen, also viele Nadeln nehmen.'], [`Sew them with ${S} allowance, once in the outer fabric and once in the inner layer. Clip the curves and press the seams open.`, `Mit ${S} Zugabe nähen, einmal im Oberstoff und einmal in der inneren Lage. Rundungen einschneiden und die Nähte auseinanderbügeln.`]], { pieces: names, edges: ['right', 'left'] }, st)
  b.step(20, 'try', ['Try on the inner layer', 'Innere Lage anprobieren'], [[`Close it with pins. At the back a gap of ${mm(gap)} should stay open. Correct the side seams in both layers.`, `Mit Nadeln schließen. Hinten sollen ${mm(gap)} offen bleiben. Die Seitennähte in beiden Lagen korrigieren.`]])
  b.step(30, 'front', o.front === 'buttons' ? ['Insert the busk', 'Planchet einsetzen'] : o.front === 'zip' ? ['Sew in the front zip', 'Vorderen Reißverschluss einnähen'] : ['Close the middle of the front', 'Vordere Mitte schließen'], o.front === 'buttons' ? [['Sew the front edges together, leaving gaps for the loops of the busk. Push the loop half in and stitch close beside it.', 'Die vorderen Kanten zusammennähen und Lücken für die Schlaufen des Planchets lassen. Die Schlaufenhälfte einschieben und dicht daneben absteppen.'], ['On the other side make holes with an awl for the studs, push them through and stitch.', 'Auf der anderen Seite mit einer Ahle Löcher für die Knöpfe stechen, sie durchstecken und absteppen.']] : o.front === 'zip' ? [['Press the front edges under and sew the zip between outer and inner layer.', 'Die vorderen Kanten einschlagen und den Reißverschluss zwischen äußerer und innerer Lage einnähen.']] : o.front === 'lace' ? [['Turn the front edges of both layers inwards against each other and stitch close to the edge. The eyelets go here later.', 'Die vorderen Kanten beider Lagen gegeneinander einschlagen und knappkantig steppen. Hier kommen später die Ösen hin.']] : [['Sew the two front panels together in both layers.', 'Die beiden vorderen Bahnen in beiden Lagen zusammennähen.']], { pieces: ['panel1'], edges: ['left'] })
  b.step(40, 'channels', ['Sew the channels for the bones', 'Tunnel für die Stäbe nähen'], [['Lay outer and inner layer wrong sides together, seams on seams, and stitch along every seam.', 'Äußere und innere Lage links auf links legen, Naht auf Naht, und in jeder Naht entlangsteppen.'], ['Stitch a second line 9 mm beside each: this is the channel. Add one channel on each side of the lacing edge.', '9 mm daneben eine zweite Linie steppen: Das ist der Tunnel. An der Schnürkante auf jeder Seite einen weiteren Tunnel nähen.'], ['Push in the bones. They end 1 cm before the edges.', 'Die Stäbe einschieben. Sie enden 1 cm vor den Kanten.']], { pieces: names })
  b.step(50, 'binding', ['Bind the edges', 'Kanten einfassen'], [['Sew the binding to the right side of upper and lower edge, fold it over and sew it down inside by hand.', 'Die Einfassung rechts auf rechts an Ober- und Unterkante nähen, umklappen und innen von Hand annähen.']], { pieces: ['binding'] })
  b.step(60, 'eyelets', ['Set the eyelets and lace up', 'Ösen setzen und schnüren'], [[`Set ${eyes} eyelets on each side ${front === 'back' ? 'of the back' : 'of the front'}, between the two bones, 2.5 cm apart and closer at the waist.`, `Auf jeder Seite ${front === 'back' ? 'hinten' : 'vorn'} ${eyes} Ösen zwischen den beiden Stäben setzen, im Abstand von 2,5 cm und an der Taille enger.`], ['Lace crosswise from the top and from the bottom to the waist, and leave a long loop there for tightening.', 'Von oben und von unten über Kreuz bis zur Taille schnüren und dort eine lange Schlaufe zum Festziehen lassen.'], ['Lace loosely at first and never to the point of discomfort: you should be able to breathe deeply.', 'Anfangs locker schnüren und nie so fest, dass es unangenehm wird: Tiefes Einatmen muss möglich sein.']], { pieces: [names[n - 1]] })
  const strap = o.top === 'straps' || o.top === 'bustStraps' || o.top === 'tank'
  if (strap) { const L = w.backLength * 1.05; b.strip('strap', ['Strap', 'Träger'], 90, L, { count: 2, marks: [{ kind: 'line', from: pt(45, 0), to: pt(45, L), label: 'foldLine' }], grain: [pt(22, L * 0.2), pt(22, L * 0.7)] }); b.step(55, 'straps', ['Sew on the straps', 'Träger annähen'], [['Fold, sew and turn the straps. Sew them in at the back, try on and fix them at the front.', 'Die Träger falten, nähen und wenden. Hinten einnähen, anprobieren und vorn befestigen.']], { pieces: ['strap'] }); b.extra({ k: 'strap', x: w.chest * 0.1, from: w.waistH + up - 6, to: w.waistH + up - 10, w: 30, lift: 6 }) }
  b.scene.hulls.push({ from: w.waistH - down, to: w.waistH + up, span: 1, gap: 6, point: o.hemH * 0.5, dip: over ? 14 : 0, lines: 2 * n, lace: front, band: 7 })
  if (o.lower === 'none') b.scene.focus = 'upper'
  b.scene.alone = has(o.trim, 'alone')
  // ---- Flat drawing
  if (strap) for (const g of [1, -1]) b.flat.push({ poly: [pt(g * (w.chest * 0.085), up - w.backLength), pt(g * (w.chest * 0.115), up - w.backLength), pt(g * (w.chest * 0.115), 10), pt(g * (w.chest * 0.085), 10)], fill: 'right' })
  const Bq = bustF / 4, Wq = waistF / 4, Hq = hipAt / 4, sd = sideCurve([pt(Bq * topF, 0), ...(topF < 1 ? [pt(Bq, above)] : []), pt(Wq, up), pt(Hq, up + down)]), poly = [pt(0, over ? 8 : 0), pt(Bq * 0.5, over ? -14 : 0), ...sd, pt(0, up + down + o.hemH * 0.5)]
  b.flat.push({ poly: [...poly, ...poly.slice(1, -1).reverse().map((p) => pt(-p.x, p.y))], fill: 'right', lines: [-0.66, -0.33, 0, 0.33, 0.66].map((r) => [pt(Bq * r, 0), pt(Wq * r, up), pt(Hq * r, up + down)]) })
  Object.assign(b.finished, { chest: over ? bustF : 0, waist: waistF, hip: 0, length: len })
  if (o.p1 > w.waist * 0.09) b.check('warn', 'reduction', [`The corset narrows the waist by ${mm(o.p1)}. For a first corset stay below ${mm(w.waist * 0.07)}.`, `Das Korsett verengt die Taille um ${mm(o.p1)}. Bleib beim ersten Korsett unter ${mm(w.waist * 0.07)}.`])
}
