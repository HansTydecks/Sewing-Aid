import { bezier, Build, clamp, curve, line, mm, pt, type Pt } from './build'
import { has, type Say } from './options'
import type { Upper } from './upper'
import type { Lower } from './waist'

const box = (x: number, y: number, w: number, h: number, point = 0): Pt[] => (point ? [pt(x - w / 2, y), pt(x + w / 2, y), pt(x + w / 2, y + h - point), pt(x, y + h), pt(x - w / 2, y + h - point)] : [pt(x - w / 2, y), pt(x + w / 2, y), pt(x + w / 2, y + h), pt(x - w / 2, y + h)])

/** Pockets, belts, loops, linings and ornaments. */
export function trims(b: Build, up?: Upper, low?: Lower) {
  const { o, w } = b, s = w.child ? Math.max(0.5, w.height / 1700) : 1, P = o.pockets, free = !!up?.shell.frontR, sa = o.sa
  /** Lays a shape on the front at both sides or on one, in the coordinates of its panel. */
  const lay = (panels: string[], poly: Pt[], both: boolean, tint: 'main' | 'trim' | 'dark' = 'main', lift = 2.5) => { b.extra({ k: 'patch', panel: panels[0], poly, tint, lift }); if (both) b.extra({ k: 'patch', panel: panels[1] ?? panels[0], poly: poly.map((p) => pt(-p.x, p.y)).reverse(), tint, lift }) }
  const sides = (base: string) => (b.scene.drapes, free && base === 'front' ? ['frontR', 'frontL'] : low?.legs && base !== 'front' ? [base + 'R', base + 'L'] : [base, base])
  const mark = (id: string, poly: Pt[]) => { const p = b.pieces.find((x) => x.id === id); if (p) poly.forEach((q, i) => p.marks.push({ kind: 'line', from: q, to: poly[(i + 1) % poly.length], ...(i ? {} : { label: 'pocket' }) })) }
  const fine = (panel: string, pts: Pt[], both = true) => { b.extra({ k: 'line', panel, pts, seam: true }); if (both) b.extra({ k: 'line', panel: panel.endsWith('R') ? panel.slice(0, -1) + 'L' : panel, pts: pts.map((p) => pt(-p.x, p.y)), seam: true }) }
  const patchSteps: Say[] = [], made: string[] = []
  const patch = (id: string, name: Say, W: number, H: number, count: number, point = 0) => {
    if (!b.pieces.some((p) => p.id === id)) b.piece(id, [line('top', pt(-W / 2, 0), pt(W / 2, 0), 30), curve('outer', [pt(W / 2, 0), pt(W / 2, H - (point || 8)), ...(point ? [pt(0, H)] : [pt(W / 2 - 8, H), pt(-W / 2 + 8, H)]), pt(-W / 2, H - (point || 8)), pt(-W / 2, 0)], 10)], { name, count, pair: false, labelAt: pt(W * 0.1, H * 0.55), grain: [pt(-W * 0.3, H * 0.2), pt(-W * 0.3, H * 0.7)] })
    made.push(id)
  }
  const X = w.chest * 0.108
  if (up) {
    const end = up.endY, deep = up.depth, sgn = o.overlap === 'left' ? 1 : -1
    if (has(P, 'chest') || has(P, 'chest2') || has(P, 'flap')) {
      const two = has(P, 'chest2') || has(P, 'flap'), W = 110 * s, H = 130 * s, y = deep - 30 * s, x = Math.min(X + 8, up.sideAt(deep) - W * 0.6)
      patch('chestPocket', ['Chest pocket', 'Brusttasche'], W, H, two ? 2 : 1, 18 * s)
      const poly = box(two ? x : x * sgn, y, W, H, 18 * s); mark('front', box(x, y, W, H, 18 * s)); lay(two ? sides('front') : [free ? (sgn > 0 ? 'frontR' : 'frontL') : 'front'], poly, two)
      if (has(P, 'flap')) { b.piece('pocketFlap', [line('top', pt(-W / 2 - 2, 0), pt(W / 2 + 2, 0), sa), curve('outer', [pt(W / 2 + 2, 0), pt(W / 2 + 2, 32 * s), pt(0, 52 * s), pt(-W / 2 - 2, 32 * s), pt(-W / 2 - 2, 0)], sa)], { name: ['Pocket flap', 'Taschenklappe'], count: 4, pair: false, labelAt: pt(0, 20 * s), grain: [pt(-W * 0.38, 6), pt(-W * 0.38, 30 * s)] }); lay(sides('front'), box(x, y - 12 * s, W + 4, 50 * s, 18 * s), true, 'main', 4); made.push('pocketFlap') }
    }
    const yLow = Math.min(end - 190 * s, up.waistY + 35 * s), W = 150 * s, H = 165 * s, x = Math.max(W * 0.5 + 12, up.sideAt(Math.min(end - 5, yLow + H)) - W * 0.62)
    if (yLow > deep - 40 * s) {
      if (has(P, 'hip')) { patch('hipPocket', ['Patch pocket', 'Aufgesetzte Tasche'], W, H, 2); mark('front', box(x, yLow, W, H)); lay(sides('front'), box(x, yLow, W, H), true) }
      if (has(P, 'hipflap') || has(P, 'welt')) {
        const fl = has(P, 'hipflap'), h = fl ? 55 * s : 22 * s, W2 = 145 * s
        b.strip('pocketWelt', fl ? ['Pocket flap', 'Taschenklappe'] : ['Pocket welt', 'Taschenleiste'], W2, fl ? h : 2 * h, { count: fl ? 4 : 2, crease: !fl, cut: [{ cloth: 'main', count: fl ? 4 : 2 }, { cloth: 'interfacing', count: 2 }] })
        b.piece('pocketBag', [line('top', pt(0, 0), pt(W2, 0), sa), curve('outer', [pt(W2, 0), pt(W2, 150 * s), pt(W2 - 15, 165 * s), pt(15, 165 * s), pt(0, 150 * s), pt(0, 0)], sa)], { name: ['Pocket bag', 'Taschenbeutel'], count: 4, pair: true, cloth: 'inner', labelAt: pt(W2 * 0.55, 80 * s) })
        lay(sides('front'), box(x, yLow + 20 * s, W2, h), true, 'main', 2.5); mark('front', box(x, yLow + 20 * s, W2, fl ? 12 : h))
        b.step(21, 'welt', fl ? ['Sew the flap pockets', 'Klappentaschen nähen'] : ['Sew the welt pockets', 'Leistentaschen nähen'], [
          fl ? ['Sew the flaps in pairs, right sides together, along three sides. Turn and press.', 'Je zwei Klappen rechts auf rechts an drei Seiten nähen. Wenden und bügeln.'] : ['Fold each welt lengthwise, close the short ends, turn and press.', 'Jede Leiste längs falten, die kurzen Enden schließen, wenden und bügeln.'],
          ['Iron a strip of interfacing behind the marked pocket line. Lay flap or welt and one pocket bag on the right side and sew two lines 1 cm apart.', 'Hinter die markierte Taschenlinie einen Streifen Vlieseline bügeln. Klappe oder Leiste und einen Taschenbeutel auf die rechte Seite legen und zwei Linien im Abstand von 1 cm nähen.'],
          ['Cut the front open between the lines, diagonally into the corners at both ends. Pull the bag through and press.', 'Das Vorderteil zwischen den Linien aufschneiden, an den Enden schräg in die Ecken. Den Beutel durchziehen und bügeln.'],
          ['Sew the little triangles to the bag and close the two bag pieces all round.', 'Die kleinen Dreiecke an den Beutel nähen und beide Beutelteile rundherum schließen.'],
        ], { pieces: ['front', 'pocketWelt', 'pocketBag'] })
      }
      if (has(P, 'seam')) { bag(b, s); fine('front', [pt(up.sideAt(yLow + 20 * s) - 3, yLow + 20 * s), pt(up.sideAt(yLow + 160 * s) - 3, yLow + 160 * s)], !free) }
    }
    if (has(P, 'kangaroo')) {
      const W2 = Math.min(310 * s, up.sideAt(end - 20) * 1.35), H2 = Math.min(200 * s, (end - deep) * 0.55), y = end - H2 - 4, half = [pt(0, 0), pt(W2 * 0.29, 0), pt(W2 / 2, H2 * 0.68), pt(W2 / 2, H2), pt(0, H2)]
      b.piece('kangaroo', [line('top', half[0], half[1], 20), line('opening', half[1], half[2], 20), line('end', half[2], half[3], sa), line('bottom', half[3], half[4], sa), line('fold', half[4], half[0], 0)], { name: ['Kangaroo pocket', 'Kängurutasche'], fold: 'fold', count: o.front === 'zip' ? 2 : 1, labelAt: pt(W2 * 0.2, H2 * 0.5) })
      lay([free ? 'frontR' : 'front'], [...half.slice(1), ...half.slice(1, 4).reverse().map((p) => pt(-p.x, p.y))].map((p) => pt(p.x, p.y + y)), false); made.push('kangaroo')
      mark('front', [pt(0, y), pt(W2 * 0.29, y), pt(W2 / 2, y + H2 * 0.68), pt(W2 / 2, end)])
    }
    if (has(o.trim, 'epaulettes')) {
      const len = Math.max(60 * s, b.len('front', 'shoulder') - 12), W2 = 42 * s
      b.piece('epaulette', [line('end', pt(-W2 / 2, 0), pt(W2 / 2, 0), sa), curve('outer', [pt(W2 / 2, 0), pt(W2 / 2, len - 18 * s), pt(0, len), pt(-W2 / 2, len - 18 * s), pt(-W2 / 2, 0)], sa)], { name: ['Epaulette', 'Schulterklappe'], count: 4, pair: false, labelAt: pt(0, len * 0.5), grain: [pt(-W2 * 0.3, len * 0.15), pt(-W2 * 0.3, len * 0.7)] })
      const d = (k: number) => pt(up.neckP.x + (up.shoulder.x - up.neckP.x) * k, up.neckP.y + (up.shoulder.y - up.neckP.y) * k)
      lay(sides('front'), [d(0.18), d(0.97), pt(d(0.97).x, d(0.97).y + 17 * s), pt(d(0.18).x + 6, d(0.18).y + 17 * s)], true, 'main', 3); made.push('epaulette')
      patchSteps.push(['Sew the epaulettes in pairs, turn them and catch their straight ends in the sleeve seams. A button holds the point near the neck.', 'Die Schulterklappen paarweise nähen, wenden und mit dem geraden Ende in der Ärmelnaht mitfassen. Ein Knopf hält die Spitze am Hals.'])
    }
    if (has(o.trim, 'bow') || has(o.trim, 'necktie')) {
      const L = (has(o.trim, 'bow') ? 1500 : 1100) * s, h = 70 * s
      b.strip('bowTie', has(o.trim, 'bow') ? ['Bow band', 'Schluppenband'] : ['Neck scarf', 'Halstuch'], L / 2, 2 * h, { fold: 'fold', crease: true })
      b.extra({ k: 'bow', panel: free ? 'frontR' : 'front', at: pt(0, up.neckFront + 8), w: 150 * s, tint: 'trim' })
      b.step(88, 'bow', has(o.trim, 'bow') ? ['Make the bow band', 'Schluppe nähen'] : ['Make the neck scarf', 'Halstuch nähen'], [['Fold the band lengthwise, right sides together, sew it round leaving a gap, turn and press.', 'Das Band längs rechts auf rechts falten, rundherum nähen und eine Lücke lassen, wenden und bügeln.'], ['Lay its middle on the middle of the back neckline, fix it there with a few stitches and tie the ends at the front.', 'Die Mitte auf die hintere Ausschnittmitte legen, dort mit ein paar Stichen befestigen und die Enden vorn binden.']], { pieces: ['bowTie'] })
    }
    if (has(o.trim, 'braid')) {
      const nf = up.front, edge = up.split ? [pt(0, end), ...nf] : nf, inner = edge.map((p) => pt(p.x + (up.split ? 9 : 2) * s, p.y + 10 * s))
      const strip = [...edge, ...inner.reverse()]
      lay(sides('front'), strip.filter((p) => p.y <= end), true, 'trim', 3)
      const hemStrip = (y: number, panel: string) => b.extra({ k: 'patch', panel, poly: [pt(-up.sideAt(y) * 0.985, y), pt(up.sideAt(y) * 0.985, y), pt(up.sideAt(y + 22 * s) * 0.985, y + 22 * s), pt(-up.sideAt(y + 22 * s) * 0.985, y + 22 * s)], tint: 'trim', lift: 2.5 })
      if (!low && !free) { hemStrip(end - 45 * s, 'front'); hemStrip(end - 45 * s, 'back') }
      b.need([`Woven braid or ribbon for the edges, about ${mm(2 * (up.neckLen.front + up.neckLen.back) + up.sideAt(end) * 4 + (up.split ? 2 * (end - up.neckFront) : 0))}`, `Webband oder Borte für die Kanten, etwa ${mm(2 * (up.neckLen.front + up.neckLen.back) + up.sideAt(end) * 4 + (up.split ? 2 * (end - up.neckFront) : 0))}`])
      b.step(86, 'braid', ['Sew on the braid', 'Borte aufnähen'], [['Pin the braid along neckline, opening and hem, fold it at the corners and sew close to both of its edges.', 'Die Borte an Ausschnitt, Öffnung und Saum stecken, an den Ecken falten und knapp neben beiden Kanten annähen.']])
    }
    if (has(o.trim, 'frogs')) up.split && void 0
    if (has(o.trim, 'embroidery')) b.step(6, 'embroidery', ['Embroider first', 'Zuerst sticken'], [['Embroidery is easiest while the front is still flat. Mark your motif inside the seam lines and embroider before you sew the pieces together.', 'Sticken geht am leichtesten, solange das Vorderteil flach liegt. Das Motiv innerhalb der Nahtlinien markieren und sticken, bevor du die Teile zusammennähst.']], { pieces: ['front'] })
  }
  if (low) {
    const back = low.legs ? 'legBack' : 'skirtBack', front = low.legs ? 'legFront' : low.panels.front[0], hipAt = (y: number, f = true) => low.halfAt(y, f)
    const hasFront = b.pieces.some((p) => p.id === (low.legs ? 'legFront' : 'skirtFront')), fid = low.legs ? 'legFront' : 'skirtFront', bid = low.legs ? 'legBack' : 'skirtBack'
    if (has(P, 'slant') && low.hipY > 60) {
      const y1 = Math.min(low.hipY, 165 * s), x0 = hipAt(0) - 42 * s, x1 = hipAt(y1) - 1
      fine(front + (low.legs ? 'R' : ''), [pt(x0, 1), pt(x1, y1)])
      const f = b.pieces.find((p) => p.id === fid), wide = f ? f.edges.find((e) => e.name === 'waist')!.pts.at(-1)!.x : x0 + 42
      f?.marks.push({ kind: 'line', from: pt(wide - 42 * s, 0), to: pt(x1, y1), label: 'pocket' })
      const W = 150 * s, H = Math.min(270 * s, low.crotch + 20)
      b.piece('hipBag', [line('waist', pt(0, 0), pt(W, 0), sa), line('side', pt(W, 0), pt(W + 10, y1), sa), curve('outer', bezier(pt(W + 10, y1), pt(W + 8, H), pt(W * 0.6, H), pt(W * 0.4, H), 16), sa), curve('outer2', bezier(pt(W * 0.4, H), pt(0, H), pt(0, H * 0.8), pt(0, H * 0.6), 12), sa), line('inner', pt(0, H * 0.6), pt(0, 0), sa)], { name: ['Hip pocket bag', 'Hüfttaschenbeutel'], cut: [{ cloth: 'main', count: 2, pair: true }, { cloth: 'inner', count: 2, pair: true }], labelAt: pt(W * 0.5, H * 0.45), marks: [{ kind: 'line', from: pt(W - 42 * s, 0), to: pt(W + 10, y1) }] })
      b.step(110, 'slant', ['Sew the front pockets', 'Vordere Taschen nähen'], [['Cut the front along the slanted pocket line, with seam allowance. Cut the lining bag along the same line.', 'Das Vorderteil an der schrägen Taschenlinie mit Nahtzugabe abschneiden, den Futterbeutel an derselben Linie.'], ['Sew the lining bag to the slanted edge, right sides together, turn it inwards and topstitch.', 'Den Futterbeutel rechts auf rechts an die schräge Kante nähen, nach innen klappen und absteppen.'], ['Lay the whole bag piece of main fabric behind it, sew both bags together along the curve and baste them to waist and side.', 'Das ganze Beutelteil aus Oberstoff dahinterlegen, beide Beutel an der Rundung zusammennähen und an Taille und Seite heften.']], { pieces: [fid, 'hipBag'] })
    }
    if (has(P, 'scoop') && low.hipY > 60) { const y1 = 75 * s, x0 = hipAt(0) - 95 * s, x1 = hipAt(y1) - 1; const c = bezier(pt(x0, 1), pt(x0 + 8, y1 * 0.9), pt(x1 - 45 * s, y1), pt(x1, y1), 14); fine(front + (low.legs ? 'R' : ''), c); b.extra({ k: 'line', panel: front + (low.legs ? 'R' : ''), pts: c.map((p) => pt(p.x - 3, p.y + 4)) }); bag(b, s) }
    if (has(P, 'side')) { bag(b, s); const y0 = Math.min(30 * s, low.hipY * 0.3), y1 = y0 + 140 * s; if (low.endY > y1 + 20) fine(front + (low.legs ? 'R' : ''), [pt(hipAt(y0) - 2, y0), pt(hipAt(y1) - 2, y1)]) }
    const put = (id: string, name: Say, W: number, H: number, x: number, y: number, panel: string, pid: string, point = 0) => { if (y + H > low.endY - 10) return; patch(id, name, W, H, 2, point); mark(pid, box(x, y, W, H, point)); lay(low.legs ? [panel + 'R', panel + 'L'] : [panel, panel], box(x, y, W, H, point), true) }
    if (has(P, 'back')) { const W = 130 * s, H = 140 * s; put('backPocket', ['Back pocket', 'Gesäßtasche'], W, H, hipAt(60 * s, false) * (low.legs ? 0.56 : 0.5), Math.max(28 * s, low.hipY * 0.35), back + (low.legs ? '' : low.panels.back[0].slice(9)), bid, 16 * s) }
    if (has(P, 'cargo') && low.legs) { const W = Math.min(150 * s, (hipAt(low.crotch + 60) ) * 0.8), H = 170 * s, y = low.crotch + 50 * s; put('cargoPocket', ['Cargo pocket', 'Cargotasche'], W, H, hipAt(y + H / 2) - W * 0.56, y, 'legFront', 'legFront'); if (y + H < low.endY - 10) { b.strip('cargoFlap', ['Cargo flap', 'Cargoklappe'], W + 6, 55 * s, { count: 4 }); lay(['legFrontR', 'legFrontL'], box(hipAt(y + H / 2) - W * 0.56, y - 14 * s, W + 6, 50 * s), true, 'main', 4); made.push('cargoFlap') } }
    if (has(P, 'patch') && hasFront) { const W = 150 * s; put('patchPocket', ['Patch pocket', 'Aufgesetzte Tasche'], W, 160 * s, Math.max(W * 0.6, hipAt(80 * s) * 0.55), Math.max(30 * s, low.hipY * 0.3), low.legs ? 'legFront' : low.panels.front[0], fid) }
    if (has(o.trim, 'stripe') && low.legs) { for (const [p, f] of [['legFront', true], ['legBack', false]] as const) { const N = 16, edge = Array.from({ length: N + 1 }, (_, i) => { const y = 2 + ((low.endY - 4) * i) / N; return pt(hipAt(y, f) - 0.5, y) }); lay([p + 'R', p + 'L'], [...edge, ...edge.map((q) => pt(q.x - 11 * s, q.y)).reverse()], true, 'trim', 1.6) } b.need([`Side stripe or ribbon 2 cm wide, 2 × ${mm(low.endY + 30)}`, `Galonstreifen oder Band, 2 cm breit, 2 × ${mm(low.endY + 30)}`]); b.step(126, 'stripe', ['Sew on the side stripes', 'Galonstreifen aufnähen'], [['Lay the ribbon centred over each side seam and sew close to both edges before the crotch seam is closed.', 'Das Band mittig auf jede Seitennaht legen und knapp neben beiden Kanten festnähen, bevor die Schrittnaht geschlossen wird.']]) }
    if (has(o.trim, 'creases') && low.legs) for (const p of ['legFront', 'legBack']) { const c = (hipAt(low.crotch + 5) - 25 * s) / 2; fine(p + 'R', [pt(c, low.crotch * 0.6), pt(c, low.endY - 3)]) }
    if (has(o.trim, 'knees') && low.legs) { const y = low.crotch + w.inseam * 0.36, H = 190 * s, ww = hipAt(y + H / 2) - 12; if (y + H < low.endY) { b.strip('kneePatch', ['Knee patch', 'Knieverstärkung'], 170 * s, H, { count: 2 }); lay(['legFrontR', 'legFrontL'], box(ww - 85 * s, y, 150 * s, H), true); made.push('kneePatch') } }
    if (has(o.trim, 'hoops')) {
      const n = 4, hoops = Array.from({ length: n }, (_, i) => low.endY * (0.3 + (0.7 * i) / (n - 1)) - 15)
      for (const y of hoops) b.extra({ k: 'belt', y: y - 7, h: 14, tint: 'trim', from: 'waist' })
      b.need([`Hoop steel or plastic boning, ${mm(hoops.reduce((t, y) => t + 2 * (hipAt(y) + hipAt(y, false)) + 60, 0))} in all, and tape for the channels`, `Reifenstahl oder Kunststoffstäbe, zusammen ${mm(hoops.reduce((t, y) => t + 2 * (hipAt(y) + hipAt(y, false)) + 60, 0))}, und Band für die Tunnel`])
      b.step(158, 'hoops', ['Sew the channels and insert the hoops', 'Tunnel nähen und Reifen einziehen'], [[`Sew ${n} tapes round the skirt as channels: ${hoops.map((y) => mm(y)).join(', ')} below the waistband.`, `${n} Bänder als Tunnel rund um den Rock nähen: ${hoops.map((y) => mm(y)).join(', ')} unter dem Bund.`], ['Push in the boning, overlap its ends by 5 cm, join them with tape and close the channels.', 'Die Stäbe einschieben, die Enden 5 cm überlappen lassen, mit Klebeband verbinden und die Tunnel schließen.']])
    }
    if (has(o.trim, 'peplum') && up && !low.legs) peplum(b, s, up, low)
    if (o.bib === 'bib') bib(b, s)
  }
  if (made.length) b.step(20, 'pockets', made.every((m) => m === 'epaulette') ? ['Make the epaulettes', 'Schulterklappen nähen'] : ['Sew on the pockets', 'Taschen aufnähen'], [
    made.some((m) => /Pocket|kangaroo|Patch/.test(m)) && ['Turn the upper edge of each pocket to the wrong side twice and sew it. Press the other edges under.', 'Die Oberkante jeder Tasche zweimal auf links umschlagen und nähen. Die übrigen Kanten nach links bügeln.'],
    made.some((m) => /Pocket|kangaroo|Patch/.test(m)) && ['Pin the pockets to the marked places and sew close to the edge. Sew small triangles at the upper corners: they take the strain.', 'Die Taschen an die markierten Stellen stecken und knappkantig annähen. An den oberen Ecken kleine Dreiecke nähen: Sie halten den Zug aus.'],
    made.some((m) => /Flap/.test(m)) && ['Sew the flaps in pairs, turn them and sew them on 1 cm above the pockets.', 'Die Klappen paarweise nähen, wenden und 1 cm über den Taschen annähen.'],
    ...patchSteps,
  ], { pieces: made })

  // ---- Belts and sashes
  const waistAt = up ? up.waistY - (low && !o.apart ? o.seamUp : 0) : 0
  if (o.belt !== 'none') {
    const wide = { tie: 45, buckle: 45, obi: 150, sash: 90 }[o.belt] * s, body = w.waist + Math.max(0, o.ease) * 0.3, L = o.belt === 'buckle' ? body + 250 * s : o.belt === 'obi' ? body * 2 : body * 2 + 300 * s
    b.strip('belt', o.belt === 'obi' ? ['Obi sash', 'Obi'] : o.belt === 'sash' ? ['Sash', 'Schärpe'] : ['Belt', 'Gürtel'], L / 2, 2 * wide, { fold: 'fold', crease: true, cut: [{ cloth: o.belt === 'obi' || o.belt === 'sash' ? 'contrast' : 'main', count: 1 }, ...(o.belt === 'buckle' || o.belt === 'obi' ? [{ cloth: 'interfacing' as const, count: 1 }] : [])] })
    b.extra({ k: 'belt', y: waistAt - wide / 2, h: wide, tint: o.belt === 'obi' || o.belt === 'sash' ? 'trim' : 'main', knot: o.belt === 'tie' || o.belt === 'sash' ? 'front' : o.belt === 'obi' ? 'back' : undefined, buckle: o.belt === 'buckle', from: up ? 'neck' : 'waist' })
    if (o.belt === 'buckle') b.need([`Belt buckle for a belt ${mm(wide)} wide`, `Gürtelschnalle für ${mm(wide)} Gürtelbreite`])
    b.step(180, 'belt', o.belt === 'obi' || o.belt === 'sash' ? ['Sew the sash', 'Schärpe nähen'] : ['Sew the belt', 'Gürtel nähen'], [['Fold the belt lengthwise, right sides together, and sew the long edge and the ends, leaving a gap in the middle.', 'Den Gürtel längs rechts auf rechts falten, die lange Kante und die Enden nähen und in der Mitte eine Lücke lassen.'], ['Turn it, press it and close the gap by topstitching all round.', 'Wenden, bügeln und die Lücke durch Absteppen rundherum schließen.'], o.belt === 'buckle' ? ['Sew on the buckle and add two belt loops of 1 × 6 cm at the side seams.', 'Die Schnalle annähen und an den Seitennähten zwei Gürtelschlaufen von 1 × 6 cm anbringen.'] : o.belt === 'tie' ? ['Sew two loops of 1 × 6 cm to the side seams at waist height.', 'In Taillenhöhe zwei Schlaufen von 1 × 6 cm an die Seitennähte nähen.'] : ['Wrap it twice round the waist and tie it.', 'Zweimal um die Taille wickeln und binden.']], { pieces: ['belt'] })
  }
  if (has(o.trim, 'dirndlApron')) apron(b, s, low)
  // ---- Lining
  if (o.lining) {
    const ids = ['front', 'back', 'sleeve', 'skirtFront', 'skirtBack', 'gore']
    for (const p of b.pieces) if (ids.includes(p.id)) p.cut = [...p.cut, { cloth: 'inner', count: p.cut[0].count, pair: p.cut[0].pair }]
    b.step(165, 'lining', ['Sew and insert the lining', 'Futter nähen und einsetzen'], [['Sew the lining pieces together like the outer garment. Leave a gap of 20 cm in one side seam.', 'Die Futterteile wie das Kleidungsstück zusammennähen. In einer Seitennaht 20 cm offen lassen.'], ['Cut the lining 2 cm shorter than the outer fabric. Trim away what the facings already cover.', 'Das Futter 2 cm kürzer zuschneiden als den Oberstoff. Was die Belege schon verdecken, abschneiden.'], ['Sew lining and facings together, right sides facing. Turn through the gap, sew the lining hem loosely by hand and close the gap.', 'Futter und Belege rechts auf rechts zusammennähen. Durch die Lücke wenden, den Futtersaum locker von Hand annähen und die Lücke schließen.']])
  }
  void clamp
}

function bag(b: Build, s: number) {
  if (b.pieces.some((p) => p.id === 'seamBag')) return
  const H = 270 * s, W = 160 * s, a = b.o.sa
  b.piece('seamBag', [line('side', pt(0, 0), pt(0, 175 * s), a), curve('outer', [...bezier(pt(0, 175 * s), pt(W * 0.2, H), pt(W, H * 1.08), pt(W, H * 0.66), 18), ...bezier(pt(W, H * 0.66), pt(W, H * 0.35), pt(W * 0.6, H * 0.12), pt(W * 0.35, 0), 14).slice(1)], a), line('top', pt(W * 0.35, 0), pt(0, 0), a)], { name: ['Side pocket bag', 'Seitentaschenbeutel'], count: 4, pair: true, cloth: 'inner', labelAt: pt(W * 0.5, H * 0.55), grain: [pt(W * 0.25, H * 0.25), pt(W * 0.25, H * 0.6)] })
  b.step(109, 'seamPockets', ['Prepare the side pockets', 'Seitentaschen vorbereiten'], [['Sew one pocket bag to each side edge of front and back, right sides together, at the same height.', 'An jede Seitenkante von Vorder- und Rückenteil einen Taschenbeutel rechts auf rechts nähen, alle auf gleicher Höhe.'], ['When you close the side seam, sew round the bags instead of straight past them.', 'Beim Schließen der Seitennaht um die Beutel herumnähen statt gerade an ihnen vorbei.']], { pieces: ['seamBag'], edges: ['side'] })
}

function bib(b: Build, s: number) {
  const { w, o } = b, H = (w.backLength * 0.56), top = w.chest * 0.13, low = w.waist * 0.2, sa = o.sa
  b.piece('bib', [line('top', pt(0, 0), pt(top, 0), 30), curve('outer', bezier(pt(top, 0), pt(top + 4, H * 0.45), pt(low * 0.85, H * 0.8), pt(low, H), 20), sa), line('waist', pt(low, H), pt(0, H), sa), line('fold', pt(0, H), pt(0, 0), 0)], { name: ['Bib', 'Latz'], fold: 'fold', count: 2, labelAt: pt(top * 0.55, H * 0.5) })
  const L = w.backLength * 1.35
  b.strip('bibStrap', ['Strap', 'Träger'], 90 * s, L, { count: 2, crease: false, marks: [{ kind: 'line', from: pt(45 * s, 0), to: pt(45 * s, L), label: 'foldLine' }], grain: [pt(25 * s, L * 0.2), pt(25 * s, L * 0.7)] })
  b.need(['2 dungaree buckles with buttons', '2 Latzhosenschnallen mit Knöpfen'])
  b.scene.hulls.push({ from: w.waistH - 2, to: w.waistH + H - 8, span: (4 * top) / w.chest, gap: 12, flare: 0, taper: low / top, lines: true })
  b.extra({ k: 'strap', x: top * 0.72, from: w.waistH + H - 20, to: w.waistH + 4, w: 38 * s, lift: 12, buckle: true })
  b.step(144, 'bib', ['Sew the bib and straps', 'Latz und Träger nähen'], [['Lay both bib pieces right sides together, sew sides and top, turn and topstitch.', 'Beide Latzteile rechts auf rechts legen, Seiten und Oberkante nähen, wenden und absteppen.'], ['Fold each strap lengthwise, sew it, turn it and press it flat.', 'Jeden Träger längs falten, nähen, wenden und flach bügeln.'], ['Catch the lower edge of the bib between the layers of the waistband at the middle of the front.', 'Die Unterkante des Latzes an der vorderen Mitte zwischen die Bundlagen fassen.'], ['Sew the straps to the back waistband, 8 cm apart. Cross them over the back, fasten them to the bib and adjust the length.', 'Die Träger im Abstand von 8 cm an den hinteren Bund nähen. Auf dem Rücken kreuzen, am Latz befestigen und die Länge einstellen.']], { pieces: ['bib', 'bibStrap'] })
  const Y = 0
  b.flat.push({ poly: [pt(-low, Y), pt(-top, Y - H), pt(top, Y - H), pt(low, Y)], fill: 'right', lines: [[pt(-top * 0.7, Y - H), pt(-top * 0.45, Y - H * 1.7)], [pt(top * 0.7, Y - H), pt(top * 0.45, Y - H * 1.7)]] })
}

/** A short flared skirt caught in the waist seam. */
function peplum(b: Build, s: number, up: Upper, low: Lower) {
  const sa = b.o.sa, r = (low.halfAt(0, true) + low.halfAt(0, false)) / Math.PI, L = 170 * s, seg = (a: number, d: number) => pt(Math.sin(a) * d, Math.cos(a) * d)
  const arc = (R: number, back = false) => Array.from({ length: 25 }, (_, i) => seg((Math.PI / 2) * (back ? 1 - i / 24 : i / 24), R))
  b.piece('peplum', [curve('waist', arc(r), sa), line('side', seg(Math.PI / 2, r), seg(Math.PI / 2, r + L), sa), curve('hem', arc(r + L, true), 12, true), line('fold', seg(0, r + L), seg(0, r), 0)], { name: ['Peplum', 'Schößchen'], fold: 'fold', count: 2, pair: false, labelAt: seg(0.7, r + L / 2), grain: [seg(0.15, r + 20), pt(seg(0.15, r + 20).x, r + L * 0.8)] })
  b.scene.hulls.push({ from: b.w.waistH - L * 0.93, to: b.w.waistH + 2, span: 1, gap: 9, flare: 70, folds: 9 })
  const Y = up.waistY - b.o.seamUp, x = low.halfAt(0, true)
  b.flat.push({ poly: [pt(-x, Y), pt(x, Y), pt(x + 75 * s, Y + L * 0.94), pt(0, Y + L), pt(-x - 75 * s, Y + L * 0.94)], fill: 'right' })
  b.step(150, 'peplum', ['Sew the peplum into the waist seam', 'Schößchen in die Taillennaht fassen'], [
    ['Before you join top and skirt: sew the side seams of the peplum, leaving the one at the zip open, and hem its lower edge narrowly.', 'Bevor du Oberteil und Rock verbindest: Die Seitennähte des Schößchens schließen, am Reißverschluss offen lassen, und die Unterkante schmal säumen.'],
    ['Clip the waist edge every 2 cm so that it opens into a straight line. Baste it to the right side of the skirt, side seams matching.', 'Die Taillenkante alle 2 cm einschneiden, damit sie sich gerade legt. Auf die rechte Seite des Rocks heften, die Seitennähte treffen aufeinander.'],
    ['Then sew top and skirt together as described. The peplum lies between them and falls over the skirt.', 'Dann Oberteil und Rock wie beschrieben zusammennähen. Das Schößchen liegt dazwischen und fällt über den Rock.'],
  ], { pieces: ['peplum'], edges: ['waist'] })
}

function apron(b: Build, s: number, low?: Lower) {
  const { w, o } = b, L = (low?.endY ?? 500) - 40 * s, half = w.waist * 0.36
  b.piece('overApron', [line('waist', pt(0, 0), pt(half * 1.5, 0), o.sa), line('side', pt(half * 1.5, 0), pt(half * 1.5, L), 20), line('hem', pt(half * 1.5, L), pt(0, L), 40, true), line('fold', pt(0, L), pt(0, 0), 0)], { name: ['Apron', 'Schürze'], fold: 'fold', cloth: 'contrast', gathered: true, labelAt: pt(half * 0.8, L * 0.5) })
  b.strip('apronBand', ['Apron band', 'Schürzenband'], w.waist + 250 * s, 80 * s, { fold: 'fold', crease: true, cloth: 'contrast' })
  b.extra({ k: 'patch', panel: low?.panels.front[0] ?? 'front', poly: whole2(low, half, L), tint: 'trim', lift: 6 })
  b.step(178, 'apron', ['Sew the apron', 'Schürze nähen'], [['Hem the sides and the lower edge. Gather the upper edge to about 55 cm.', 'Seiten und Unterkante säumen. Die Oberkante auf etwa 55 cm einkräuseln.'], ['Fold the band over the gathered edge, middle on middle, and sew it along its whole length. Tie it into a bow.', 'Das Band Mitte auf Mitte um die gekräuselte Kante legen und auf ganzer Länge absteppen. Zur Schleife binden.']], { pieces: ['overApron', 'apronBand'] })
}
const whole2 = (low: Lower | undefined, half: number, L: number): Pt[] => {
  const at = (y: number) => (low ? low.halfAt(y, true) * 0.78 : half)
  const r = Array.from({ length: 9 }, (_, i) => { const y = 2 + ((L - 2) * i) / 8; return pt(at(y), y) })
  return [...r, ...r.map((p) => pt(-p.x, p.y)).reverse()]
}
