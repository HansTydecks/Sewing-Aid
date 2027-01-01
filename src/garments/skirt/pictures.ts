import type { Picture, Prim, Tone } from '../../draw/prims'
import { along, bezier, bounds, clamp, length, lerp, pt, type Box, type Pt } from '../../pattern/geom'
import type { Edge } from '../../pattern/piece'
import { arrow, frame, grow, line, mirror, pin, poly, sew, shape, shift, text } from '../drawing'
import type { SkirtDraft } from './draft'
import { isPanel } from './options'

/** The sewn skirt laid flat, front up: waist at y = 0, waistband above it. */
function flat(d: SkirtDraft) {
  const o = d.options, f = d.finished, bh = o.bandHeight, wide = (o.closing === 'elastic' ? f.waist * 0.99 : f.top) / 4, L = f.length
  const E = (p: string, n: string) => d.shell[p]?.find((e) => e.name === n)?.pts ?? []
  const extra: Prim[] = [], low: Pt[] = [], lowBack: Pt[] = []
  let side: Pt[] = [], from = 0
  if (o.shape === 'tiers') {
    const n = Object.keys(d.shell).filter((k) => k.startsWith('front')).length
    let y = 0, x = Math.max(wide, f.hip / 4)
    side.push(pt(wide, 0))
    for (let i = 0; i < n; i++) {
      const h = bounds(poly(d.shell['front' + i])).y1, top = x
      // Worn, a gathered tier stands out only a little.
      x = top * 1.1
      side.push(pt(top, y + (i ? 2 : h * 0.3)), pt(x, y + h))
      if (i) extra.push(line([pt(-top, y), pt(top, y)], 'ink', 0.5), ...ticks(-top, top, y, h * 0.35))
      y += h
      if (i < n - 1) x = x * 1.02
    }
    from = y
    low.push(pt(x, y), pt(0, y))
    lowBack.push(...low)
  } else if (isPanel(o.shape)) {
    const s = E('front', 'sideR'), all = [...s, ...E('front', 'slitR').slice(1)], take = s[0].x - wide
    side = all.map((p) => pt(p.x - take * clamp(1 - p.y / f.hipY, 0, 1), p.y))
    const n = o.ruffle ? 'low' : 'hem'
    low.push(...E('front', n + 'R')); lowBack.push(...(E('back', n + 'R').length ? E('back', n + 'R') : E('backR', n + 'R')))
    from = low[0].y
  } else {
    const out = Math.min(f.hemWidth / 4, wide + L * (o.shape === 'half' ? 0.42 : 0.55)), front = L - o.shorter, mid = L - o.shorter / 2
    side = bezier(pt(wide, 0), pt(wide + (out - wide) * 0.2, L * 0.12), pt(wide + (out - wide) * 0.62, L * 0.55), pt(out, mid), 20)
    const n = o.shape === 'half' ? 3 : 5
    if (o.shape === 'square') {
      const p = [pt(out, L * 1.0), pt(out * 0.72, L * 1.38), pt(out * 0.45, L * 1.05), pt(0, L)]
      side[side.length - 1] = p[0]
      low.push(...p); lowBack.push(pt(out, L), pt(out * 0.9, L * 1.3), pt(out * 0.5, L), pt(0, L))
    } else for (const [list, end] of [[low, front], [lowBack, L]] as const) for (let i = 0; i <= 40; i++) { const t = i / 40; list.push(pt(out * (1 - t), mid + (end - mid) * Math.sin((t * Math.PI) / 2) + Math.sin(t * n * Math.PI) ** 2 * L * 0.022)) }
    for (let i = 1; i < n; i++) { const x = (i - 0.5) / n; for (const s of [-1, 1]) extra.push(line([pt(s * wide * x * 1.05, L * 0.2), pt(s * out * x, lerp(pt(0, mid), pt(0, front), 1 - x).y * 0.97)], 'soft', 0.35)) }
    from = Math.max(...low.map((p) => p.y))
  }
  let hem = low, hemBack = lowBack
  if (o.ruffle) {
    const k = 1.12, fall = (p: Pt) => pt(p.x * k, p.y + o.ruffle)
    hem = low.map(fall); hemBack = lowBack.map(fall)
    extra.push(line([...low, ...mirror(low).slice(1)], 'ink', 0.5), ...low.filter((_, i) => i % Math.max(1, Math.round(low.length / 7)) === 0 && i).flatMap((p) => [p, pt(-p.x, p.y)]).map((p) => line([p, pt(p.x * 1.03, p.y + o.ruffle * 0.45)], 'soft', 0.4)))
    side = [...side, hem[0]]
  }
  const body = (h: Pt[]) => [...side, ...h.slice(1), ...mirror(h).slice(1, -1), ...mirror(side)]
  const band = [pt(-wide, -bh), pt(wide, -bh), pt(wide, 0), pt(-wide, 0)]
  const gathers = o.closing === 'elastic' ? ticks(-wide, wide, -bh, bh * 0.9, 9) : []
  const box = bounds([...body(hem), ...body(hemBack), ...band])
  return { front: body(hem), back: body(hemBack), band, side, hem: [...hem, ...mirror(hem).slice(1)], low, wide, bh, box, extra, gathers, from, L }
}

/** Short lines that stand for gathers along an edge. */
const ticks = (x0: number, x1: number, y: number, h: number, n = 13): Prim[] => Array.from({ length: n - 1 }, (_, i) => { const x = x0 + ((x1 - x0) * (i + 1)) / n; return line([pt(x, y), pt(x, y + h * (i % 2 ? 1 : 0.65))], 'soft', 0.35) })

function frontButtons(d: SkirtDraft, f: ReturnType<typeof flat>): Prim[] {
  if (d.options.closing !== 'buttons') return []
  const side = d.options.overlap === 'left' ? -1 : 1, x = side * d.overlap
  return [line([pt(x, -f.bh), pt(x, d.finished.length)], 'ink', 0.5), ...[-f.bh / 2, ...d.buttons].map((y): Prim => ({ k: 'dot', at: pt(0, y), r: 1.5, fill: 'paper', stroke: 'ink', w: 0.4 }))]
}
function worn(d: SkirtDraft, extra: (f: ReturnType<typeof flat>) => Prim[] = () => []): Picture {
  const f = flat(d), darts = isPanel(d.options.shape) ? dartLines(d) : []
  return frame([shape(f.back, 'wrong'), shape(f.front, 'right'), ...f.extra, ...darts, shape(f.band, 'rib'), ...f.gathers, ...frontButtons(d, f), ...extra(f)], grow(f.box, pad(f), 0, pad(f), 0), 6)
}
/** Narrow skirts would otherwise fill the picture from edge to edge and become very tall. */
const pad = (f: ReturnType<typeof flat>) => Math.max(0, (f.L * 0.85 - (f.box.x1 - f.box.x0)) / 2)

function dartLines(d: SkirtDraft): Prim[] {
  const front = d.pieces.find((p) => p.id === 'front')!, out: Prim[] = []
  let gone = 0
  for (const m of front.marks) if (m.kind === 'dart') { const x = m.a.x - gone; gone += m.b.x - m.a.x; for (const s of [-1, 1]) out.push(line([pt(s * x, 0), pt(s * (x + (m.b.x - m.a.x) / 2), m.tip.y)], 'ink', 0.45)) }
  return out
}
const strip = (x0: number, y0: number, x1: number, y1: number, fill: Tone) => shape([pt(x0, y0), pt(x1, y0), pt(x1, y1), pt(x0, y1)], fill)
const edgeOf = (e: Edge[], n: string) => e.find((x) => x.name === n)!.pts

/** One picture per sewing step, drawn from this very pattern. */
export const skirtPictures = {
  done: (d: SkirtDraft) => worn(d),

  interface: (d: SkirtDraft): Picture => {
    const L = d.finished.top / 2, h = d.options.bandHeight, H = h * 2
    return frame([strip(0, 0, L, H, 'wrong'), { k: 'line', pts: [pt(4, 4), pt(L - 4, 4), pt(L - 4, H - 4), pt(4, H - 4)], close: true, fill: 'iron' }, line([pt(0, h), pt(L, h)], 'ink', 0.5, [3, 1.5]), ...arrow(pt(L / 2, H + 12), pt(L / 2, H + 60), 18), strip(0, H + 75, L, H + 75 + h, 'right'), line([pt(0, H + 75), pt(L, H + 75)], 'ink', 1.1)], { x0: 0, y0: 0, x1: L, y1: H + 75 + h })
  },

  /** Top of one half of the back, or of the front when only that has darts: the first dart folded and sewn. */
  darts: (d: SkirtDraft): Picture => {
    const p = [...d.pieces].reverse().find((x) => x.marks.some((m) => m.kind === 'dart'))!, darts = p.marks.flatMap((m) => (m.kind === 'dart' ? [m] : []))
    const out = p.edges.flatMap((e) => (e.name === 'centre' || e.name === 'fold' ? e.pts : e.pts.slice(0, -1))), deep = Math.max(...darts.map((m) => m.tip.y)) + 50, right = Math.max(...out.map((q) => q.x))
    return frame([shape(out, 'wrong'), ...darts.flatMap((m) => [sew([m.a, m.tip]), sew([m.b, m.tip]), line([lerp(m.a, m.b, 0.5), m.tip], 'ink', 0.4, [3, 1.5]), ...arrow(pt(m.b.x + 22, m.b.y + 34), pt(m.a.x + (m.b.x - m.a.x) * 0.8, m.b.y + 34), 9), ...pin(m.tip)])], { x0: -12, y0: Math.min(...out.map((q) => q.y)) - 12, x1: right * 1.02, y1: deep }, 0)
  },

  /** The two halves laid on each other, sewn down the middle. */
  centre: (d: SkirtDraft, zip: boolean): Picture => {
    const p = d.pieces.find((x) => x.id === 'back')!, half = poly(p.edges.filter((e) => e.sa >= 0)), c = [...edgeOf(p.edges, 'centre')].reverse(), b = bounds(half)
    const top = zip ? d.zip - d.options.bandHeight : 0, L = length(c)
    return frame([shape(shift(half, 9, -9), 'right'), shape(half, 'wrong'), sew([along(c, top).p, along(c, L).p]), ...(zip ? [line([pt(-14, along(c, top).p.y), pt(14, along(c, top).p.y)], 'pin', 1.1), ...pin(along(c, top).p)] : [])], grow(b, 20, 12, 12, 0), 5)
  },

  sides: (d: SkirtDraft): Picture => {
    const f = flat(d), cut = d.options.slit && d.options.closing !== 'zip' ? f.side.filter((p) => p.y <= f.from - d.options.slit) : f.side.filter((p) => p.y <= f.from + 1)
    return frame([shape(shift(f.back, 0, -6), 'right'), shape(f.front, 'wrong'), sew(cut), sew(mirror(cut))], grow(f.box, pad(f), 0, pad(f), 0), 6)
  },

  frontEdge: (d: SkirtDraft): Picture => {
    const H = 320, w = d.overlap, W = 210
    return frame([strip(-w, 0, W, H, 'wrong'), strip(-w, 0, w, H, 'right'), line([pt(-w, 0), pt(-w, H)], 'ink', 1.2), sew([pt(w - 4, 0), pt(w - 4, H)]), line([pt(0, 0), pt(0, H)], 'soft', 0.5, [6, 1.5, 1.5, 1.5]), ...arrow(pt(-w - 40, H * 0.5), pt(w * 0.6, H * 0.5), 14)], { x0: -70, y0: 0, x1: W, y1: H }, 5)
  },

  band: (d: SkirtDraft): Picture => {
    const f = flat(d), w = f.wide, h = d.options.bandHeight * (d.options.closing === 'elastic' ? 1 : 2), low = Math.max(150, w * 0.75)
    const skirt = [pt(-w, 0), pt(w, 0), ...f.side.filter((p) => p.y > 0 && p.y < low + 60), pt(f.side[f.side.length - 1].x, low + 60), ...mirror([...f.side.filter((p) => p.y > 0 && p.y < low + 60), pt(f.side[f.side.length - 1].x, low + 60)])]
    // The band lies on the right side of the skirt, raw edges together.
    return frame([shape(skirt, 'right'), strip(-w, 0, w, h, d.options.closing === 'elastic' ? 'rib' : 'wrong'), sew([pt(-w, d.options.sa), pt(w, d.options.sa)]), ...[-w, 0, w].flatMap((x) => pin(pt(x, d.options.sa))), ...arrow(pt(w * 0.5, h + 14), pt(w * 0.5, -34), 16)], { x0: -w * 1.25, y0: -40, x1: w * 1.25, y1: low }, 0)
  },

  elastic: (d: SkirtDraft): Picture => {
    const w = d.finished.waist / 4, h = d.options.bandHeight, e = h * 0.68, y = (h - e) / 2
    return frame([strip(-w, 0, w, h, 'rib'), ...ticks(-w, w * 0.2, 0, h * 0.9, 8), shape([pt(w * 0.25, y), pt(w * 1.35, y), pt(w * 1.35, y + e), pt(w * 0.25, y + e)], 'paper'), strip(-w, 0, w * 0.45, h, 'rib'), ...ticks(-w, w * 0.45, 0, h * 0.9, 9), ...arrow(pt(w * 1.35, h + 16), pt(w * 0.55, h + 16), 14), shape([pt(-w, h), pt(w, h), pt(w * 1.12, h + 95), pt(-w * 1.12, h + 95)], 'right'), ...arrow(pt(w * 1.38, y + e / 2), pt(w * 0.7, y + e / 2), 14)], { x0: -w * 1.15, y0: -14, x1: w * 1.45, y1: h + 90 }, 4)
  },

  zip: (d: SkirtDraft): Picture => {
    const h = d.options.bandHeight, z = d.zip - h, R = Math.max(85, z * 0.62), teeth = Array.from({ length: Math.floor((z + h) / 9) }, (_, i) => -h + 6 + i * 9)
    return frame([strip(-R, 0, R, z + 70, 'right'), strip(-R, -h, R, 0, 'rib'), strip(-5, -h, 5, z, 'paper'), ...teeth.map((y) => line([pt(-3, y), pt(3, y)], 'ink', 0.5)), line([pt(0, z), pt(0, z + 70)], 'ink', 0.6), shape([pt(-4, -h + 3), pt(4, -h + 3), pt(3, -h + 22), pt(-3, -h + 22)], 'soft'), sew([pt(-12, -h), pt(-12, z + 6), pt(12, z + 6), pt(12, -h)])], { x0: -R, y0: -h - 8, x1: R, y1: z + 60 }, 0)
  },

  /** A strip with gathering threads, pulled to half its length. */
  gather: (d: SkirtDraft): Picture => {
    const L = 400, h = 92, y = h + 46, l = L / (1 + d.options.fullness / 100), x0 = (L - l) / 2
    const wave = Array.from({ length: 49 }, (_, i) => pt(x0 - 14 + ((l + 28) * i) / 48, y + h + Math.sin(i * 1.1) * 5))
    return frame([strip(0, 0, L, h, 'right'), sew([pt(-18, 10), pt(L + 18, 10)]), sew([pt(-18, 20), pt(L + 18, 20)]), shape([pt(x0, y), pt(x0 + l, y), ...[...wave].reverse()], 'right'), ...ticks(x0, x0 + l, y, h * 0.75, 22), sew([pt(x0 - 40, y + 10), pt(x0 + l + 40, y + 10)]), ...arrow(pt(x0 - 8, y + 24), pt(x0 - 48, y + 24), 12), ...arrow(pt(x0 + l + 8, y + 24), pt(x0 + l + 48, y + 24), 12)], { x0: -24, y0: 0, x1: L + 24, y1: y + h + 6 })
  },
  joined: (d: SkirtDraft): Picture => {
    const L = 400, h = 92
    return frame([strip(20, -70, L - 20, 0, 'right'), shape([pt(20, 0), pt(L - 20, 0), pt(L - 4, h), pt(4, h)], 'wrong'), ...ticks(20, L - 20, 4, h * 0.7, 24), sew([pt(20, d.options.sa), pt(L - 20, d.options.sa)]), ...[20, L / 2, L - 20].flatMap((x) => pin(pt(x, d.options.sa)))], { x0: 0, y0: -70, x1: L, y1: h })
  },

  slit: (d: SkirtDraft): Picture => {
    const s = d.options.slit, W = Math.max(70, s * 0.55), g = Math.max(4, s * 0.05), top = -s * 0.45
    return frame([strip(-W, top, W, s, 'right'), shape([pt(0, 0), pt(g, s), pt(-g, s)], 'paper'), line([pt(0, top), pt(0, 0)], 'ink', 0.6), sew([pt(-g - 10, s), pt(-10, -6), pt(10, -6), pt(g + 10, s)]), ...pin(pt(0, 0))], { x0: -W, y0: top, x1: W, y1: s + 4 } satisfies Box, 0)
  },

  hem: (d: SkirtDraft) => worn(d, (f) => [sew(f.hem.map((p) => pt(p.x * 0.985, p.y - Math.max(8, d.options.hemDepth - 3))))]),

  buttons: (d: SkirtDraft, label: (mm: number) => string): Picture => {
    const L = d.finished.length, h = d.options.bandHeight, ov = d.overlap, R = Math.max(120, L * 0.42), at = [0, ...d.buttons], x = ov + 22, hole = Math.min(d.buttonhole, 2 * ov - 8)
    const cross = (a: Pt, b: Pt, up: boolean): Prim[] => [line([a, b], 'sew', 1.1), ...[a, b].map((q) => line(up ? [pt(q.x - 4, q.y), pt(q.x + 4, q.y)] : [pt(q.x, q.y - 4), pt(q.x, q.y + 4)], 'sew', 1.1))]
    const side = d.options.overlap === 'left' ? -1 : 1
    return frame([
      strip(-R, 0, R, L, 'right'), strip(-R, -h, R, 0, 'rib'), line([pt(side * ov, -h), pt(side * ov, L)], 'ink', 0.7),
      ...cross(pt(-hole / 2, -h / 2), pt(hole / 2, -h / 2), false), ...d.buttons.flatMap((y) => cross(pt(0, y - d.buttonhole / 2), pt(0, y + d.buttonhole / 2), true)),
      ...at.slice(1).flatMap((y, i): Prim[] => [line([pt(x - 7, at[i]), pt(x + 7, at[i])], 'ink', 0.4), line([pt(x - 7, y), pt(x + 7, y)], 'ink', 0.4), line([pt(x, at[i]), pt(x, y)], 'ink', 0.4), ...((y - at[i]) / R > 0.13 ? [text(pt(x + 12, (y + at[i]) / 2 + 8), label(y - at[i]), 4, 'start')] : [])]),
    ], { x0: -R, y0: -h - 8, x1: R, y1: L }, 0)
  },
}
