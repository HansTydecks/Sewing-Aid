export type Fit = 'close' | 'regular' | 'loose'
export type Neckline = 'crew' | 'scoop' | 'v'
export type SleeveLength = 'short' | 'elbow' | 'threeQuarter' | 'long'

/** All lengths in mm. null means "work it out for me". */
export interface TshirtOptions {
  fit: Fit
  chestEase: number | null
  /** 0 = straight sides, 1 = follows the waist as closely as the fit allows. */
  waistShape: number
  lengthAdj: number
  sleeve: SleeveLength
  sleeveAdj: number
  neckline: Neckline
  neckDepthAdj: number
  neckWidthAdj: number
  bandWidth: number
  bandCloth: 'rib' | 'self'
  hemDepth: number
  sa: number
  /** How far the fabric stretches crosswise, in percent. */
  stretch: number
  placket: boolean
  placketLength: number
  placketWidth: number
  /** Which front lies on top, seen by the wearer. */
  overlap: 'left' | 'right'
  buttonSize: number
  buttonCount: number
  buttonGap: number | null
  collar: boolean
  collarHeight: number
  collarPoint: number
}

export const DEFAULTS: TshirtOptions = {
  fit: 'regular', chestEase: null, waistShape: 0.4, lengthAdj: 0,
  sleeve: 'short', sleeveAdj: 0,
  neckline: 'crew', neckDepthAdj: 0, neckWidthAdj: 0, bandWidth: 20, bandCloth: 'rib',
  hemDepth: 25, sa: 10, stretch: 30,
  placket: false, placketLength: 140, placketWidth: 28, overlap: 'left',
  buttonSize: 11.5, buttonCount: 3, buttonGap: null,
  collar: false, collarHeight: 65, collarPoint: 70,
}

/** Rules between options: a collar needs an opening to get the head through, and an opening needs a round neckline. */
export function normalise(o: TshirtOptions): TshirtOptions {
  const r = { ...o }
  if (r.collar) r.placket = true
  if (r.placket && r.neckline === 'v') r.neckline = 'crew'
  if (r.collar) r.neckline = 'crew'
  return r
}
