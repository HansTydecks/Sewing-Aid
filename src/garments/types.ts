import type { Piece } from '../pattern/piece'
import type { Cutting } from '../draw/layout'
import type { Picture } from '../draw/prims'
import type { StepText } from '../i18n/en'

/** A side of an unfolded panel, e.g. front.armholeR or sleeveL.capBack. */
export interface SeamSide { panel: string; edge: string; reverse?: boolean }
export interface Seam { a: SeamSide; b: SeamSide }

export interface Check {
  id: string
  level: 'error' | 'warn' | 'info'
  values?: Record<string, number>
  /** The sentence itself, English and German, where the dictionaries have none. Lengths stand as ⟦mm⟧. */
  say?: readonly [string, string]
}

export interface Draft {
  pieces: Piece[]
  checks: Check[]
  /** Finished garment measurements in mm. */
  finished: Record<string, number>
}

export interface Step extends StepText { id: string; picture?: Picture }
export interface Guide {
  materials: { text: string; more?: string }[]
  list: { no: number; name: string; cuts: string[] }[]
  cutting: { plan: Cutting; picture: Picture; text: string }
  stitch: string[]
  steps: Step[]
}
