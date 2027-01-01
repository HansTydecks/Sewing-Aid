/** All lengths in millimetres. */
export type Figure = 'female' | 'male'
export const REQUIRED = ['height', 'chest', 'waist', 'hip'] as const
export const OPTIONAL = ['highBust', 'underbust', 'neck', 'shoulder', 'backLength', 'armLength', 'upperArm', 'wrist', 'head', 'hipDepth'] as const
export type Required_ = (typeof REQUIRED)[number]
export type Optional_ = (typeof OPTIONAL)[number]
export type MeasureKey = Required_ | Optional_
export const hairstyles = ['ponytail01','bob02','short01','short04','afro01','braid01','long01','short02','none'] as const
export interface Shape {
  build?: 'soft' | 'athletic'
  projection?: number
  lift?: number
  fullness?: number
  spacing?: number
  breadth?: number
}
export type Measurements = Shape & Record<MeasureKey, number> & { figure: Figure; measuredUnderbust?: boolean }

export interface Person extends Shape {
  hair?: typeof hairstyles[number]
  hairColour?: string
  id: string
  name: string
  figure: Figure
  required: Record<Required_, number>
  /** Only what was really measured; the rest is estimated. */
  measured: Partial<Record<Optional_, number>>
  /** Index of the mannequin's skin tone. */
  tone?: number
  lingerie?: import('../garments/lingerie/draft').Adjustments
}

/** Limits for input: wide enough for most adults, narrow enough to catch a slipped digit or inches typed as cm. */
export const LIMITS: Record<MeasureKey, [number, number]> = {
  height: [1400, 2150], chest: [700, 1600], waist: [520, 1600], hip: [700, 1700],
  underbust: [520, 1600], highBust: [680, 1500], neck: [280, 560], shoulder: [320, 580], backLength: [330, 560],
  armLength: [480, 780], upperArm: [200, 560], wrist: [125, 240], head: [500, 650], hipDepth: [130, 300],
}

const round = (v: number) => Math.round(v / 5) * 5

/** Estimates from height and chest, checked against common women's and men's size tables. */
export function estimate(figure: Figure, r: Record<Required_, number>, highBust?: number): Record<Optional_, number> {
  const f = figure === 'female'
  const { height: h, chest: c } = r
  return {
    underbust: Math.max(520, Math.round(f ? c - 40 - 1.7 * Math.max(0, c - (highBust ?? round(c * 0.9 + 35))) : c * .93)),
    highBust: round(f ? c * 0.9 + 35 : c),
    neck: round(f ? c * 0.17 + 205 : c * 0.22 + 178),
    shoulder: round(f ? h * 0.17 + c * 0.11 : h * 0.17 + c * 0.14),
    backLength: round(h * (f ? 0.246 : 0.25)),
    armLength: round(h * (f ? 0.352 : 0.356)),
    upperArm: round(f ? c * 0.28 + 32 : c * 0.3 + 20),
    wrist: round(f ? c * 0.05 + 115 : c * 0.05 + 125),
    head: round(f ? h * 0.05 + 476 : h * 0.05 + 485),
    hipDepth: round(h * 0.118),
  }
}

export function measurementsOf(p: Person): Measurements {
  const { figure, required, measured, build, projection, lift, fullness, spacing, breadth } = p
  const m = { figure, ...estimate(figure, required, measured.highBust), ...clean(measured), ...required }
  return { ...m, build, measuredUnderbust: !!measured.underbust, ...(figure === 'female' && {projection,lift,fullness,spacing,breadth}) }
}
const clean = (m: Partial<Record<Optional_, number>>) =>
  Object.fromEntries(Object.entries(m).filter(([, v]) => typeof v === 'number' && v > 0)) as Partial<Record<Optional_, number>>

// Approximate EU cup intervals, centred at 13 cm for A. Use the actual
// underbust as the baseline, without rounding it to a commercial band.
export const cups = Array.from('ABCDEFGHIJKLMNOP', (letter, i) => ({letter, difference:130+20*i}))
export function cupEstimate(under:number, difference:number) {
  const full = under + difference
  return full >= LIMITS.chest[0] && full <= LIMITS.chest[1] ? full : null
}
