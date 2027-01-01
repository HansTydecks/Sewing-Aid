import type { Measurements } from '../../body/measurements'

/** What the kit needs to know about the wearer beyond the tape: heights along the body, in mm from the floor. */
export interface Wearer extends Measurements {
  waistH: number
  /** Waist to crotch, and crotch to floor. */
  rise: number
  inseam: number
  /** Underbust for bras and bodices. */
  under: number
  thigh: number; knee: number; calf: number; ankle: number
  foot: number
  hand: number
  child: number
}

export const CHILD_SIZES = [56, 62, 68, 74, 80, 86, 92, 98, 104, 110, 116, 122, 128, 134, 140]
/** Chest, waist, hips and head in cm by body height, as in common European children's size tables. */
const CHILD: Record<number, [number, number, number, number]> = {
  56: [43, 42, 43, 39], 62: [45, 43, 46, 41], 68: [47, 45, 48, 43], 74: [49, 46, 50, 45], 80: [51, 48, 52, 47], 86: [52, 49, 54, 49], 92: [53, 50, 55, 50], 98: [55, 51, 57, 51],
  104: [57, 52, 59, 52], 110: [59, 53, 61, 52], 116: [61, 54, 63, 53], 122: [63, 56, 66, 53], 128: [66, 58, 69, 54], 134: [69, 60, 72, 54], 140: [72, 62, 75, 54],
}

export function wearer(m: Measurements, child: number): Wearer {
  if (child) {
    const size = CHILD_SIZES.reduce((a, b) => (Math.abs(b - child) < Math.abs(a - child) ? b : a)), [chest, waist, hip, head] = CHILD[size].map((v) => v * 10), h = size * 10
    const inseam = h * 0.59 - 170, rise = h * 0.1 + 80
    return {
      figure: 'male', height: h, chest, waist, hip, head, underbust: chest, highBust: chest, neck: h * 0.09 + 170, shoulder: h * 0.185 + 70, backLength: h * 0.185 + 60, armLength: h * 0.39 - 35,
      upperArm: h * 0.09 + 80, wrist: h * 0.035 + 75, hipDepth: rise * 0.68, waistH: inseam + rise, rise, inseam, under: chest, thigh: hip * 0.57, knee: hip * 0.4, calf: hip * 0.38, ankle: hip * 0.3, foot: h * 0.15 + 2, hand: h * 0.07 + 70, child: size,
    }
  }
  const f = m.figure === 'female', waistH = m.height * 0.605, rise = m.height * 0.15
  return {
    ...m, waistH, rise, inseam: waistH - rise, under: f ? m.chest - 110 - Math.max(0, m.chest - m.highBust - 55) * 0.6 : m.chest * 0.93,
    thigh: m.hip * (f ? 0.58 : 0.57), knee: m.hip * 0.2 + 170, calf: m.hip * 0.2 + 165, ankle: m.hip * 0.1 + 125,
    foot: m.height * (f ? 0.145 : 0.149), hand: m.height * (f ? 0.108 : 0.112), child: 0,
  }
}
