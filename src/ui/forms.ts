import type { Flat } from '../garments/kit/build'
import type { Wearer } from '../garments/kit/body'
import { bounds, inside, pt, type Pt } from '../pattern/geom'
import type { BodyShape, V3 } from './bodyShape'
import type { Sheets } from './sheets'

const TAU = 2 * Math.PI, mix = (a: number, b: number, t: number) => a + (b - a) * t, clamp01 = (t: number) => Math.min(1, Math.max(0, t)), ease = (t: number) => { const c = clamp01(t); return c * c * (3 - 2 * c) }
/** Angle of a share of the way round: 0 and 1 at the back, 0.5 in front. */
const round = (u: number) => (u - 0.5) * TAU
/** 1 in front, 0 behind. */
const front = (th: number) => (1 + Math.cos(th)) / 2

interface Cap { front: number; back: number; high: number; gap?: number; /** Extra width by share of the way up. */ puff?: (t: number, th: number) => number; lean?: number; seams?: number; hem?: boolean; tint?: 'main' | 'trim' | 'lining' }

/** Shapes of accessories that are not draped: hats, scarves, ties, mittens. Lengths in mm. */
export function buildForm(S: Sheets, b: BodyShape, w: Wearer, name: string, v: number[], flat: Flat[], neckline?: (th: number) => V3) {
  const k = b.k, rimF = b.brow + 12 * k, rimB = b.nose - 4 * k
  const rim = (th: number, f = rimF, r = rimB) => mix(r, f, front(th))
  /** A cap from its rim to a top point, never inside the head. */
  const cap = (c: Cap) => {
    const gap = c.gap ?? 4, yc = b.top - 52 * k
    S.sheet(72, 26, (u, t) => {
      const th = round(u), y0 = rim(th, c.front, c.back), q = Math.sin(t * Math.PI / 2), y = mix(y0, c.high, q), yh = mix(y0, b.top, q)
      // The crown closes in a smooth dome.
      const r = yh < yc ? b.radius(yh, th) : b.radius(yc, th) * Math.max(0, 1 - ((yh - yc) / (b.top - yc)) ** 2.2) ** (1 / 2.2), close = Math.sqrt(Math.max(0, 1 - t ** 3))
      const p = b.at(y, th, t > 0.999 ? 0 : r + gap * close + (c.puff?.(t, th) ?? 0) * close)
      p[2] += (c.lean ?? 0) * ease(t)
      return p
    }, { ring: true, tint: c.tint, hems: c.hem === false ? [] : [0], seams: c.seams ? Array.from({ length: c.seams }, (_, i) => i / c.seams!) : undefined })
  }
  /** A ring between two heights, each given by angle. */
  const belt = (lo: (th: number) => number, hi: (th: number) => number, gap: number | ((th: number, t: number) => number), o: Parameters<Sheets['sheet']>[3] = {}, from = 0, to = 1, mode: 'body' | 'all' = 'body') =>
    S.sheet(Math.round(72 * (to - from)) + 2, 8, (u, t) => { const th = round(mix(from, to, u)), y = mix(hi(th), lo(th), t); return b.at(y, th, b.radius(Math.min(y, Math.max(lo(th) + 20 * k, b.top - 70 * k)), th, mode) + (typeof gap === 'number' ? gap : gap(th, t))) }, { ring: to - from > 0.999, ...o })
  const visor = (L: number, drop: number, tint: 'main' | 'trim' = 'main') => {
    for (const z of [0, 3]) S.sheet(28, 8, (u, t) => { const th = (u - 0.5) * 2.0, side = Math.cos((u - 0.5) * Math.PI) ** 0.6, p = b.on(rim(th) + 2 - z, th, 5); return [p[0] + Math.sin(th) * L * 0.12 * t * side, p[1] - (drop * t * t + Math.abs(u - 0.5) * 14 * t) * k, p[2] + L * k * t * side] }, { tint, hems: z ? [] : [1] })
  }
  /** Cloth over the head that leaves the face free and goes on over the shoulders. len below the chin; 0 stops at the neck. */
  const hood = (o: { len: number; open: number; gap: number; folds?: number; low?: number; roomy?: number; point?: number; flare?: number; tint?: 'main' | 'trim'; backLen?: number }) => {
    const top = b.top + o.gap * 1.4, chin = o.low ?? b.chin - 4 * k, neckY = b.nape + 34 * k, lowest = neckY - o.len
    // Width of the opening for the face by height; it closes above the brow.
    const half = (y: number) => { const t = (y - chin) / (b.brow + 34 * k - chin); return t <= 0 || t >= 1 ? 0 : o.open * 1.02 * Math.sin(Math.PI * Math.min(1, t * 1.02)) ** 0.55 }
    const r = (y: number, th: number) => {
      const yh = Math.min(y, b.top - 3), skull = y > b.nape + 50 * k ? b.radius(yh, th) : 0, full = Math.max(skull, b.hang(Math.min(b.top - 60 * k, Math.max(y, b.nose)), Math.min(y, b.top - 3), th, y < neckY - 20 * k ? 'all' : 'body') * (y > neckY ? mix(1, 0.86, ease((b.chin - y) / (b.chin - neckY + 1))) : 1))
      return full + o.gap * (1 + (o.roomy ?? 0) * (1 - front(th)))
    }
    S.sheet(88, 46, (u, t) => {
      const th0 = round(u), y = t < 0.34 ? top - (top - b.brow) * (1 - Math.cos((t / 0.34) * Math.PI / 2)) * 1 : mix(b.brow, lowest - (o.backLen ?? 0) * (1 - front(th0)), (t - 0.34) / 0.66), h = half(y)
      // Points in front of the opening are gathered at its edge.
      const th = Math.sign(th0 || 1) * Math.max(0, Math.PI - (Math.PI - Math.abs(th0)) * ((Math.PI - h) / Math.PI)), fall = clamp01((neckY - y) / 260)
      let R = y >= top - 0.5 ? 0 : y > b.top - 4 ? b.radius(b.top - 4, th) * Math.sqrt(clamp01((top - y) / (top - b.top + 4))) * 1.02 + o.gap * clamp01((top - y) / 12) : r(y, th)
      if (o.folds) R += fall * 16 * (1 + o.len / 500) * Math.sin(th * (o.folds * 2 + 1)) + 4 * clamp01((b.chin - y) / 60) * Math.sin((y / 15) + th * 2)
      R += fall * (o.flare ?? 20)
      const p = b.at(y, th, R)
      // A sewn-on hood ends in the neckline of the garment.
      if (neckline) { const e = ease((t - 0.62) / 0.38), q = neckline(th); for (let c = 0; c < 3; c++) p[c] = mix(p[c], q[c] - (c === 1 ? 5 : 0), e) }
      if (o.point) { const q = Math.exp(-(((y - b.brow) / (55 * k)) ** 2)) * (1 - front(th)) ** 4; p[2] -= o.point * k * q; p[1] -= o.point * 0.35 * q }
      return p
    }, { tint: o.tint, hems: [0, 1].slice(1) as [1] })
  }
  const neckBand = (y: number, h: number, gap: number, tint: 'main' | 'trim' = 'main') => belt(() => y - h / 2, () => y + h / 2, gap, { tint })
  const neckY = b.nape + 32 * k, tip = (p: V3, d: V3): V3 => [p[0] + d[0], p[1] + d[1], p[2] + d[2]]
  /** Two ends hanging down in front, following the chest. */
  const hanging = (x0: number, x1: number, from: number, len: number, wide: number | ((t: number) => number), gap: number, tint: 'main' | 'trim' = 'main') => {
    const n = 26, path: V3[] = [], out: V3[] = []
    for (let i = 0; i <= n; i++) { const y = from - (len * i) / n, x = mix(x0, x1, ease(i / n)), r = b.hang(Math.min(from, b.nape - 20 * k), y, 0.15), th = Math.atan2(x, r); path.push([x, y, b.axis(y) + Math.sqrt(Math.max(1, r * r - x * x)) + gap + (i < 3 ? (3 - i) * 3 : 0)]); out.push([Math.sin(th), 0, Math.cos(th)]) }
    S.band(path, out, wide, { tint, hems: [0, 1] })
  }

  switch (name) {
    case 'dome': {
      const [puff, h, vis, n, news] = v, high = b.top + (8 + Math.max(0, h - 165) * 0.3) * k
      cap({ front: rimF, back: rimB + 14 * k, high, gap: 5, seams: n, puff: (t, th) => puff * k * Math.sin(Math.min(1, t * 1.25) * Math.PI) ** 0.8 * (1 + 0.25 * front(th)) })
      if (news) belt((th) => rim(th, rimF, rimB + 14 * k) - 2, (th) => rim(th, rimF, rimB + 14 * k) + 26 * k, 7, { tint: 'main' })
      if (vis) visor(vis, 16, 'trim')
      S.ball([0, high, b.axis(b.top)], [8, 4, 8], { tint: 'trim' }, 12)
      break
    }
    case 'flatcap': {
      cap({ front: rimF + 4 * k, back: rimB + 20 * k, high: b.top + 3 * k, gap: 5, lean: 22 * k, puff: (t, th) => 20 * k * Math.sin(Math.PI * Math.min(1, t * 1.1)) * (0.35 + front(th) * 0.9) })
      visor(v[0], 14)
      break
    }
    case 'brim': {
      const [br, h, slope] = v, f = rimF + 2 * k, r = rimB + 22 * k, high = Math.max(b.top + 7 * k, rimF + h * k)
      cap({ front: f, back: r, high, gap: 7, puff: (t) => 20 * k * Math.sin(Math.PI * t) ** 0.6 * t, hem: false })
      belt((th) => rim(th, f, r), (th) => rim(th, f, r) + 24 * k, 9, { tint: 'trim' })
      S.sheet(96, 8, (u, t) => { const th = round(u), y = rim(th, f, r), p = b.on(y, th, 6 + br * k * t); p[1] -= br * k * (slope / 100) * 0.75 * t ** 1.3; return p }, { ring: true, hems: [1] })
      break
    }
    case 'beret': {
      const R = (v[0] / 2) * k
      belt((th) => rim(th, rimF + 10 * k, rimB + 26 * k) - 3, (th) => rim(th, rimF + 10 * k, rimB + 26 * k) + 20 * k, 5)
      S.sheet(72, 22, (u, t) => {
        const th = round(u), y0 = rim(th, rimF + 10 * k, rimB + 26 * k) + 16 * k, start = b.radius(y0, th) + 5, y1 = b.top + 16 * k, a = clamp01(t / 0.45), c = clamp01((t - 0.45) / 0.55)
        const r = t < 0.45 ? mix(start, R, Math.sin(a * Math.PI / 2)) : R * Math.cos(c * Math.PI / 2), y = t < 0.45 ? mix(y0, y1 - 30 * k, a ** 1.6) : mix(y1 - 30 * k, y1, Math.sin(c * Math.PI / 2)), p = b.at(y, th, r)
        // It is worn pulled over to one side.
        p[1] -= Math.max(0, p[0]) * 0.34 * clamp01(t * 2); p[0] += 20 * k * clamp01(t * 2)
        return p
      }, { ring: true })
      S.tube([[20 * k, b.top + 8 * k, 46 * k], [22 * k, b.top + 26 * k, 48 * k]], 2.4, { tint: 'trim' }, 6)
      break
    }
    case 'puff': {
      const [d, h] = v, R = ((d / 2 + 99) / (h ? 2.35 : 2.75)) * k, f = h ? rimF : rimF + 14 * k, r = h ? rimB + 20 * k : rimB - 20 * k, H = Math.max(h * k, 14), N = h ? 22 : 34
      belt((th) => rim(th, f, r), (th) => rim(th, f, r) + H, (_, t) => 5 + (1 - t) * (h > 80 ? 6 : 0) + Math.max(0, 12 * k * (h > 80 ? 1 : 0)), { hems: [0, 1] })
      if (!h) S.sheet(120, 3, (u, t) => { const th = round(u), y = rim(th, f, r); const p = b.on(y, th, 7 + 9 * t); p[1] -= 15 * t - 3 * Math.sin(th * 46) * t; return p }, { ring: true })
      const highest = Math.max(b.top + 14 * k, rimF + H + Math.min(150, d * (h ? 0.13 : 0.11)) * k)
      S.sheet(132, 22, (u, t) => {
        const th = round(u), y0 = rim(th, f, r) + H - 2, start = b.radius(Math.min(y0, rim(th, f, r) + 20 * k), th) + (h > 80 ? 16 : 6), a = clamp01(t / 0.5), c = clamp01((t - 0.5) / 0.5), pl = Math.sin(th * N) * 4 * k * (1 - t) ** 0.7 + 7 * k * Math.sin(th * 5 + 1) * Math.sin(t * Math.PI)
        const rr = t < 0.5 ? mix(start, Math.max(start + 8, R), Math.sin(a * Math.PI / 2)) : Math.max(start + 8, R) * Math.cos(c * Math.PI / 2) ** 0.8
        return b.at(t < 0.5 ? mix(y0, mix(y0, highest, 0.55), a ** 1.3) : mix(mix(y0, highest, 0.55), highest, Math.sin(c * Math.PI / 2)), th, t > 0.999 ? 0 : rr + pl)
      }, { ring: true })
      break
    }
    case 'pill': {
      const H = v[0] * k, f = rimF + 8 * k, r = rimB + 34 * k, high = Math.max(b.top + 6 * k, f + H * 0.9)
      S.sheet(72, 16, (u, t) => { const th = round(u), y0 = rim(th, f, r), base = b.radius(y0, th) + 5, c = clamp01((t - 0.7) / 0.3); return b.at(t < 0.7 ? mix(y0, high, t / 0.7) : high + Math.sin(c * Math.PI / 2) * 4, th, c >= 1 ? 0 : Math.max(base * 1.0, t < 0.7 ? b.radius(Math.min(mix(y0, high, t / 0.7), b.top - 20 * k), th) + 5 : 0) * (1 - c)) }, { ring: true, hems: [0] })
      break
    }
    case 'beanie': {
      const [h, t] = v, slack = Math.max(0, h - 215) * 0.7 * k
      cap({ front: rimF - 2, back: rimB, high: b.top + 8 * k + slack * 0.5, gap: 5, lean: -slack * 0.6, puff: (q, th) => slack * 0.45 * Math.sin(Math.PI * q) * (1.4 - front(th)) })
      if (t) belt((th) => rim(th) - 3, (th) => rim(th) + t * 0.8 * k, 9, { rib: true })
      break
    }
    case 'cone': {
      const L = v[0] * k
      belt((th) => rim(th, rimF + 4 * k, rimB + 12 * k) - 3, (th) => rim(th, rimF + 4 * k, rimB + 12 * k) + 34 * k, 8, { tint: 'trim' })
      const C = (t: number): V3 => { const a = t * Math.PI * 0.86, q = Math.min(1, L / 430); return [(1 - Math.cos(a)) * 95 * k * q + 20 * t, b.top - 40 * k + Math.sin(a) * 105 * k * q - Math.max(0, t - 0.55) * (L - 230 * k) * 0.95, b.axis(b.top) - 30 * k * t] }
      cap({ front: rimF + 4 * k, back: rimB + 12 * k, high: b.top + 10 * k, gap: 6, hem: false })
      S.tube(Array.from({ length: 16 }, (_, i) => C(i / 15)), (t) => mix(82 * k, 9 * k, t ** 0.75), {}, 28)
      S.ball(C(1), 24 * k, { tint: 'trim' }, 20)
      break
    }
    case 'bonnet': {
      const [r, t] = v
      hood({ len: -14 * k, open: 1.25, gap: 7, low: b.mouth, roomy: 0.6 })
      const ring: V3[] = [], out: V3[] = []
      for (let i = 0; i <= 120; i++) { const a = mix(-2.45, 2.45, i / 120), y = b.nose + 4 * k + Math.cos(a) * 94 * k, x = Math.sin(a) * 92 * k; ring.push([x, y, b.axis(y) + 44 * k - Math.abs(Math.sin(a)) * 20 * k]); out.push([Math.sin(a), Math.cos(a), 0]) }
      if (r) S.sheet(120, 4, (u, q) => { const i = Math.round(u * 120), p = ring[i], o = out[i], wave = Math.sin(i * 1.15) * 5 * q; return [p[0] + o[0] * r * 0.45 * k * q, p[1] + o[1] * r * 0.45 * k * q + wave * 0.3, p[2] + r * 0.72 * k * q + wave] }, { tint: 'trim', hems: [1] })
      if (t) S.bow([0, b.chin - 8 * k, b.axis(b.chin) + b.radius(b.chin - 10 * k, 0) * 0.9 + 6], [0, 0, 1], 90 * k, 46 * k, 'trim', Math.min(t, 320) * 0.45 * k)
      break
    }
    case 'turban': {
      const thick = 10 + v[0] * 0.035
      cap({ front: rimF, back: rimB + 4 * k, high: b.top + thick * 0.9 * k, gap: 6, puff: (t, th) => thick * k * Math.sin(Math.PI * Math.min(1, t + 0.18)) + 5.5 * k * Math.sin((t * 5.5 + Math.abs(th) * 0.62) * TAU) * (1 - t) })
      S.ball([0, rimF + 34 * k, b.axis(rimF) + b.radius(rimF, 0) + thick * 0.6 * k], [20 * k, 30 * k, 14 * k])
      break
    }
    case 'scarf': {
      cap({ front: rimF + 14 * k, back: b.nape + 74 * k, high: b.top + 6 * k, gap: 5, puff: (t, th) => 3 * Math.sin(th * 7 + t * 4) * (1 - t) })
      const L = Math.min(330, v[0] * 0.34) * k
      S.sheet(20, 16, (u, t) => { const th = Math.PI + (u - 0.5) * 2.2 * (1 - t * 0.96), y = b.nape + 82 * k - t * L; return b.at(y, th, Math.max(b.radius(b.nape + 90 * k, th), b.hang(b.nape + 90 * k, y, th)) + 9 + 3 * Math.sin(u * 12) * (1 - t)) }, { hems: [1] })
      S.bow([0, b.nape + 72 * k, b.axis(b.nape + 72 * k) - b.radius(b.nape + 72 * k, Math.PI) - 12], [0, 0, -1], 85 * k, 30 * k, 'main', 80 * k)
      break
    }
    case 'neckerchief': {
      const L = Math.min(230, v[0] * 0.3) * k
      S.tube(Array.from({ length: 41 }, (_, i) => b.on(neckY - 10 * k - 10 * k * front(round(i / 40)), round(i / 40), 11)), (t) => 11 + 2 * Math.sin(t * 60), {}, 12)
      S.sheet(20, 14, (u, t) => { const th = Math.PI + (u - 0.5) * 1.9 * (1 - t * 0.97), y = neckY - 4 * k - t * L; return b.at(y, th, b.hang(neckY, y, th) + 8 + (1 - t) * 6) }, { hems: [1] })
      const p = b.on(neckY - 24 * k, 0, 16)
      S.ball(p, [13, 11, 10], {}, 14)
      for (const s of [1, -1]) S.sheet(8, 3, (u, t) => [p[0] + s * (u * 46 + 4), p[1] - u * 62 + (t - 0.5) * (14 + 26 * Math.sin(u * Math.PI) ** 0.7), p[2] + 2 - u * 6])
      break
    }
    case 'balaclava': {
      const [e, n] = v, low = b.chin - n * k * 0.95
      const eye = (p: V3) => { const x = p[0] / (54 * k), y = (p[1] - b.eyes - 2 * k) / ((e / 2) * k), q = Math.hypot(Math.sign(x) * Math.abs(x) ** 1.4, y); return p[2] < b.axis(p[1]) ? 99 : (q - 1) * (e / 2) * k }
      S.sheet(110, 70, (u, t) => { const th = round(u), top = b.top + 5, y = mix(top, low, t ** 1.25); return b.at(y, th, t === 0 ? 0 : Math.max(b.radius(Math.min(y, b.top - 3), th) + 4 + 7 * clamp01((b.nape + 30 * k - y) / 40), 0) * (y > b.top - 3 ? Math.sqrt(t * 8) : 1)) }, { ring: true, hems: [1], cut: (_u, _t, p) => eye(p) })
      break
    }
    case 'drape': {
      const [len, face, folds, veiled] = v, slack = len > 360 ? 14 : 10
      hood({ len: len * 0.8 * k, open: 1.16 * face, gap: slack, folds, roomy: 0.4, flare: len > 360 ? 45 : 18, backLen: 40 })
      if (veiled) S.sheet(40, 24, (u, t) => { const th = (u - 0.5) * 2.5, y = mix(b.eyes - 22 * k, b.nape - 20 * k, t); return b.at(y, th, Math.max(b.radius(b.nose, th), b.hang(b.nose, y, th)) + 17 + 20 * ease(t * 1.4) + 3 * Math.sin(th * 9) * t) }, { tint: 'trim', hems: [0, 1] })
      else if (folds < 6) for (const q of [0, 1, 2]) S.tube(Array.from({ length: 31 }, (_, i) => { const th = (i / 30 - 0.5) * 3.3, y = b.chin - (16 + q * 26) * k + Math.abs(th) * (34 - q * 4) * k; return b.at(y, th, Math.max(b.radius(y, th), b.radius(neckY, th)) + slack + 4 + q * 5) }), (t) => 9 * Math.sin(t * Math.PI) ** 0.5 + 1, {}, 8)
      break
    }
    case 'hood': hood({ len: v[0] * k + 20 * k, open: 1.2, gap: 14, roomy: 0.8, point: v[1] * 0.8, flare: 14, folds: 2 }); break
    case 'veil': {
      const L = v[0] * k, comb = b.top - 18 * k
      S.sheet(80, 40, (u, t) => {
        const a = (u - 0.5) * mix(0.9, 3.5, ease(t * 2.4)), th = Math.PI + a, y = comb + 20 * k * Math.sin(Math.min(1, t * 6) * Math.PI) * (1 - t) - t * L
        return b.at(y, th, Math.max(b.radius(Math.min(y, b.top - 30 * k), th) * clamp01(0.3 + t * 9), y < b.top - 30 * k ? b.hang(b.top - 40 * k, y, th, y < b.nape - 30 * k ? 'all' : 'body') * (y < b.nape - 30 * k ? 0.94 : 1) : 0) + 8 + 30 * t + Math.sin(u * 64) * (3 + 13 * t))
      }, { hems: [1] })
      belt(() => comb - 4, () => comb + 14 * k, 6, {}, -0.12, 0.12)
      break
    }
    case 'fascinator': {
      const [d, wide] = v, a = 0.62, c: V3 = [Math.sin(a) * 78 * k, b.top - 22 * k, b.axis(b.top) + 44 * k], n: V3 = [0.5, 0.72, 0.45], m = Math.hypot(...n), N = n.map((x) => x / m) as V3, X: V3 = [0.82, -0.57, 0], Y: V3 = [-N[1] * X[2] + N[2] * X[1], -N[2] * X[0] + N[0] * X[2], -N[0] * X[1] + N[1] * X[0]]
      const on = (x: number, y: number, z: number): V3 => [0, 1, 2].map((i) => c[i] + X[i] * x + Y[i] * y + N[i] * z) as V3
      for (const z of [0, 6]) S.sheet(40, 5, (u, t) => on(Math.sin(u * TAU) * d * 0.5 * t * k, Math.cos(u * TAU) * d * 0.5 * t * k, z + 9 * (1 - t * t)), { ring: true, hems: [1] })
      S.bow(on(0, 0, 14), N, wide * k, wide * 0.5 * k, 'trim', 0)
      for (const q of [-0.5, 0, 0.5]) S.band(Array.from({ length: 14 }, (_, i) => { const t = i / 13; return on(q * 60 * t, -20 - 130 * t * (1 - 0.35 * t), 18 + 80 * t - 60 * t * t) }), Array.from({ length: 14 }, () => N), (t) => 20 * Math.sin(Math.min(1, t * 1.1 + 0.08) * Math.PI) ** 0.7, { tint: 'trim' })
      break
    }
    case 'crown': {
      const [h, n] = v, f = rimF + 20 * k, r = rimB + 52 * k, H = h * k
      S.sheet(n * 16, 12, (u, t) => { const th = round(u), y0 = rim(th, f, r), saw = Math.abs(((u * n + 0.5) % 1) - 0.5) * 2, hi = H * mix(0.5, 1, 1 - saw); return b.at(y0 + hi * t, th, b.radius(y0, th) + 6 + hi * t * 0.1) }, { ring: true, hems: [0, 1] })
      belt((th) => rim(th, f, r), (th) => rim(th, f, r) + 16 * k, 8, { tint: 'trim' })
      for (let i = 0; i < n; i++) { const th = round(i / n), y0 = rim(th, f, r); S.ball(b.at(y0 + H + 4, th, b.radius(y0, th) + 6 + H * 0.1), 6.5 * k, { tint: 'trim' }, 12) }
      break
    }
    case 'mortar': {
      const d = v[0] * k * 0.5, y = b.top + 12 * k, cz = b.axis(b.top)
      cap({ front: rimF + 2 * k, back: rimB + 22 * k, high: b.top + 7 * k, gap: 5 })
      const B = (x: number, z: number, h: number): V3 => { const c = Math.SQRT1_2; return [(x + z) * c, y + h - (x - z) * 0 - z * 0.02, cz + (z - x) * c] }
      for (const h of [0, 7]) S.sheet(12, 12, (u, t) => B((u - 0.5) * 2 * d, (t - 0.5) * 2 * d * (h ? 1 : -1), h))
      S.sheet(48, 1, (u, t) => { const q = (u * 4) % 4, i = Math.floor(q) % 4, f = q - Math.floor(q), C = [[-1, -1], [1, -1], [1, 1], [-1, 1]], a = C[i], e = C[(i + 1) % 4]; return B(mix(a[0], e[0], f) * d, mix(a[1], e[1], f) * d, 7 * (1 - t)) }, { ring: true })
      S.ball([0, y + 9, cz], [7, 4, 7], { tint: 'trim' }, 12)
      const edge = B(d * 0.2, d * 1.02, 8)
      S.tube([[0, y + 11, cz], [edge[0] * 0.6, y + 11, mix(cz, edge[2], 0.6)], [edge[0], edge[1] + 2, edge[2]], [edge[0] + 3, edge[1] - 40 * k, edge[2] + 3]], 1.6, { tint: 'trim' }, 6)
      S.sheet(14, 5, (u, t) => [edge[0] + 3 + Math.sin(u * TAU) * (3 + 6 * t), edge[1] - 40 * k - 75 * k * t, edge[2] + 3 + Math.cos(u * TAU) * (3 + 6 * t)], { ring: true, tint: 'trim' })
      break
    }
    case 'shawl': {
      const [L, W, kind] = v, tri = kind === 3, drop = Math.min(W * (tri ? 0.9 : 0.75), 620) * k, reach = Math.min(1, L / 1500)
      S.sheet(96, 34, (u, t) => {
        const open = 0.28 + 0.5 * (1 - reach) + t * 0.18, th = Math.PI + (u - 0.5) * 2 * (Math.PI - open), back = Math.abs(u - 0.5) * 2, low = drop * (tri ? 1 - back * 0.78 : 1 - 0.1 * Math.cos(back * 3)), y = neckY - 6 * k - t * low
        return b.at(y, th, b.hang(neckY, y, th, y < b.nape - 40 * k ? 'all' : 'body') * 1 + 11 + t * 22 + Math.sin(u * 50) * (2 + 9 * t) + 7 * Math.sin(t * 7 + back * 5) * (1 - t) * t * 3)
      }, { hems: [1] })
      S.tube(Array.from({ length: 31 }, (_, i) => { const th = Math.PI + (i / 30 - 0.5) * 2 * (Math.PI - 0.3); return b.on(neckY - 8 * k - 26 * k * front(th), th, 13) }), 11, {}, 10)
      break
    }
    case 'neckscarf': {
      const [L, W, kind] = v, R = Math.min(34, 12 + W * 0.055) * k, loops = kind === 1 ? Math.min(3, Math.max(1, Math.round(L / 600))) : 2
      for (let q = 0; q < loops; q++) S.sheet(90, 16, (u, t) => {
        const th = round(u), a = t * TAU, big = kind === 1 ? 1 + 0.25 * q : 1, c = neckY + (6 - q * 30) * k - (kind === 1 ? 34 * big : 24) * front(th) * k, g = R * (1.05 + 0.22 * q * (kind === 1 ? 1.6 : 1)) + (kind === 1 ? 14 * big * front(th) : 0), twist = 1 + 0.14 * Math.sin(a * 4 + th * 6) + 0.06 * Math.sin(th * 13)
        return b.at(c + Math.sin(a) * R * 1.05 * twist, th, b.radius(Math.min(c, neckY + 20 * k), th) * (c < b.nape ? 0.9 : 1) + g + Math.cos(a) * R * 0.8 * twist)
      }, { ring: true })
      if (!kind) for (const s of [1, -1]) hanging(s * 26 * k, s * 52 * k, neckY - 34 * k, Math.max(120, (L - 950) * 0.5 * (s > 0 ? 1.05 : 0.9)) * k, (t) => Math.min(170, W * 0.6) * (0.75 + 0.25 * ease(t * 3)), 20 + (s > 0 ? 4 : 0))
      break
    }
    case 'gaiter': {
      const [h, e] = v, loose = e * 0.16, hi = Math.min(b.mouth, neckY + 62 * k)
      S.sheet(80, 36, (u, t) => { const th = round(u), y = mix(hi, neckY - Math.min(34, 4 + h * 0.07) * k, t), f = Math.max(0, h - 110) * 0.05 + 2; return b.at(y, th, Math.max(b.radius(neckY + 20 * k, th), b.radius(y, th) * ease(t * 2) + 5 * t, t < 0.2 ? b.radius(y, th) * 0.93 : 0) + 6 + loose * (0.5 + 0.5 * Math.sin(t * Math.PI)) + f * Math.sin(t * 19 + Math.sin(th * 2) * 1.6)) }, { ring: true, hems: [0, 1] })
      break
    }
    case 'necktie': {
      const [wide, L] = v, y = neckY - 24 * k, p = b.on(y, 0, 10), len = Math.min(L * 0.38, 620) * k
      neckBand(neckY - 2 * k, 26 * k, 5); S.sheet(20, 8, (u, t) => { const a = u * TAU, h = mix(17, 11, t) * k; return [p[0] + Math.sin(a) * h, p[1] + (14 - t * 36) * k, p[2] + Math.cos(a) * 9 * k + 2] }, { ring: true })
      hanging(0, 0, y - 18 * k, len * 0.9, (t) => wide * 0.5 * k * (t > 0.97 ? 0.2 : 1), 5); hanging(0, 0, y - 20 * k, len, (t) => wide * k * (t < 0.93 ? mix(0.34, 1, ease(t * 1.1)) : mix(1, 0.02, (t - 0.93) / 0.07)), 10)
      break
    }
    case 'bowtie': { neckBand(neckY - 4 * k, 20 * k, 4); S.bow(b.on(neckY - 20 * k, 0, 8), [0, 0.05, 1], v[0] * k, v[1] * k, 'main', 0); break }
    case 'cravat': {
      const W = v[0] * k
      belt((th) => neckY - (20 + 14 * front(th)) * k, () => neckY + 30 * k, (th, t) => 7 + 3 * Math.sin(t * 14 + th), { hems: [0, 1] })
      for (const s of [-1, 1]) S.sheet(12, 20, (u, t) => { const x = s * ((u - 0.5) * W * (0.35 + 0.65 * ease(t * 2)) * 0.62 + W * 0.1 * ease(t * 2)), y = neckY - 14 * k - t * 190 * k, r = b.hang(neckY, y, 0.1); return [x, y, b.axis(y) + Math.sqrt(Math.max(1, r * r - x * x)) + 8 + 26 * k * Math.sin(Math.min(1, t * 1.25) * Math.PI) ** 0.7 * (1 - Math.abs(u - 0.5)) + 3 * Math.sin(u * 14) + (s > 0 ? 7 : 0)] }, { hems: [1] })
      break
    }
    case 'ruff': {
      const H = v[0] * k
      for (const q of [0, 1]) S.sheet(360, 6, (u, t) => { const th = round(u), y = neckY + 12 * k - q * 13 * k, p = b.on(y, th, 7 + H * t * (1 - q * 0.08)); p[1] += Math.sin(th * 30 + q * 1.5) * 15 * k * ease(t * 1.5) - t * H * 0.12; return p }, { ring: true, hems: [1], tint: q ? 'trim' : 'main' })
      break
    }
    case 'collar': {
      const H = v[0] * k, sailor = v[1] === 2, y0 = b.nape + 42 * k
      S.sheet(96, 18, (u, t) => {
        const th = Math.PI + (u - 0.5) * 2 * (Math.PI - 0.12 - t * (sailor ? 0.42 : 0.16)), bk = 1 - front(th), long = H * (sailor ? mix(1.15, 1.9, bk ** 0.6) : 1 + 0.25 * front(th)), y = y0 - 12 * k * front(th) - t * long * (sailor ? mix(0.9, 0.85, bk) : 0.72)
        return b.at(y, th, b.hang(y0, y, th) + 8 + 5 * t)
      }, { hems: [1] })
      if (sailor) S.bow(b.on(y0 - H * 1.25, 0, 14), [0, 0.2, 1], 130 * k, 60 * k, 'trim', 110 * k)
      break
    }
    case 'mitten': {
      const [lift, cuff] = v
      for (const s of [1, -1] as const) { const T = 30, N = 26, R = b.hand(s, N, T, lift + 2, cuff * 0.25); S.sheet(T, N, (u, t) => R[Math.round(t * N)][Math.round(u * T) % T], { ring: true, hems: [0] }) }
      break
    }
    case 'hairbow': S.bow([52 * k, b.top - 14 * k, b.axis(b.top) + 6 * k], [0.45, 0.55, 0.75], v[0] * k, v[1] * k, 'main', v[0] * 0.35); break
    case 'headband': {
      const [h, knot, tie] = v, lo = (th: number) => mix(b.nape + 62 * k, b.brow + 14 * k, front(th)), H = Math.min(h, 110) * 0.8 * k
      belt(lo, (th) => lo(th) + H * mix(0.8, 1, front(th)), (th, t) => 4 + (knot || tie ? 0 : 2) + 2.5 * Math.sin(t * 9 + th * 2) * (h > 50 ? 1 : 0), { hems: h < 40 ? [] : [0, 1] })
      if (knot) { const y = lo(0) + H / 2, p = b.on(y, 0, 11); S.ball(p, [H * 0.24 + 4, H * 0.56, 13 * k], {}, 20) }
      if (tie) S.bow([0, lo(Math.PI) + H * 0.4, b.axis(b.nape + 62 * k) - b.radius(b.nape + 62 * k, Math.PI) - 8], [0, 0, -1], 110 * k, 40 * k, 'main', 130 * k)
      break
    }
    case 'torus': {
      const [R, r] = v, f = 6, y = 1000
      S.sheet(160, 20, (u, t) => { const a = u * TAU, c = t * TAU, q = r * (1 + 0.2 * Math.sin(a * 17) + 0.14 * Math.sin(a * 29 + c * 2)); return [(R + Math.cos(c) * q) * Math.cos(a) * f * 0.5, y + (R + Math.cos(c) * q) * Math.sin(a) * f * 0.5, Math.sin(c) * q * f * 0.5] }, { ring: true })
      break
    }
    case 'mask': {
      const [h, W, sleep] = v, half = Math.min(1.25, (W * k) / 2 / (78 * k)), y = sleep ? b.eyes : b.mouth + 2 * k, H = (h * k) / (sleep ? 1.7 : 1.12)
      S.sheet(48, 16, (u, t) => {
        const a = (u - 0.5) * 2, th = a * half, up = sleep ? H * 0.5 * (1 - 0.25 * Math.abs(a) ** 3) : H * 0.52 * (1 - 0.45 * Math.abs(a) ** 1.5), dn = sleep ? H * 0.52 * (Math.abs(a) < 0.16 ? 0.1 + 3 * Math.abs(a) : 1 - 0.5 * Math.abs(a) ** 4 * 1) * (Math.abs(a) < 0.16 ? 1 : 0.8 + 0.2 * Math.sin(Math.abs(a) * 3)) : H * 0.5 * (1 - 0.3 * Math.abs(a))
        const q = mix(y + up, y - dn, t); return b.at(q, th, Math.max(b.radius(q, th), b.radius(b.mouth, th) * 0.99, sleep ? 0 : b.radius(b.nose, th) * (1 - t * 0.12)) + 5)
      }, { hems: [0, 1], seams: sleep ? [] : [0.5] })
      if (sleep) belt((th) => y - 8 * k + 0 * th, () => y + 8 * k, 4, { tint: 'trim' }, 0.5 + half / TAU, 1.5 - half / TAU)
      else for (const s of [1, -1]) for (const q of [0.3, -0.3]) S.tube([b.on(y + H * q, s * half, 5), b.on(y + H * q * 0.9 + 6 * k, s * (half + 0.3), 3), b.on(b.nose + q * 20 * k, s * 1.75, 2)], 1.7, { tint: 'trim' }, 6)
      break
    }
    case 'pads': {
      const [wide, fringe, strap] = v, R = (wide / 2) * k, x0 = b.shoulder[0] + 18 * k
      for (const s of [1, -1]) {
        // The top of the shoulder, looked up on the figure.
        const top = (x: number, z: number) => { let y = b.nape - 140 * k; for (let i = 0; i < b.d.vertices; i++) { const o = i * 3; if (Math.abs(b.p[o] * s - x) < 14 * k && Math.abs(b.p[o + 2] - z) < 16 * k) y = Math.max(y, b.p[o + 1]) } return y }
        const zc = b.shoulder[2] - 6 * k, L = strap ? 62 * k : R * 0.95, W = strap ? 30 * k : R * 0.8, grid = 10, ys = Array.from({ length: (grid + 1) ** 2 }, (_, i) => top(x0 - L + ((i % (grid + 1)) / grid) * 2 * L, zc + (Math.floor(i / (grid + 1)) / grid - 0.5) * 2 * W))
        const Y = (u: number, t: number) => { const a = u * grid, c = t * grid, i = Math.min(grid - 1, Math.floor(a)), j = Math.min(grid - 1, Math.floor(c)); return mix(mix(ys[j * 11 + i], ys[j * 11 + i + 1], a - i), mix(ys[(j + 1) * 11 + i], ys[(j + 1) * 11 + i + 1], a - i), c - j) }
        S.sheet(24, 18, (u, t) => { const q = Math.hypot((u - 0.5) * 2, (t - 0.5) * 2), sq = strap ? 1 : Math.min(1, 1 / Math.max(0.001, q)) ** (q > 1 ? 1 : 0), uu = 0.5 + (u - 0.5) * sq, tt = 0.5 + (t - 0.5) * sq; return [s * (x0 - L + uu * 2 * L), Y(uu, tt) + 5 + (strap ? 3 : 17 * k * Math.max(0, 1 - q * q)), zc + (tt - 0.5) * 2 * W] }, { hems: strap ? [0, 1] : undefined })
        if (fringe) S.sheet(60, 8, (u, t) => { const a = (u - 0.5) * Math.PI * (strap ? 1 : 1.05), x = x0 + Math.cos(a) * (strap ? L * 0.6 + 20 * k : L), z = zc + Math.sin(a) * W * 1.15, y = Y(clamp01((x - x0 + L) / (2 * L)), clamp01((z - zc) / (2 * W) + 0.5)) + 6; return [s * (x + 10 * t), y - fringe * k * t, z + 2 * Math.sin(u * 200) * t] }, { tint: 'trim' })
      }
      break
    }
    case 'bustle': {
      const [d, L] = v, y0 = w.waistH, D = d * k
      for (let q = 0; q < 3; q++) S.sheet(40, 18, (u, t) => { const a = (u - 0.5) * 2, th = Math.PI + a * (0.95 + 0.1 * q), part = (q + t) / 3, y = y0 - part * L * k * 0.95, r = b.hang(y0, y, th); return b.at(y, th, r + 6 + D * (0.55 + 0.45 * part) * Math.max(0, 1 - a * a) ** 0.6 * (0.35 + 0.65 * Math.sin(Math.min(1, t * 1.15 + 0.1) * Math.PI) ** 0.5) + 4 * Math.sin(a * 17)) }, { tint: q % 2 ? 'trim' : 'main', hems: [1] })
      break
    }
    default: flatObject(S, flat)
  }
  void tip
}

/** A flat thing stands upright with a little thickness, each shape of its drawing in front of the last. */
function flatObject(S: Sheets, flat: Flat[]) {
  if (!flat.length) return
  const B = bounds(flat.flatMap((f) => f.poly)), K = 620 / Math.max(B.x1 - B.x0, B.y1 - B.y0), cx = (B.x0 + B.x1) / 2, cy = (B.y0 + B.y1) / 2
  const q = (p: Pt) => pt((p.x - cx) * K, (cy - p.y) * K)
  flat.forEach((f, i) => {
    const poly = f.poly.map(q), b = bounds(poly), W = b.x1 - b.x0, H = b.y1 - b.y0, n = 72, m = Math.max(8, Math.min(90, Math.round((n * H) / Math.max(1, W)))), tint = f.fill === 'right' ? 'main' : f.fill === 'wrong' ? 'dark' : f.fill === 'rib' || f.fill === 'paper' ? 'trim' : 'dark'
    const d = (p: Pt) => { let best = 1e9; poly.forEach((a, j) => { const e = poly[(j + 1) % poly.length], l = (e.x - a.x) ** 2 + (e.y - a.y) ** 2, t = l ? clamp01(((p.x - a.x) * (e.x - a.x) + (p.y - a.y) * (e.y - a.y)) / l) : 0; best = Math.min(best, Math.hypot(p.x - a.x - t * (e.x - a.x), p.y - a.y - t * (e.y - a.y))) }); return inside(p, poly) ? best : -best }
    const keep = new Map<string, number>(), at = (u: number, t: number) => pt(b.x0 - 3 + u * (W + 6), b.y1 + 3 - t * (H + 6)), dist_ = (u: number, t: number) => { const key = `${Math.round(u * n)},${Math.round(t * m)}`, hit = keep.get(key); if (hit !== undefined) return hit; const r = d(at(u, t)); keep.set(key, r); return r }
    // Edges are pressed thin, the middle is a little full.
    for (const side of [1, -1]) S.sheet(n, m, (u, t) => { const p = at(u, t), e = clamp01(dist_(u, t) / 26); return [p.x, 1000 + p.y, side * (2 + 9 * Math.sqrt(1 - (1 - e) ** 2)) + i * 4.5 * (side > 0 ? 1 : 0.2)] }, { tint, hems: [0, 1], cut: (u, t) => dist_(u, t) })
    for (const l of f.lines ?? []) { const path = l.map(q).map((p): V3 => [p.x, 1000 + p.y, 12.5 + i * 4.5]); S.band(path, path.map(() => [0, 0, 1]), 2.4, { tint: 'dark' }) }
  })
}
