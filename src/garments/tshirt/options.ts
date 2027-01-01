export type Fit = 'close' | 'regular' | 'loose'
/** high = a band that stands up round the neck, roll = the same twice as tall and folded down. */
export type Neckline = 'crew' | 'scoop' | 'v' | 'high' | 'roll'
export type SleeveLength = 'none' | 'short' | 'elbow' | 'threeQuarter' | 'long'
export type BodyLength = 'crop' | 'hip' | 'thigh' | 'knee' | 'calf' | 'ankle'
export type Finish = 'hem' | 'rib'

/** All lengths in mm. null means "work it out for me". */
export interface TshirtOptions {
  /** English catalogue name of the garment these settings started from. */
  garment: string
  cloth: 'jersey' | 'sweat'
  fit: Fit
  chestEase: number | null
  /** 0 = straight sides, 1 = follows the waist as closely as the fit allows. */
  waistShape: number
  lengthTo: BodyLength
  lengthAdj: number
  /** Extra width all round at the hem, compared with the hips. */
  flare: number
  hemStyle: Finish
  hemRib: number
  sleeve: SleeveLength
  sleeveAdj: number
  cuffStyle: Finish
  cuffRib: number
  /** Without sleeves: width of the shoulder seam, and how much deeper the armhole is cut. */
  strap: number
  armholeAdj: number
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
  garment: 'T-shirt', cloth: 'jersey',
  fit: 'regular', chestEase: null, waistShape: 0.4, lengthTo: 'hip', lengthAdj: 0, flare: 0, hemStyle: 'hem', hemRib: 60,
  sleeve: 'short', sleeveAdj: 0, cuffStyle: 'hem', cuffRib: 60, strap: 45, armholeAdj: 0,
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
  if (r.placket && r.neckline !== 'scoop') r.neckline = 'crew'
  if (r.collar) r.neckline = 'crew'
  return r
}
