import type { Edge } from '../../pattern/piece'
import { add, bezier, Build, clamp, curve, line, mm, pt, whole, type Pt } from './build'
import { fallCollar } from './collars'
import { has } from './options'

/**
 * Cloth that hangs from shoulders or waist without sleeves. item: circle (capes, cloaks, ponchos), square (poncho), apron, bibapron, wrap (sarong),
 * toga, dhoti, tabard. p1 share of a circle in degrees, len length in percent from the neck (capes) or waist to the floor.
 */
export function cape(b: Build) {
  const { w, o } = b, s = w.child ? w.height / 1700 : 1, sa = o.sa, neckH = w.waistH + w.backLength + 22 * s
  if (o.item === 'apron' || o.item === 'bibapron') return apron(b, s)
  if (o.item === 'wrap') return sarong(b, s)
  if (o.item === 'toga' || o.item === 'dhoti') return draped(b, s)
  const open = o.front !== 'plain', round = o.item !== 'square', L = Math.max(150 * s, ((neckH - 20 * s) * o.len) / 100), lower = neckH - L * 0.96, deg = clamp(o.p1 || 270, 120, 360), q = (deg * Math.PI) / 180 / 4
  const neckL = w.neck + 50 * s + (open ? 0 : 120 * s), r = neckL / (4 * q), at = (a: number, d: number) => pt(Math.sin(a) * d, Math.cos(a) * d)
  const head = w.head + 20
  if (round) {
    // A quarter of the circle, with the middle on the fold. A little is taken out at the shoulder so that it does not stand off.
    const arc = (R: number, rev = false) => Array.from({ length: 33 }, (_, i) => at(q * (rev ? 1 - i / 32 : i / 32), R)), R = r + L, drop = 34 * s
    const side = (): Pt[] => { const a = at(q, r), z = at(q, R), d = at(q + Math.PI / 2, 1); return bezier(a, pt(a.x + (z.x - a.x) * 0.12 - d.x * 10 * s, a.y + (z.y - a.y) * 0.12 - d.y * 10 * s), pt(a.x + (z.x - a.x) * 0.25, a.y + (z.y - a.y) * 0.25), z, 24) }
    const e = (front: boolean): Edge[] => { const n = arc(r).map((p, i) => (front ? pt(p.x, p.y + drop * (1 - i / 32) ** 2) : p)); return [curve('neckline', n, sa), curve('side', side(), sa), { ...curve('hem', arc(R, true), 15), hem: true }, line(front && open ? 'front' : 'fold', at(0, R), n[0], front && open ? 40 : 0)] }
    for (const f of [true, false]) { const ed = e(f); b.piece(f ? 'front' : 'back', ed, { name: f ? ['Front', 'Vorderteil'] : ['Back', 'Rückenteil'], fold: f && open ? undefined : 'fold', count: f && open ? 2 : 1, labelAt: at(q * 0.5, r + L * 0.5), grain: [pt(40 * s, r + L * 0.3), pt(40 * s, r + L * 0.7)], notches: [{ edge: 'side', at: L * 0.3, double: !f }] }) }
    b.step(10, 'shoulders', ['Close the shoulder seams', 'Schulternähte schließen'], [['Lay front and back right sides together and sew the side seams from the neck down. The first bit is curved: it shapes the shoulder.', 'Vorder- und Rückenteil rechts auf rechts legen und die Seitennähte vom Hals nach unten nähen. Das erste Stück ist gebogen: Es formt die Schulter.'], ['Press the seams open.', 'Die Nähte auseinanderbügeln.']], { pieces: ['front', 'back'], edges: ['side'] })
  } else {
    const W = Math.min(w.armLength + w.shoulder / 2, b.fabric / 2 - 20) * ((o.p2 || 85) / 100), slit = head / 4
    b.piece('front', [curve('neckline', bezier(pt(0, 70 * s), pt(slit * 0.6, 70 * s), pt(slit * 1.1, 30 * s), pt(slit * 1.1, 0), 20), sa), line('shoulder', pt(slit * 1.1, 0), pt(W, 0), sa), line('side', pt(W, 0), pt(W, L), 20, true), line('hem', pt(W, L), pt(0, L), 20, true), line('fold', pt(0, L), pt(0, 70 * s), 0)], { name: ['Front', 'Vorderteil'], fold: 'fold', labelAt: pt(W * 0.5, L * 0.5) })
    b.piece('back', [curve('neckline', bezier(pt(0, 22 * s), pt(slit * 0.6, 22 * s), pt(slit * 1.1, 14 * s), pt(slit * 1.1, 0), 20), sa), line('shoulder', pt(slit * 1.1, 0), pt(W, 0), sa), line('side', pt(W, 0), pt(W, L), 20, true), line('hem', pt(W, L), pt(0, L), 20, true), line('fold', pt(0, L), pt(0, 22 * s), 0)], { name: ['Back', 'Rückenteil'], fold: 'fold', labelAt: pt(W * 0.5, L * 0.5) })
    b.step(10, 'shoulders', ['Close the shoulder seams', 'Schulternähte schließen'], [['Lay front and back right sides together, sew both shoulder seams and press them open.', 'Vorder- und Rückenteil rechts auf rechts legen, beide Schulternähte nähen und auseinanderbügeln.']], { pieces: ['front', 'back'], edges: ['shoulder'] })
  }
  const nl = round ? neckL : head + 60 * s
  if (o.collar === 'hood') {
    const tall = w.head * 0.6 + 40 * s, deep = w.head * 0.46 + 40 * s, big = has(o.trim, 'deepHood') ? 1.18 : 1, T = tall * big, D = Math.max(deep * big, nl / 2)
    b.piece('hood', [line('neck', pt(0, 0), pt(nl / 2, 0), sa), curve('back', bezier(pt(nl / 2, 0), pt(D + 30 * s, -T * 0.35), pt(D + 40 * s, -T), pt(D * 0.45, -T), 30), sa), line('top', pt(D * 0.45, -T), pt(0, -T + 10), sa), line('face', pt(0, -T + 10), pt(0, 0), 30, true)], { name: ['Hood', 'Kapuze'], count: 2, pair: true, labelAt: pt(D * 0.5, -T * 0.5), notches: [{ edge: 'neck', at: nl / 4 }] })
    b.extra({ k: 'hood', face: big > 1 ? 1.3 : 1.05, roomy: big > 1 ? 1.35 : 1.15 })
    b.step(20, 'hood', ['Sew the hood', 'Kapuze nähen'], [['Lay both hood pieces right sides together and sew the back curve and the top.', 'Beide Kapuzenteile rechts auf rechts legen, die hintere Rundung und die Oberkante nähen.'], ['Turn the face edge 3 cm to the inside and sew it down. Sew the hood to the neckline, seam to centre back.', 'Die Gesichtskante 3 cm nach innen umschlagen und feststeppen. Die Kapuze an den Ausschnitt nähen, Naht auf die hintere Mitte.']], { pieces: ['hood', 'back'], edges: ['back', 'neck', 'neckline'] })
  } else if (o.collar === 'stand' || o.collar === 'shirt') {
    const h = o.collarH, c = fallCollar(nl / 2, h, h * 0.9, o.collar === 'stand' ? 14 * s : 6)
    b.piece('collar', [curve('outer', c.outer, sa), line('point', c.point[0], c.point[1], sa), curve('neck', c.neck, sa), line('fold', c.fold[0], c.fold[1], 0)], { name: ['Collar', 'Kragen'], fold: 'fold', cut: [{ cloth: 'main', count: 2 }, { cloth: 'interfacing', count: 1 }], labelAt: pt(nl * 0.22, h * 0.5) })
    b.scene.hulls.push({ from: neckH - 12 * s, to: neckH + h * (o.collar === 'stand' ? 0.9 : 0.55), span: h > 70 * s ? 0.6 : 0.84, at: 0.5, gap: h > 70 * s ? 24 : 10, flare: -h * (o.collar === 'stand' ? 0.25 : 0), tint: 'trim' })
    b.step(20, 'collar', ['Make and sew on the collar', 'Kragen nähen und annähen'], [['Iron interfacing to one collar piece, sew both right sides together along the outer edge and the ends, turn and press.', 'Vlieseline auf ein Kragenteil bügeln, beide rechts auf rechts an Außenkante und Enden nähen, wenden und bügeln.'], ['Sew it to the neckline, turn the inner edge under and sew it down by hand.', 'An den Ausschnitt nähen, die innere Kante einschlagen und von Hand annähen.']], { pieces: ['collar'], edges: ['outer', 'neck'] })
  } else {
    b.strip('binding', ['Neck binding', 'Halseinfassung'], nl, 60 * s, { crease: true, sa: 8 })
    b.step(20, 'binding', ['Bind the neckline', 'Ausschnitt einfassen'], [['Sew the strip to the right side of the neckline, fold it over the allowance and sew it down inside.', 'Den Streifen rechts auf rechts an den Ausschnitt nähen, über die Zugabe klappen und innen annähen.']], { pieces: ['binding'] })
  }
  if (has(o.trim, 'fur')) { b.strip('furBand', ['Trim for the edges', 'Besatz für die Kanten'], 600 * s, 180 * s, { cloth: 'contrast', count: 6 }); b.step(40, 'fur', ['Sew on the edge trim', 'Kantenbesatz annähen'], [['Join the strips, fold them lengthwise and sew them round front edges and hem. Long-haired fabric is cut from the back with a blade, never with scissors.', 'Die Streifen zusammensetzen, längs falten und um vordere Kanten und Saum nähen. Langhaariger Stoff wird von der Rückseite mit einer Klinge geschnitten, nie mit der Schere.']], { pieces: ['furBand'] }) }
  if (has(o.trim, 'armslits')) { b.step(12, 'slits', ['Work the arm slits', 'Armschlitze arbeiten'], [[`Leave ${mm(230 * s)} of each side seam open, starting ${mm(330 * s)} below the neck. Turn the edges in and sew them down.`, `In jeder Seitennaht ${mm(230 * s)} offen lassen, ab ${mm(330 * s)} unter dem Hals. Die Kanten nach innen umschlagen und feststeppen.`]]) }
  if (open) {
    const tie = o.front === 'open' || o.front === 'wrap'
    if (tie) b.need([`Ribbon or cord for tying, 2 × ${mm(400 * s)}`, `Band oder Kordel zum Binden, 2 × ${mm(400 * s)}`]); else b.need([`${Math.round(o.buttonCount)} ${has(o.trim, 'frogs') ? 'clasps' : 'buttons'}, ${o.buttonSize} mm`, `${Math.round(o.buttonCount)} ${has(o.trim, 'frogs') ? 'Schließen' : 'Knöpfe'}, ${o.buttonSize} mm`])
    b.step(30, 'front', ['Finish the front edges', 'Vordere Kanten fertigstellen'], [['Turn the front edges 4 cm to the inside, fold the raw edge under and sew.', 'Die vorderen Kanten 4 cm nach innen umschlagen, die Schnittkante einschlagen und nähen.'], tie ? ['Sew a ribbon to each side of the neckline.', 'An jede Seite des Ausschnitts ein Band nähen.'] : ['Sew on the fastening at the neck and, if you like, further down.', 'Den Verschluss am Hals und nach Wunsch weiter unten annähen.']], { pieces: ['front'], edges: ['front'] })
  }
  if (o.lining) { b.pieces.forEach((p) => { if (['front', 'back', 'hood'].includes(p.id)) p.cut = [...p.cut, { ...p.cut[0], cloth: 'inner' }] }); b.step(35, 'lining', ['Line it', 'Füttern'], [['Sew the lining like the outer layer. Lay both right sides together, sew front edges, hem and neckline, leave a gap of 20 cm and turn it.', 'Das Futter wie die äußere Lage nähen. Beide rechts auf rechts legen, vordere Kanten, Saum und Hals nähen, 20 cm offen lassen und wenden.'], ['Press and topstitch the edges.', 'Bügeln und die Kanten absteppen.']]) }
  else b.step(50, 'hem', ['Sew the hem', 'Saum nähen'], [round ? ['Let it hang for a day, even out the hem, then turn it up narrowly twice and sew.', 'Einen Tag hängen lassen, den Saum begradigen, dann zweimal schmal umschlagen und nähen.'] : ['Turn up 2 cm all round and sew. Fringe is an alternative: sew a line 5 cm from the edge and pull out the cross threads.', 'Rundherum 2 cm umschlagen und nähen. Alternativ Fransen: 5 cm von der Kante eine Linie nähen und die Querfäden herausziehen.']], { pieces: ['front', 'back'], edges: ['hem'] })
  b.scene.hulls.unshift({ from: Math.max(6, lower), to: neckH + 4 * s, span: open ? (o.front === 'open' ? 0.86 : 0.965) : 1, at: 0.5, gap: 8 + o.layer * 3, flare: (L * deg) / 360 * 0.16, folds: Math.round((deg / 360) * 15 + 2), arms: true, tint: 'main', taper: open ? (o.front === 'open' ? 0.92 : 1) : 1, point: o.item === 'square' ? 120 * s : 0 })
  if (has(o.trim, 'bow')) b.extra({ k: 'bow', panel: 'hull', at: pt(0, neckH - 25 * s), w: 130 * s, tint: 'trim' })
  b.scene.focus = o.len > 45 ? 'whole' : 'upper'
  const wd = round ? Math.min(w.shoulder / 2 + L * (deg / 360) * 0.75, w.shoulder / 2 + L * 0.7) : w.armLength * 0.85, n = w.neck / 6 + 8, sh = pt(w.shoulder / 2, 60 * s)
  const half = [pt(0, 70 * s), pt(n, 0), sh, pt(wd, L * 0.97), ...bezier(pt(wd, L * 0.97), pt(wd * 0.6, L * 1.02), pt(wd * 0.3, L * 1.02), pt(0, L), 10)]
  b.flat.push({ poly: whole([pt(0, 15), pt(n, 0), sh, pt(wd, L * 0.97), pt(0, L)]), fill: 'wrong' }, { poly: whole(half), fill: 'right', lines: open ? [[pt(0, 70 * s), pt(0, L)]] : [] })
  if (o.collar === 'hood') b.flat.unshift({ poly: whole([pt(0, -w.head * 0.5), pt(n * 1.5, -w.head * 0.42), pt(n * 2, -w.head * 0.15), pt(n * 1.4, 20), pt(0, 30)]), fill: 'right' })
  if (o.collar === 'stand' || o.collar === 'shirt') b.flat.unshift({ poly: whole([pt(0, -o.collarH * 0.6), pt(n * 1.2, -o.collarH * 0.8), pt(n * 1.1, 10), pt(0, 20)]), fill: 'right' })
  Object.assign(b.finished, { length: L, neck: nl, hemWidth: round ? 4 * q * (r + L) : 0 })
  void add
}

function apron(b: Build, s: number) {
  const { w, o } = b, L = (w.waistH * o.len) / 100, half = Math.min((w.hip * (o.p1 || 62)) / 200, b.fabric / 2 - 30), bibH = o.item === 'bibapron' ? w.backLength * 0.72 : 0, top = w.chest * 0.14, sa = o.sa
  if (bibH) b.piece('apron', [line('top', pt(0, 0), pt(top, 0), 40, true), curve('armhole', bezier(pt(top, 0), pt(top + 4, bibH * 0.6), pt(half * 0.7, bibH), pt(half, bibH), 24), 12), line('side', pt(half, bibH), pt(half, bibH + L), 25, true), line('hem', pt(half, bibH + L), pt(0, bibH + L), 40, true), line('fold', pt(0, bibH + L), pt(0, 0), 0)], { name: ['Apron', 'Schürze'], fold: 'fold', labelAt: pt(half * 0.5, bibH + L * 0.3) })
  else {
    const full = 1 + o.full / 100
    b.piece('apron', [line('waist', pt(0, 0), pt(half * full, 0), sa), line('side', pt(half * full, 0), pt(half * full, L), 25, true), line('hem', pt(half * full, L), pt(0, L), 40, true), line('fold', pt(0, L), pt(0, 0), 0)], { name: ['Apron', 'Schürze'], fold: 'fold', labelAt: pt(half * 0.5, L * 0.5), gathered: full > 1.05 })
    b.strip('band', ['Waistband with ties', 'Bund mit Bändern'], w.waist / 2 + 480 * s, 2 * o.bandH, { fold: 'fold', crease: true })
  }
  if (bibH) { b.strip('neckStrap', ['Neck strap', 'Nackenband'], 620 * s, 70 * s, { crease: true }); b.strip('tie', ['Tie', 'Bindeband'], 850 * s, 70 * s, { count: 2, crease: true }) }
  const pk = o.pockets !== '', PW = (has(o.pockets, 'wide') ? 340 : 200) * s, PH = 180 * s, py = bibH + Math.min(60 * s, L * 0.2)
  if (pk && L > 250 * s) { b.piece('pocket', [line('top', pt(-PW / 2, 0), pt(PW / 2, 0), 30), curve('outer', [pt(PW / 2, 0), pt(PW / 2, PH), pt(-PW / 2, PH), pt(-PW / 2, 0)], 10)], { name: ['Pocket', 'Tasche'], labelAt: pt(0, PH * 0.5), marks: has(o.pockets, 'split') ? [{ kind: 'line', from: pt(0, 0), to: pt(0, PH) }, { kind: 'line', from: pt(-PW * 0.25, 0), to: pt(-PW * 0.25, PH) }] : [] }); b.step(10, 'pocket', ['Sew on the pocket', 'Tasche aufnähen'], [['Hem the upper edge of the pocket, press the other edges under and sew it to the middle of the apron.', 'Die Oberkante der Tasche säumen, die übrigen Kanten nach links bügeln und die Tasche mittig auf die Schürze nähen.'], has(o.pockets, 'split') && ['Divide it with vertical seams for your tools.', 'Mit senkrechten Nähten in Fächer für dein Werkzeug teilen.']], { pieces: ['pocket', 'apron'] }) }
  b.step(20, 'hems', ['Hem the edges', 'Kanten säumen'], [['Turn the sides and the lower edge under twice and sew.', 'Seiten und Unterkante zweimal umschlagen und nähen.'], !!bibH && ['Bind the curved edges with bias tape or turn them under narrowly. Turn the upper edge down 4 cm and sew.', 'Die runden Kanten mit Schrägband einfassen oder schmal umschlagen. Die Oberkante 4 cm umschlagen und nähen.']], { pieces: ['apron'], edges: ['side', 'hem', 'armhole', 'top'] })
  b.step(30, 'bands', bibH ? ['Make and sew on the bands', 'Bänder nähen und annähen'] : ['Sew on the band', 'Bund annähen'], bibH ? [['Fold each band lengthwise, press both long edges to the middle, fold again and sew.', 'Jedes Band längs falten, beide langen Kanten zur Mitte bügeln, wieder falten und absteppen.'], ['Sew the neck strap to the upper corners and the ties to the corners at the waist.', 'Das Nackenband an die oberen Ecken und die Bindebänder an die Ecken in Taillenhöhe nähen.']] : [o.full > 5 && ['Gather the upper edge.', 'Die Oberkante einkräuseln.'], ['Lay the middle of the band on the middle of the upper edge, sew it on, fold it over and sew along the whole band and its ties.', 'Die Mitte des Bundes auf die Mitte der Oberkante legen, annähen, umklappen und den ganzen Bund mit den Bändern absteppen.']], { pieces: bibH ? ['neckStrap', 'tie', 'apron'] : ['band', 'apron'] })
  const H = w.waistH, span = Math.min(0.62, (2 * half) / w.hip)
  b.scene.hulls.push({ from: Math.max(8, H - L), to: H + (bibH ? 6 : 0), span, gap: 9, flare: 25, folds: o.full > 5 ? 9 : 0, lines: true })
  if (bibH) b.scene.hulls.push({ from: H, to: H + bibH, span: (2 * top) / w.chest, taper: Math.min(2.4, span / ((2 * top) / w.chest)), gap: 9, lines: true })
  b.scene.hulls.push({ from: H - 12 * s, to: H + 12 * s, span: 1, gap: 15, tint: 'trim' })
  if (bibH) b.extra({ k: 'strap', x: top * 0.85, from: H + bibH - 8, to: H + w.backLength + 5 * s, w: 24 * s, lift: 5, tint: 'trim', neck: true })
  if (pk && L > 250 * s) b.extra({ k: 'patch', panel: 'hull', poly: [pt(-PW / 2, H - (py - bibH)), pt(PW / 2, H - (py - bibH)), pt(PW / 2, H - (py - bibH) - PH), pt(-PW / 2, H - (py - bibH) - PH)], lift: 3 })
  b.extra({ k: 'bow', panel: 'hull', at: pt(0, -H), w: 150 * s, tint: 'trim' })
  b.scene.focus = bibH ? 'whole' : 'lower'
  const poly = bibH ? whole([pt(0, 0), pt(top, 0), ...bezier(pt(top, 0), pt(top + 4, bibH * 0.6), pt(half * 0.7, bibH), pt(half, bibH), 14), pt(half, bibH + L), pt(0, bibH + L)]) : whole([pt(0, 0), pt(half * 0.85, 0), pt(half, L), pt(0, L)])
  b.flat.push({ poly, fill: 'right', lines: pk ? [[pt(-PW / 2, py), pt(PW / 2, py), pt(PW / 2, py + PH), pt(-PW / 2, py + PH), pt(-PW / 2, py)]] : [] })
  Object.assign(b.finished, { length: L + bibH, width: 2 * half })
}

function sarong(b: Build, s: number) {
  const { w, o } = b, L = (w.waistH * o.len) / 100, W = w.hip * ((o.p1 || 170) / 100)
  b.strip('cloth', ['Cloth', 'Tuch'], W / 2, L, { fold: 'fold', sa: 15 })
  b.step(10, 'hem', ['Hem the cloth', 'Tuch säumen'], [['Turn all four edges under narrowly twice, mitre the corners and sew.', 'Alle vier Kanten zweimal schmal umschlagen, die Ecken als Briefecken falten und nähen.']], { pieces: ['cloth'] })
  b.step(20, 'wear', ['Tie it', 'So wird es gebunden'], [['Hold the cloth behind you at waist or hip height, the long edge at the top.', 'Das Tuch in Taillen- oder Hüfthöhe hinter dich halten, die lange Kante oben.'], ['Bring one end across the front to the opposite hip, lay the other over it and knot both corners at the side.', 'Ein Ende quer über die Front zur anderen Hüfte führen, das andere darüberlegen und beide Ecken an der Seite verknoten.']])
  const H = w.waistH - 40 * s
  b.scene.hulls.push({ from: H - L * 0.97, to: H, span: 1, gap: 8, flare: 40, folds: 5 }, { from: H - L * 0.97, to: H + 3, span: 0.42, at: 0.06, gap: 15, flare: 40, slant: L * 0.3 })
  b.extra({ k: 'bow', panel: 'hull', at: pt(w.hip * 0.15, H - 10), w: 110 * s, tint: 'main' })
  b.scene.focus = 'lower'
  b.flat.push({ poly: whole([pt(0, 0), pt(w.hip / 4, 0), pt(w.hip / 4 + 30, L), pt(0, L)]), fill: 'right', lines: [[pt(w.hip / 5, 0), pt(-w.hip / 8, L)]] })
  Object.assign(b.finished, { length: L, width: W })
}

function draped(b: Build, s: number) {
  const { w, o } = b, toga = o.item === 'toga', W = toga ? Math.min(5000, w.height * 2.9) : 4500 * s, H = toga ? w.height * 0.85 : Math.min(1150 * s, w.waistH * 1.02), n = Math.ceil(W / (b.fabric - 40))
  // A very long cloth: joined from widths of fabric.
  const X = W / 2 / n
  b.piece('cloth', toga ? [line('top', pt(0, 0), pt(X, 0), 15), line('side', pt(X, 0), pt(X, H), 15), curve('hem', [pt(X, H), pt(0, H)], 15), line('fold', pt(0, H), pt(0, 0), 0)] : [line('top', pt(0, 0), pt(X, 0), 15), line('side', pt(X, 0), pt(X, H), 15), line('hem', pt(X, H), pt(0, H), 15), line('fold', pt(0, H), pt(0, 0), 0)], { name: ['Width of cloth', 'Stoffbahn'], fold: 'fold', count: n, labelAt: pt(X * 0.5, H * 0.5) })
  b.step(10, 'join', ['Join and hem the cloth', 'Tuch zusammensetzen und säumen'], [[`Sew the ${n} widths together at the short sides with flat seams, so that the cloth is ${mm(W)} long.`, `Die ${n} Bahnen an den kurzen Seiten mit Kappnähten zusammennähen, sodass das Tuch ${mm(W)} lang ist.`], toga ? ['Round off the two lower corners in a wide arc. Hem all edges narrowly.', 'Die beiden unteren Ecken in einem weiten Bogen abrunden. Alle Kanten schmal säumen.'] : ['Hem all edges narrowly. A woven border along the long sides is traditional.', 'Alle Kanten schmal säumen. Eine Webborte an den langen Seiten ist traditionell.']], { pieces: ['cloth'] })
  const waist = w.waistH, neck = waist + w.backLength
  if (toga) {
    b.step(20, 'wear', ['Drape the toga', 'So wird die Toga gelegt'], [['Lay the straight edge over the left shoulder from behind, so that the front end almost reaches the floor.', 'Die gerade Kante von hinten über die linke Schulter legen, sodass das vordere Ende fast bis zum Boden reicht.'], ['Bring the rest across the back, under the right arm and over the front in deep folds.', 'Den Rest über den Rücken, unter dem rechten Arm hindurch und in tiefen Falten über die Front führen.'], ['Throw the end back over the left shoulder and let it fall down the back. A tunic is worn underneath.', 'Das Ende wieder über die linke Schulter werfen und am Rücken herabfallen lassen. Darunter wird eine Tunika getragen.']])
    b.scene.hulls.push({ from: 60 * s, to: waist + w.backLength * 0.45, span: 1, gap: 22, flare: 110, folds: 15 }, { from: waist * 0.72, to: waist + w.backLength * 0.56, span: 0.72, at: 0.1, gap: 32, flare: 40, slant: 300 * s, folds: 9 })
    b.extra({ k: 'strap', x: w.shoulder * 0.27, from: waist + w.backLength * 0.3, to: waist + w.backLength * 0.3, w: 190 * s, lift: 26, back: -1 })
  } else {
    b.step(20, 'wear', ['Wrap the dhoti', 'So wird der Dhoti gewickelt'], [['Hold the middle of the cloth behind your waist and knot the two sides at the front.', 'Die Mitte des Tuchs hinten an die Taille halten und beide Seiten vorn verknoten.'], ['Pleat the left end lengthwise, pass it between the legs and tuck it in at the back.', 'Das linke Ende längs in Falten legen, zwischen den Beinen hindurchführen und hinten einstecken.'], ['Pleat the right end and tuck it in at the front waist.', 'Das rechte Ende in Falten legen und vorn in die Taille stecken.']])
    b.scene.hulls.push({ from: w.inseam * 0.35, to: waist, span: 1, gap: 14, flare: 60, folds: 12 }, { from: w.inseam * 0.45, to: waist + 6, span: 0.16, gap: 30, flare: 20, folds: 6, tint: 'main' }, { from: waist - 30 * s, to: waist + 14, span: 1, gap: 24 })
  }
  b.scene.focus = 'whole'
  b.flat.push({ poly: [pt(-X, 0), pt(X, 0), pt(X, H * 0.6), pt(X * 0.5, H), pt(-X * 0.5, H), pt(-X, H * 0.6)], fill: 'right' })
  Object.assign(b.finished, { length: H, width: W }); void neck
}
