import { bisect } from '../../pattern/geom'
import { unfold, type Edge, type Mark } from '../../pattern/piece'
import { sideCurve } from '../curves'
import type { Seam } from '../types'
import { add, bezier, Build, clamp, curve, length, lerp, line, mm, mul, pt, sewer, sub, unit, whole, type Pt } from './build'
import type { Upper } from './upper'
import { waistEnd, type Lower } from './waist'

/** Side seam through its knots, no longer below the waist than the middle line, so that the hem hangs level. */
function level(knots: Pt[], end: number): Pt[] {
  const full = sideCurve(knots), out: Pt[] = []
  let run = 0
  for (const q of full) {
    const last = out[out.length - 1]
    if (last) { const l = Math.hypot(q.x - last.x, q.y - last.y); if (run + l >= end) return [...out, lerp(last, q, (end - run) / l)]; run += l }
    out.push(q)
  }
  return out
}
function hemLine(side: Pt[], end: number): Pt[] {
  const a = side[side.length - 1], c = pt(0, end)
  if (end - a.y < 1) return [a, c]
  const t = unit(sub(a, side[side.length - 2])), k = a.x * 0.4
  return bezier(a, add(a, mul(pt(-t.y, t.x), k)), pt(a.x * 0.4, end), c, 24)
}

export function skirt(b: Build, up?: Upper): Lower {
  const { w, o } = b, s = w.child ? w.height / 1700 : 1, sa = o.sa, knit = b.cloth.knit, joined = !!up && !o.apart, give = knit ? o.stretch / 100 : 0.01
  const soft = o.waistEnd === 'elastic' || o.waistEnd === 'drawstring' || o.waistEnd === 'tie', bandH = joined ? 0 : o.bandH, lowered = joined ? -o.seamUp : Math.max(0, -Math.min(0, o.riseAdj)), from = lowered + bandH
  const L = Math.max(40 * s, Math.min((o.skirtLen / 100) * w.waistH, w.waistH - 12 * s) - from), hy = Math.max(25 * s, w.hipDepth - from), shape = o.skirt
  const hipW = Math.max(w.hip + o.hipEase, soft && !joined && !knit ? w.hip + 30 * s : 0), full = 1 + o.full / 100, wrapped = shape === 'wrap' || shape === 'kilt'
  const around = joined ? 2 * (up!.bottom.front + up!.bottom.back) : soft ? Math.min(hipW, Math.max(w.waist * 1.02, (w.hip + 15) / (1 + give * 0.7), hipW - 180 * s)) : w.waist + 12 + (w.hip - w.waist) * clamp(lowered / Math.max(1, w.hipDepth), 0, 1)
  const tops = joined ? { front: up!.bottom.front, back: up!.bottom.back } : { front: around / 4, back: around / 4 }
  const shell: Record<string, Edge[]> = {}, seams: Seam[] = [], sew = sewer(seams), wrap: NonNullable<Lower['wrap']> = {}
  const backOpen = (!joined && o.waistEnd === 'zip' && !wrapped) || (joined && o.back === 'zip'), frontOpen = joined && up!.split && o.front !== 'zip'
  const hemH = o.hemDepth, steps: [string, string][] = []
  let panels = { front: ['skirtFront'], back: ['skirtBack'] }, halfAt: Lower['halfAt'] = () => around / 4, hemW = 0, hipShown = hipW
  const cutOf = (id: string, name: [string, string], edges: Edge[], x: { marks?: Mark[]; split?: boolean; ext?: number; mid: number; h: number; gathered?: boolean }) => {
    const openHere = x.split, fold = edges[edges.length - 1]
    if (openHere) edges[edges.length - 1] = { ...fold, name: 'centre', sa: Math.max(sa, 15) }
    b.piece(id, edges, { name, fold: openHere ? undefined : fold.name, count: openHere ? 2 : 1, marks: x.marks, gathered: x.gathered, labelAt: pt(x.mid * 0.55, x.h * 0.5), grain: [pt(Math.min(60 * s, x.mid * 0.25), x.h * 0.25), pt(Math.min(60 * s, x.mid * 0.25), x.h * 0.7)], notches: [{ edge: 'side', at: Math.min(hy, L * 0.5), double: id === 'skirtBack' }] })
  }
  const frontName: [string, string] = ['Skirt front', 'Rock vorn'], backName: [string, string] = ['Skirt back', 'Rock hinten']
  const both = (make: (front: boolean) => Edge[]) => {
    for (const front of [true, false]) shell[front ? 'skirtFront' : 'skirtBack'] = unfold({ edges: make(front), fold: 'fold' } as Parameters<typeof unfold>[0])
    for (const k of ['R', 'L']) sew('skirtFront', 'side' + k, 'skirtBack', 'side' + k)
  }

  if (shape === 'circle' || shape === 'half') {
    const angle = shape === 'circle' ? Math.PI / 2 : Math.PI / 4
    const at = (a: number, d: number) => pt(Math.sin(a) * d, Math.cos(a) * d), N = 32
    const quarter = (front: boolean, sew_: number): Edge[] => {
      const r = (front ? tops.front : tops.back) / angle
      return [curve('waist', Array.from({ length: N + 1 }, (_, i) => at((angle * i) / N, r)), sew_), line('side', at(angle, r), at(angle, r + L), sew_), { ...curve('hem', Array.from({ length: N + 1 }, (_, i) => at(angle * (1 - i / N), r + L)), sew_ && Math.min(hemH, 15)), hem: !!sew_ }, line('fold', at(0, r + L), at(0, r), 0)]
    }
    both((f) => quarter(f, 0))
    for (const f of [true, false]) { const r = (f ? tops.front : tops.back) / angle; wrap[f ? 'skirtFront' : 'skirtBack'] = { kind: 'round', r, angle }; cutOf(f ? 'skirtFront' : 'skirtBack', f ? frontName : backName, quarter(f, sa), { split: f ? frontOpen : backOpen, mid: r + L * 0.4, h: 2 * r + L }); const p = b.pieces[b.pieces.length - 1]; p.labelAt = at(angle * 0.5, r + L * 0.55); p.grain = [at(0.12, r + L * 0.25), pt(at(0.12, r + L * 0.25).x, r + L * 0.75)]; p.notches = [{ edge: 'side', at: L * 0.3, double: !f }] }
    hemW = 2 * angle * ((tops.front + tops.back) / angle + 2 * L); hipShown = hemW * 0.4
    halfAt = (y, f) => (f ? tops.front : tops.back) + y * angle
  } else if (shape === 'tiers' || shape === 'gather' || shape === 'bubble') {
    const n = shape === 'tiers' ? Math.round(clamp(o.parts, 2, 6)) : 1
    let girth = Math.max(around * (shape === 'tiers' ? Math.min(full, 1.5) : full), hipW + 40 * s), y = 0
    const weights = Array.from({ length: n }, (_, i) => 1 + i * 0.15), all = weights.reduce((a, v) => a + v, 0), P = { front: [] as string[], back: [] as string[] }
    for (let i = 0; i < n; i++) {
      if (i) girth *= full
      const h = (L * weights[i]) / all, last = i === n - 1, end = shape === 'bubble' ? 'low' : last ? 'hem' : 'low', x = girth / 4
      const edges = (X: number, g: number): Edge[] => [line(i ? 'top' : 'waist', pt(0, 0), pt(X, 0), g), line('side', pt(X, 0), pt(X, h), g), { ...line(end, pt(X, h), pt(0, h), g && (end === 'hem' ? hemH : sa)), hem: !!g && end === 'hem' }, line('fold', pt(0, h), pt(0, 0), 0)]
      for (const f of ['skirtFront', 'skirtBack']) { shell[f + i] = unfold({ edges: edges(x, 0), fold: 'fold' } as Parameters<typeof unfold>[0]); wrap[f + i] = { kind: 'panel', from: y }; P[f === 'skirtFront' ? 'front' : 'back'].push(f + i) }
      for (const k of ['R', 'L']) { sew('skirtFront' + i, 'side' + k, 'skirtBack' + i, 'side' + k); if (i) for (const f of ['skirtFront', 'skirtBack']) sew(f + (i - 1), 'low' + k, f + i, 'top' + k, true) }
      // Cut: as many strips as the fabric width asks for.
      const strips = Math.max(1, Math.ceil((girth / 2 + 2 * sa) / (b.fabric - 20)))
      if (n === 1 && strips === 1) { cutOf('skirtFront', frontName, edges(x, sa), { split: frontOpen, mid: x, h, gathered: true }); cutOf('skirtBack', backName, edges(x, sa), { split: backOpen, mid: x, h, gathered: true }) }
      else b.piece('skirtTier' + (i + 1), edges(x / strips, sa), { name: n === 1 ? ['Skirt panel', 'Rockbahn'] : [`Tier ${i + 1}`, `Stufe ${i + 1}`], fold: 'fold', count: 2 * strips, gathered: true, labelAt: pt((x / strips) * 0.6, h * 0.5), grain: [pt((x / strips) * 0.25, h * 0.2), pt((x / strips) * 0.25, h * 0.8)] })
      y += h
    }
    panels = P; hemW = girth; hipShown = girth / Math.pow(full, n - 1)
    halfAt = () => hipShown / 4
    if (shape === 'bubble') {
      // The hem is gathered back onto a shorter lining.
      const tight = Math.max(w.hip * 1.06, girth * 0.52), h = 24 * s, g = tight / 4
      const e = (X: number): Edge[] => [line('top', pt(0, 0), pt(X, 0), 0), line('side', pt(X, 0), pt(X, h), 0), line('hem', pt(X, h), pt(0, h), 0), line('fold', pt(0, h), pt(0, 0), 0)]
      for (const f of ['skirtFront', 'skirtBack']) { shell[f + 'Low'] = unfold({ edges: e(g), fold: 'fold' } as Parameters<typeof unfold>[0]); wrap[f + 'Low'] = { kind: 'panel', from: L * 0.84 }; for (const k of ['R', 'L']) sew(f + '0', 'low' + k, f + 'Low', 'top' + k, true) }
      for (const k of ['R', 'L']) sew('skirtFrontLow', 'side' + k, 'skirtBackLow', 'side' + k)
      const LL = L * 0.82, le = (sew_: number): Edge[] => [line('waist', pt(0, 0), pt(around / 4 + 8, 0), sew_), curve('side', sideCurve([pt(around / 4 + 8, 0), pt(Math.max(hipW / 4, g), hy), pt(g, LL)]), sew_), line('hem', pt(g, LL), pt(0, LL), sew_), line('fold', pt(0, LL), pt(0, 0), 0)]
      b.piece('skirtLining', le(sa), { name: ['Skirt lining', 'Futterrock'], fold: 'fold', count: 2, cloth: 'inner', labelAt: pt(g * 0.5, LL * 0.5) })
      hemW = tight
      b.step(134, 'bubble', ['Form the bubble', 'Ballon formen'], [['Sew the side seams of skirt and lining.', 'Die Seitennähte von Rock und Futter nähen.'], ['Gather the lower edge of the skirt to the width of the lining. Sew both together right sides facing, with the skirt side seams turned 5 cm past those of the lining.', 'Die Unterkante des Rocks auf die Weite des Futters einkräuseln. Beide rechts auf rechts zusammennähen, die Seitennähte des Rocks um 5 cm gegen die des Futters verdreht.'], ['Slide the lining inside the skirt and baste both together at the waist. The shorter lining pulls the hem up into a bubble.', 'Das Futter in den Rock schieben und beide an der Taille zusammenheften. Das kürzere Futter zieht den Saum zum Ballon hoch.']], { pieces: ['skirtLining'] })
    }
  } else {
    // ---- Shaped panels
    const narrow = shape === 'mermaid', kneeY = Math.min(L - 120 * s, hy + (w.waistH - w.hipDepth - w.inseam * 0.52) + 10), flare = shape === 'straight' || shape === 'kilt' ? (shape === 'kilt' ? Math.max(40, o.skirtFlare) : o.skirtFlare) : shape === 'godets' ? 0 : o.skirtFlare
    const opens = flare > 0 && !narrow && shape !== 'straight'
    const make = (front: boolean) => {
      const t = front ? tops.front : tops.back, H0 = hipW / 4, H = opens ? Math.max(H0, t + ((H0 + flare / 4 - t) * hy) / L) : H0, D = Math.max(0, H - t), dart = !soft && !knit && shape !== 'pleats' && D > 22 * s ? Math.min(D - 14 * s, front ? 30 : 56) : 0
      const hem = Math.max(w.hip * 0.18, H0 + flare / 4)
      const knots = (d: number) => L <= hy + 25 * s ? [pt(t + d, 0), pt(t + d + (Math.max(H, hem) - t - d) * clamp(L / hy, 0, 1), L)] : narrow && kneeY > hy + 60 * s ? [pt(t + d, 0), pt(H, hy), pt(Math.max(H * 0.84, w.hip * 0.24), kneeY), pt(H + flare / 4, L)] : [pt(t + d, 0), pt(H, hy), pt(hem, L)]
      return { t, H, dart, side: level(knots(dart), L), shellSide: level(knots(0), L) }
    }
    const q = { front: make(true), back: make(false) }
    const edgesOf = (front: boolean, sew_: number): Edge[] => { const v = front ? q.front : q.back, side = sew_ ? v.side : v.shellSide; return [line('waist', pt(0, 0), side[0], sew_), curve('side', side, sew_), { ...curve('hem', hemLine(side, L), sew_ && hemH), hem: !!sew_ }, line('fold', pt(0, L), pt(0, 0), 0)] }
    both((f) => edgesOf(f, 0))
    for (const f of ['skirtFront', 'skirtBack']) wrap[f] = { kind: 'panel', from: 0 }
    halfAt = (y, f) => { const p = (f ? q.front : q.back).shellSide, at = p.findIndex((v) => v.y >= y), i = at < 0 ? p.length - 1 : Math.max(1, at); return lerp(p[i - 1], p[i], clamp((y - p[i - 1].y) / (p[i].y - p[i - 1].y || 1), 0, 1)).x }
    hemW = 2 * (length(hemLine(q.front.shellSide, L)) + length(hemLine(q.back.shellSide, L))); hipShown = 2 * (halfAt(hy, true) + halfAt(hy, false))
    const darts = (front: boolean): Mark[] => { const v = front ? q.front : q.back; if (!v.dart) return []; const m = (v.t + v.dart) * 0.52, tip = Math.min(hy - 25 * s, (front ? 95 : 135) * s); for (const k of [1, -1]) b.extra({ k: 'line', panel: front ? 'skirtFront' : 'skirtBack', pts: [pt((m - v.dart / 2) * k, 2), pt((m - v.dart / 4) * k, tip)], seam: true }); return [{ kind: 'dart', a: pt(m - v.dart / 2, 0), tip: pt(m, tip), b: pt(m + v.dart / 2, 0) }] }
    const lines = (front: boolean, n: number, start = 0) => { for (let i = start; i < n; i++) { const r = (i + 0.5) / n; for (const k of [1, -1]) b.extra({ k: 'line', panel: front ? 'skirtFront' : 'skirtBack', pts: Array.from({ length: 9 }, (_, j) => { const y = 1 + ((L - 4) * j) / 8; return pt(halfAt(y, front) * r * k, y) }), seam: true }) } }
    if (shape === 'pleats' || shape === 'kilt') {
      const n = Math.max(4, Math.round(o.parts)), part = shape === 'kilt' ? hipW / 2 + 40 * s : hipW, visible = part / n, deep = visible * 2, total = n * (visible + deep), widths = Math.max(1, Math.ceil((total + 2 * sa) / (b.fabric - 20))), one = total / widths
      const top = around / n, marks: Mark[] = []
      for (let i = 0; i <= Math.min(n / widths, 40); i++) { const x = i * (visible + deep); if (x < one - 1) marks.push({ kind: 'line', from: pt(x + visible, 0), to: pt(x + visible, L), label: 'foldLine' }); if (x + visible + deep < one - 1) marks.push({ kind: 'line', from: pt(x + visible + deep, 0), to: pt(x + visible + deep, Math.min(L, 80 * s)) }) }
      b.piece('pleated', [line('waist', pt(0, 0), pt(one, 0), sa), line('side', pt(one, 0), pt(one, L), sa), { ...line('hem', pt(one, L), pt(0, L), hemH), hem: true }, line('side2', pt(0, L), pt(0, 0), sa)], { name: ['Pleated panel', 'Faltenbahn'], count: widths, pair: false, marks, labelAt: pt(one * 0.5, L * 0.55), grain: [pt(visible * 0.5, L * 0.25), pt(visible * 0.5, L * 0.75)] })
      if (shape === 'kilt') {
        const a = tops.front * 2 * 0.9 + 60, h2 = a + 40 * s
        b.piece('apron', [line('waist', pt(0, 0), pt(a, 0), sa), curve('side', [pt(a, 0), pt(h2, Math.min(hy, L * 0.7)), pt(h2, L)], sa), { ...line('hem', pt(h2, L), pt(0, L), hemH), hem: true }, line('front', pt(0, L), pt(0, 0), 40)], { name: ['Front apron', 'Vordere Schürzenbahn'], count: 2, pair: true, labelAt: pt(a * 0.5, L * 0.5) })
        lines(false, Math.max(4, Math.round(n / 2)))
        b.extra({ k: 'line', panel: 'skirtFront', pts: [pt(-halfAt(5, true) * 0.72, 2), pt(-halfAt(L - 5, true) * 0.72, L - 3)], seam: true })
      } else { lines(true, Math.round(n / 4)); lines(false, Math.round(n / 4)) }
      b.step(114, 'pleats', ['Fold the pleats', 'Falten legen'], [
        ['Hem the lower edge first: it is much easier before the pleats are folded.', 'Zuerst den Saum nähen: Das geht viel leichter, bevor die Falten liegen.'],
        [`Fold ${n} pleats: bring each long line to the next short one. Every pleat shows ${mm(visible)} and hides ${mm(deep)}.`, `${n} Falten legen: jede lange Linie an die nächste kurze führen. Von jeder Falte sieht man ${mm(visible)}, darunter liegen ${mm(deep)}.`],
        [`At the waist overlap each pleat by another ${mm(Math.max(0, visible - top))}, tapering to nothing at the hips, so that the waist fits.`, `An der Taille jede Falte um weitere ${mm(Math.max(0, visible - top))} überlappen, zur Hüfte hin auslaufend, damit die Taille passt.`],
        ['Press with a damp cloth and baste the upper edge. Topstitch the pleats down to the hips if you like.', 'Mit einem feuchten Tuch bügeln und die Oberkante heften. Wenn du magst, die Falten bis zur Hüfte absteppen.'],
      ], { pieces: ['pleated'] })
    } else if (shape === 'gores') {
      const n = Math.max(4, Math.round(o.parts)), side = q.front.shellSide.map((p) => pt((p.x * 2) / (n / 2), p.y)).map((p) => pt(p.x / 2 * 1, p.y)), lv = level(side.filter((_, i) => i % 2 === 0 || i === side.length - 1), L)
      b.piece('gore', [line('waist', pt(0, 0), lv[0], sa), curve('side', lv, sa), { ...curve('hem', hemLine(lv, L), hemH), hem: true }, line('fold', pt(0, L), pt(0, 0), 0)], { name: ['Gore', 'Bahn'], fold: 'fold', count: n, labelAt: pt(Math.max(24, lv[lv.length - 1].x * 0.5), L * 0.7), grain: [pt(6, L * 0.3), pt(6, L * 0.6)], notches: [{ edge: 'side', at: hy }] })
      lines(true, n / 4); lines(false, n / 4)
      b.step(112, 'gores', ['Sew the panels together', 'Bahnen zusammennähen'], [[`Sew all ${n} panels together along their long edges, right sides facing. ${backOpen ? 'Leave one seam open at the top for the zip.' : ''}`, `Alle ${n} Bahnen an den langen Kanten rechts auf rechts zusammennähen. ${backOpen ? 'Eine Naht oben für den Reißverschluss offen lassen.' : ''}`], ['Press the seams open from hem to waist.', 'Die Nähte vom Saum zur Taille auseinanderbügeln.']], { pieces: ['gore'], edges: ['side'] })
    } else {
      const split = (f: boolean) => (f ? frontOpen || shape === 'wrap' : backOpen)
      const fe = edgesOf(true, sa)
      if (shape === 'wrap') {
        const ov = tops.front * 0.9
        fe[0] = line('waist', pt(-ov, 0), q.front.side[0], sa); fe[2] = { ...fe[2], pts: [...fe[2].pts, pt(-ov, L)] }; fe[3] = line('front', pt(-ov, L), pt(-ov, 0), 40)
        b.piece('skirtFront', fe, { name: frontName, count: 2, pair: true, marks: [...darts(true), { kind: 'line', from: pt(0, 4), to: pt(0, L - 4), label: 'centre' }], labelAt: pt(q.front.H * 0.5, L * 0.5), notches: [{ edge: 'side', at: hy }], grain: [pt(q.front.H * 0.25, L * 0.3), pt(q.front.H * 0.25, L * 0.7)] })
        b.extra({ k: 'line', panel: 'skirtFront', pts: [pt(-ov * 0.95, 2), pt(-Math.min(ov, halfAt(L, true) * 0.85), L - 3)], seam: true })
        b.step(113, 'wrapEdges', ['Hem the front edges', 'Vordere Kanten säumen'], [['Turn the free front edge of both fronts 4 cm to the inside, fold the raw edge under and sew.', 'Die freie vordere Kante beider Vorderteile 4 cm nach innen umschlagen, die Schnittkante einschlagen und nähen.']], { pieces: ['skirtFront'], edges: ['front'] })
      } else cutOf('skirtFront', frontName, fe, { split: split(true), marks: darts(true), mid: q.front.H, h: L })
      cutOf('skirtBack', backName, edgesOf(false, sa), { split: split(false), marks: darts(false), mid: q.back.H, h: L })
      if (q.front.dart || q.back.dart) b.step(112, 'skirtDarts', ['Sew the darts', 'Abnäher nähen'], [['Fold each dart right sides together, sew from the waist towards the tip and knot the threads.', 'Jeden Abnäher rechts auf rechts falten, von der Taille zur Spitze nähen und die Fäden verknoten.'], ['Press the darts towards the middle.', 'Die Abnäher zur Mitte bügeln.']], { pieces: ['skirtFront', 'skirtBack'] })
      if (shape === 'godets') {
        const n = Math.max(4, Math.round(o.parts)), h = Math.min(L * 0.45, 380 * s), r = h, half = Math.min(0.7, (o.skirtFlare / n) / h / 2), arc = Array.from({ length: 17 }, (_, i) => pt(Math.sin(half * (1 - i / 16)) * r, Math.cos(half * (1 - i / 16)) * r))
        b.piece('godet', [line('side', pt(0, 0), arc[0], sa), { ...curve('hem', arc, Math.min(hemH, 15)), hem: true }, line('fold', arc[16], pt(0, 0), 0)], { name: ['Godet', 'Godet'], fold: 'fold', count: n, labelAt: pt(Math.max(14, r * half * 0.4), r * 0.72), grain: [pt(5, r * 0.4), pt(5, r * 0.62)] })
        const spots = Array.from({ length: n }, (_, i) => i), perHalf = n / 4
        for (const f of [true, false]) { const p = b.pieces.find((v) => v.id === (f ? 'skirtFront' : 'skirtBack'))!; for (const i of spots.slice(0, Math.ceil(perHalf))) { const x = halfAt(L, f) * ((i + 0.5) / perHalf); if (x < halfAt(L, f) - 10) p.marks.push({ kind: 'line', from: pt(x, L - h), to: pt(x, L - 3) }) } }
        // In 3D the lower part simply opens by the added width.
        const sh = (f: boolean) => { const v = f ? q.front : q.back, side = level([...v.shellSide.filter((p) => p.y < L - h - 10).filter((_, i, a) => i % 4 === 0 || i === a.length - 1), pt(v.H, L - h), pt(v.H + o.skirtFlare / 4, L)], L); return [line('waist', pt(0, 0), side[0], 0), curve('side', side, 0), curve('hem', hemLine(side, L), 0), line('fold', pt(0, L), pt(0, 0), 0)] as Edge[] }
        for (const f of [true, false]) { shell[f ? 'skirtFront' : 'skirtBack'] = unfold({ edges: sh(f), fold: 'fold' } as Parameters<typeof unfold>[0]); for (const i of spots.slice(0, Math.ceil(perHalf))) for (const k of [1, -1]) { const r1 = (i + 0.5) / perHalf; if (r1 < 1) for (const d of [-0.16, 0.16]) b.extra({ k: 'line', panel: f ? 'skirtFront' : 'skirtBack', pts: [pt(halfAt(L - h, f) * r1 * k, L - h), pt((halfAt(L, f) + o.skirtFlare / 4) * (r1 + d) * k, L - 12)], seam: true }) } }
        hemW += o.skirtFlare
        b.step(116, 'godets', ['Insert the godets', 'Godets einsetzen'], [[`Cut the skirt open along the marked lines, ${mm(h)} up from the hem. Use open side seams for the remaining godets.`, `Den Rock an den markierten Linien vom Saum ${mm(h)} hoch einschneiden. Für die übrigen Godets die offenen Seitennähte nutzen.`], ['Pin the point of a godet to the end of the cut, right sides together, and sew from the point to the hem on one side, then on the other.', 'Die Spitze eines Godets rechts auf rechts an das Ende des Einschnitts stecken und von der Spitze zum Saum nähen, erst die eine, dann die andere Seite.'], ['Press the seams away from the godet.', 'Die Nähte vom Godet weg bügeln.']], { pieces: ['skirtFront', 'godet'], edges: ['side'] })
      }
    }
  }
  void steps
  const slit = o.slit > 0 && shape !== 'wrap'
  if (!['gores', 'pleats'].includes(shape)) b.step(122, 'skirtSides', shape === 'tiers' ? ['Sew the tiers', 'Stufen nähen'] : ['Close the side seams', 'Seitennähte schließen'], [
    shape === 'tiers' ? ['Sew the strips of each tier into a ring.', 'Die Streifen jeder Stufe zum Ring nähen.'] : [`Lay front and back right sides together and sew the side seams with ${mm(sa)} allowance.${slit ? ` Leave the lowest ${mm(o.slit)} open for the slit and turn its edges in.` : ''}`, `Vorder- und Rückenteil rechts auf rechts legen und die Seitennähte mit ${mm(sa)} Zugabe nähen.${slit ? ` Die untersten ${mm(o.slit)} für den Schlitz offen lassen und die Kanten nach innen nähen.` : ''}`],
    shape === 'tiers' && ['Gather the upper edge of each tier to the length of the one above: two rows of the longest stitch, then pull the lower threads. Sew the tiers together from the top down.', 'Die Oberkante jeder Stufe auf die Länge der Stufe darüber einkräuseln: zwei Reihen mit dem längsten Stich, dann an den Unterfäden ziehen. Die Stufen von oben nach unten zusammennähen.'],
    ['Press the seams.', 'Die Nähte bügeln.'],
  ], { pieces: shape === 'tiers' ? ['skirtTier1', 'skirtTier2'] : ['skirtFront', 'skirtBack', 'skirtTier1'], edges: ['side', 'top'] })
  if (shape !== 'bubble' && shape !== 'pleats' && shape !== 'kilt') b.step(160, 'skirtHem', ['Sew the skirt hem', 'Rocksaum nähen'], [
    shape === 'circle' || shape === 'half' ? ['Let the skirt hang for a day: the bias parts stretch. Then even out the hem.', 'Den Rock einen Tag hängen lassen: Die schrägen Stellen dehnen sich. Dann den Saum begradigen.'] : null,
    [`Turn up ${mm(shape === 'circle' || shape === 'half' ? Math.min(hemH, 15) : hemH)}${knit ? '' : ', fold the raw edge under'}, press and sew.`, `${mm(shape === 'circle' || shape === 'half' ? Math.min(hemH, 15) : hemH)} umschlagen${knit ? '' : ', die Schnittkante einschlagen'}, bügeln und nähen.`],
  ], { pieces: ['skirtFront', 'skirtBack', 'gore', 'skirtTier' + Math.round(o.parts), 'skirtTier1'], edges: ['hem'] })
  if (slit) b.extra({ k: 'line', panel: panels.front[panels.front.length - 1], pts: [pt(halfAt(L - o.slit, true) * 0.985, L - o.slit), pt(halfAt(L - 4, true) * 0.97, L - 6)], seam: true })

  const low: Lower = { shell, seams, top: tops, from, lowered: from, hipY: hy, endY: L, panels, halfAt, centreAt: () => 0, legs: false, waist: around, hip: hipShown, crotch: hy, wrap }
  // ---- Flat drawing
  const Y = joined ? up!.waistY - o.seamUp : 0, W0 = tops.front, wh = Math.min(shape === 'circle' ? W0 + L * 0.95 : shape === 'half' ? W0 + L * 0.62 : Math.max(...[0.25, 0.5, 0.75, 1].map((t) => halfAt(L * t, true))) + (shape === 'godets' ? o.skirtFlare / 4 : 0), W0 + L * 0.95), shaped = !['circle', 'half', 'tiers', 'gather', 'bubble', 'godets'].includes(shape)
  const side = shaped ? Array.from({ length: 21 }, (_, i) => pt(halfAt((L * i) / 20, true), (L * i) / 20)) : shape === 'bubble' ? bezier(pt(W0, 0), pt(W0 + L * 0.5, L * 0.1), pt(W0 + L * 0.5, L * 0.95), pt(W0 + 20, L * 0.86), 20) : [pt(W0, 0), pt(Math.min(wh, shape === 'tiers' ? W0 + L * 0.5 : shape === 'gather' ? W0 + L * 0.42 : wh), L * 0.985)]
  const end = side[side.length - 1], half = [pt(0, 0), ...side, ...bezier(end, pt(end.x * 0.6, L * 1.01), pt(end.x * 0.3, L * 1.01), pt(0, L), 10).slice(1)].map((p) => pt(p.x, p.y + Y))
  const fl: Pt[][] = []
  if (shape === 'tiers') { const n = Math.round(o.parts); for (let i = 1; i < n; i++) { const t = i / n; fl.push([pt(-(W0 + (end.x - W0) * t), L * t + Y), pt(W0 + (end.x - W0) * t, L * t + Y)]) } }
  if (['pleats', 'gores', 'kilt', 'gather'].includes(shape)) { const n = shape === 'gather' ? 6 : Math.min(7, Math.round(o.parts / 2)); for (let i = 1; i < n; i++) { const r = (2 * i) / n - 1; fl.push([pt(W0 * r, Y + 2), pt(end.x * r, L * (shape === 'gather' ? 0.45 : 0.985) + Y)]) } }
  if (shape === 'wrap') fl.push([pt(-W0 * 0.85, Y), pt(-end.x * 0.8, L + Y)])
  b.flat.push({ poly: whole(half), fill: 'right', lines: fl })

  // ---- Checks
  const scale = w.child ? s : 1
  if (soft && !joined && around * (1 + give) < w.hip + 5) b.check('error', 'hipTight', [`The upper edge opens to ${mm(around * (1 + give))}, but the hips need ${mm(w.hip)}. Choose more width or a zip.`, `Die Oberkante öffnet sich auf ${mm(around * (1 + give))}, die Hüfte braucht ${mm(w.hip)}. Wähle mehr Weite oder einen Reißverschluss.`])
  if (L > hy && hipShown < w.hip + (knit ? -w.hip * give * 0.45 : 8 * scale)) b.check('error', 'hipNarrow', [`Too tight at the hips for this fabric. Add about ${mm(w.hip + 20 - hipShown)}.`, `An der Hüfte zu eng für diesen Stoff. Gib etwa ${mm(w.hip + 20 - hipShown)} dazu.`])
  const reach = (L + from) / w.waistH, stride = (620 + Math.max(0, reach - 0.35) * 1100) * scale
  if (reach > 0.5 && !o.slit && !wrapped && hemW * (1 + give * 0.5) < stride) b.check('warn', 'hemNarrow', [`The hem is narrow for walking at this length. Add about ${mm(stride - hemW)} of hem width, or a slit.`, `Der Saum ist bei dieser Länge eng zum Gehen. Gib etwa ${mm(stride - hemW)} Saumweite dazu oder einen Schlitz.`])
  Object.assign(b.finished, { hip: Math.max(b.finished.hip ?? 0, hipShown), skirtLength: L + from, hemWidth: hemW, ...(joined ? {} : { waist: soft ? w.waist : around }) })
  waistEnd(b, low, up)
  void bisect
  return low
}
