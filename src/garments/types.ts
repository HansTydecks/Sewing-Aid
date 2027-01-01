import type { Piece } from '../pattern/piece'
import type { Measurements } from '../body/measurements'

/** A side of an unfolded panel, e.g. front.armholeR or sleeveL.capBack. */
export interface SeamSide { panel: string; edge: string; reverse?: boolean }
export interface Seam { a: SeamSide; b: SeamSide }

export interface Check {
  id: string
  level: 'error' | 'warn' | 'info'
  values?: Record<string, number>
}

export interface Draft {
  pieces: Piece[]
  checks: Check[]
  /** Finished garment measurements in mm. */
  finished: Record<string, number>
}

export interface Garment<O> {
  id: string
  defaults: O
  draft(m: Measurements, o: O): Draft
}
