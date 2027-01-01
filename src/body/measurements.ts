/** All lengths in millimetres. */
export type Figure = 'female' | 'male'
export const REQUIRED = ['height', 'chest', 'waist', 'hip'] as const
export const OPTIONAL = ['highBust', 'neck', 'shoulder', 'backLength', 'armLength', 'upperArm', 'wrist', 'head', 'hipDepth'] as const
export type Required_ = (typeof REQUIRED)[number]
export type Optional_ = (typeof OPTIONAL)[number]
export type MeasureKey = Required_ | Optional_
export type Measurements = Record<MeasureKey, number> & { figure: Figure }

export interface Person {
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
  highBust: [680, 1500], neck: [280, 560], shoulder: [320, 580], backLength: [330, 560],
  armLength: [480, 780], upperArm: [200, 560], wrist: [125, 240], head: [500, 650], hipDepth: [130, 300],
}

const round = (v: number) => Math.round(v / 5) * 5

/** Estimates from height and chest, checked against common women's and men's size tables. */
export function estimate(figure: Figure, r: Record<Required_, number>): Record<Optional_, number> {
  const f = figure === 'female'
  const { height: h, chest: c } = r
  return {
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
  return { figure: p.figure, ...estimate(p.figure, p.required), ...clean(p.measured), ...p.required }
}
const clean = (m: Partial<Record<Optional_, number>>) =>
  Object.fromEntries(Object.entries(m).filter(([, v]) => typeof v === 'number' && v > 0)) as Partial<Record<Optional_, number>>
