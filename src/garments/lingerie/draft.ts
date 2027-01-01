import type { Measurements } from '../../body/measurements'
import { bezier, clamp, length, pt, type Pt } from '../../pattern/geom'
import { edgeLength, type Edge } from '../../pattern/piece'
import type { Draft } from '../types'

export const styles = ['Bra', 'Bralette', 'Briefs', 'Panties'] as const
export type Style = (typeof styles)[number]
export const isStyle = (name: string): name is Style => styles.some((s) => s === name)
export const limits = {
  under: [550, 1600],
  base: [95, 270],
  height: [110, 300],
  shaping: [6, 42],
  gap: [0, 60],
  closure: [0, 80],
  bandEase: [0, 20],
  top: [520, 1700],
  rise: [380, 1050],
  gusset: [45, 100],
  ease: [0, 15],
  binding: [0, 8],
  stretch: [0, 150],
} as const
export type Field = keyof typeof limits
export type Settings = Record<Field, number>
export type Adjustments = Partial<Record<Style, Partial<Settings>>>

export function readAdjustments(raw?: Adjustments): Adjustments {
  const clean: Adjustments = {}
  for (const style of styles) {
    const values = raw?.[style]
    if (!values) continue
    const saved: Partial<Settings> = {}
    for (const k of Object.keys(limits) as Field[]) {
      const v = values[k],
        [lo, hi] = limits[k]
      if (typeof v === 'number' && v >= lo && v <= hi) saved[k] = v
    }
    clean[style] = saved
  }
  return clean
}

export interface LingerieDraft extends Draft {
  base: 'lingerie'
  options: Settings & { garment: Style }
  cups: boolean
  bindingLengths: number[]
}

const edge = (name: string, pts: Pt[], sa = 0): Edge => ({ name, pts, sa })
const seam = (name: string, a: Pt, b: Pt) => edge(name, [a, b], 6)

export function draftLingerie(m: Measurements, garment: Style, edits: Partial<Settings> = {}): LingerieDraft {
  const cups = garment === 'Bra' || garment === 'Bralette',
    plunge = garment === 'Bralette',
    high = garment === 'Briefs'
  const under = edits.under ?? (m.measuredUnderbust ? m.underbust : Math.round(m.chest * 0.85))
  const base = edits.base ?? Math.round(under * 0.205)
  const defaults: Settings = {
    under,
    base,
    height: Math.round(base * (plunge ? 0.98 : 1.14)),
    shaping: Math.round((m.chest - under) * 0.14),
    bandEase: 10,
    gap: plunge ? 16 : 8,
    closure: 30,
    binding: 4,
    stretch: high ? 60 : 40,
    top: Math.round(high ? m.waist : 0.32 * m.waist + 0.68 * m.hip),
    rise: Math.round(m.height * (high ? 0.42 : 0.33)),
    gusset: 65,
    ease: 8,
  }
  for (const k of Object.keys(limits) as Field[]) defaults[k] = clamp(edits[k] ?? defaults[k], limits[k][0], limits[k][1])
  const o = { ...defaults, garment }
  const d: LingerieDraft = { base: 'lingerie', options: o, cups, pieces: [], checks: [], finished: {}, bindingLengths: [] }
  const error = (id: string) => d.checks.push({ id, level: 'error' })
  const bind = (mm: number) => mm * (1 - o.binding / 100)
  if (cups) {
    const band = o.under * (1 - o.bandEase / 100),
      h = o.height
    if (o.under > m.chest || o.base * 2 + o.gap > band * 0.62 || o.closure >= band - 2 * o.base - o.gap) error('cupSpace')
    if (o.stretch < 25) error('cupStretch')
    // Both halves use the same convex seam, reflected about the grain.
    for (const inner of [true, false]) {
      const sign = inner ? 1 : -1,
        w = o.base * (inner ? 0.46 : 0.54)
      const foot = pt(0, h),
        tip = pt(0, 0),
        strap = pt(-sign * 7, 0),
        corner = pt(-sign * w, h)
      // Return square to both the strap and band so the joined edge lies smooth.
      const curve = Array.from({ length: 49 }, (_, i) => {
        const t = i / 48
        return pt(sign * o.shaping * 28 * (1 - t) ** 2 * t ** 3, h * t)
      })
      const inset = plunge && inner ? 0.78 : 0.4
      const rim = bezier(corner, pt(-sign * w, h * inset), pt(-sign * 12, h * (plunge && inner ? 0.46 : 0.3)), strap)
      d.pieces.push({
        id: inner ? 'innerCup' : 'outerCup',
        no: inner ? 1 : 2,
        edges: [edge('cup', curve, 6), seam('base', foot, corner), edge('rim', rim), edge('strap', [strap, tip])],
        grain: [pt(-sign * 6, h * 0.41), pt(-sign * 6, h * 0.73)],
        labelAt: pt(-sign * w * 0.43, h * 0.77),
        cut: [{ cloth: 'main', count: 2, pair: true }],
        marks: [],
        notches: [{ edge: 'cup', at: length(curve) * 0.6 }],
      })
      d.bindingLengths.push(bind(length(rim)))
    }
    d.finished = { band, cupBase: o.base, cupSeam: edgeLength(d.pieces[0], 'cup') }
  } else {
    const factor = 1 - o.ease / 100,
      hip = m.hip * factor,
      waist = o.top * factor
    const g = o.gusset,
      gl = clamp(o.rise * 0.26, 130, 200),
      side = (o.rise - gl) * (high ? 0.31 : 0.18)
    const spread = (hip - waist) / 4
    if (Math.abs(spread) > side * 0.95 || g * 1.6 > hip * 0.32) error('riseShape')
    if (waist * (1 + o.stretch / 100) < m.hip) error('hipStretch')
    for (const back of [false, true]) {
      const offset = hip * 0.017 * (back ? 1 : -1),
        w = hip / 4 + offset,
        h = (o.rise - gl) * (back ? 0.56 : 0.44)
      const a = pt(0, 0),
        b = pt(waist / 4 + offset, 0),
        c = pt(w, side),
        e = pt(g * (back ? 0.8 : 0.55), h),
        f = pt(0, h)
      const leg = bezier(
        c,
        pt(w * (back ? 0.74 : 0.52), side + (h - side) * (back ? 0.32 : 0.15)),
        pt(e.x + (back ? 0.1 * w : 3), h - (h - side) * (back ? 0.21 : 0.45)),
        e,
      )
      d.pieces.push({
        id: back ? 'back' : 'front',
        no: back ? 2 : 1,
        fold: 'fold',
        edges: [edge('top', [a, b]), seam('side', b, c), edge('leg', leg), seam('join', e, f), edge('fold', [f, a])],
        cut: [{ cloth: 'main', count: 1 }],
        grain: [pt(25, h * 0.15), pt(25, h * 0.7)],
        labelAt: pt(w * 0.4, side * 0.63),
        marks: [],
        notches: [{ edge: 'join', at: e.x / 2, double: back }],
      })
    }
    const a = pt(-g * 0.55, 0),
      b = pt(g * 0.55, 0),
      c = pt(g * 0.8, gl),
      e = pt(-g * 0.8, gl)
    // Keep the narrowest part at the requested width.
    const leg = Array.from({ length: 33 }, (_, i) => {
      const t = i / 32
      const x = t < 0.4 ? 0.05 * (1 - t / 0.4) ** 2 : 0.3 * ((t - 0.4) / 0.6) ** 2
      return pt(g * (0.5 + x), t * gl)
    })
    d.pieces.push({
      id: 'gusset',
      no: 3,
      edges: [seam('front', a, b), edge('leg', leg), seam('back', c, e), edge('other', leg.map((p) => pt(-p.x, p.y)).reverse())],
      cut: [
        { cloth: 'main', count: 1 },
        { cloth: 'lining', count: 1 },
      ],
      grain: [pt(-g * 0.32, gl * 0.24), pt(-g * 0.32, gl * 0.58)],
      labelAt: pt(0, gl * 0.66),
      marks: [],
      notches: [
        { edge: 'front', at: g * 0.275 },
        { edge: 'front', at: g * 0.825 },
        { edge: 'back', at: g * 0.4, double: true },
        { edge: 'back', at: g * 1.2, double: true },
      ],
    })
    const opening = d.pieces.reduce((sum, p) => sum + edgeLength(p, 'leg'), 0)
    d.finished = { topEdge: waist, rise: o.rise, legOpening: opening }
    d.bindingLengths = [bind(waist), bind(opening)]
  }
  return d
}
