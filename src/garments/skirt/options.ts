import type { Fit } from '../tshirt/options'

export type SkirtCloth = 'jersey' | 'sweat' | 'cotton' | 'denim' | 'viscose'
/** half, circle and square are drawn round the waist and fall in folds; straight and aline follow the hips. */
export type SkirtShape = 'straight' | 'aline' | 'half' | 'circle' | 'square' | 'tiers'
export type Closing = 'elastic' | 'zip' | 'buttons'
export type SkirtLength = 'mini' | 'knee' | 'midi' | 'ankle'

/** All lengths in mm. null means "work it out for me". */
export interface SkirtOptions {
  /** English catalogue name of the garment these settings started from. */
  garment: string
  cloth: SkirtCloth
  /** How far the fabric stretches crosswise, in percent. */
  stretch: number
  shape: SkirtShape
  closing: Closing
  fit: Fit
  hipEase: number | null
  lengthTo: SkirtLength
  lengthAdj: number
  /** Extra width all round at the hem, compared with the hips. */
  flare: number
  /** How much shorter centre front is than centre back. */
  shorter: number
  /** Height of a gathered strip at the hem; 0 = none. */
  ruffle: number
  tiers: number
  /** Gathered strips are this many percent longer than what they are sewn to. */
  fullness: number
  slit: number
  bandHeight: number
  hemDepth: number
  sa: number
  /** Which front lies on top, seen by the wearer. */
  overlap: 'left' | 'right'
  buttonSize: number
  buttonCount: number
  buttonGap: number | null
}

export const SKIRT_DEFAULTS: SkirtOptions = {
  garment: 'A-line skirt', cloth: 'cotton', stretch: 2, shape: 'aline', closing: 'zip', fit: 'regular', hipEase: null,
  lengthTo: 'knee', lengthAdj: 0, flare: 260, shorter: 0, ruffle: 0, tiers: 3, fullness: 50, slit: 0,
  bandHeight: 35, hemDepth: 25, sa: 10, overlap: 'left', buttonSize: 20, buttonCount: 6, buttonGap: null,
}

export const isKnit = (c: SkirtCloth) => c === 'jersey' || c === 'sweat'
/** Drawn round the waist as part of a circle. */
export const isRound = (s: SkirtShape) => s === 'half' || s === 'circle' || s === 'square'
export const isPanel = (s: SkirtShape) => s === 'straight' || s === 'aline'

/** Rules between options, so that every combination can be sewn. */
export function normaliseSkirt(o: SkirtOptions): SkirtOptions {
  const r = { ...o }
  if (r.shape === 'tiers') r.closing = 'elastic'
  if (r.closing === 'buttons' && !isPanel(r.shape)) r.closing = 'zip'
  if (!isPanel(r.shape)) { r.ruffle = 0; r.slit = 0; r.flare = 0 }
  if (r.shape === 'square' || r.shape === 'tiers' || r.closing === 'buttons') r.shorter = 0
  if (r.closing === 'buttons' || r.ruffle) r.slit = 0
  // A curved edge cannot be turned up deeply without puckering.
  if (isRound(r.shape)) r.hemDepth = Math.min(r.hemDepth, 15)
  return r
}
