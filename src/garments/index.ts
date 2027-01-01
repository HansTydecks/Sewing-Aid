import type { Lang, Machine } from '../app/store'
import type { Measurements } from '../body/measurements'
import type { DrapeInput } from '../drape/drape'
import type { Dict } from '../i18n'
import { draftSkirt, type SkirtDraft } from './skirt/draft'
import { skirtInput } from './skirt/drapeInput'
import { buildSkirtGuide } from './skirt/guide'
import { SKIRT_DEFAULTS, type SkirtOptions } from './skirt/options'
import { DEFAULTS, draftTshirt, type TshirtDraft, type TshirtOptions } from './tshirt'
import { drapeInput } from './tshirt/drapeInput'
import { buildGuide } from './tshirt/guide'
import type { Guide } from './types'

/** Every garment is drafted from one of these base patterns. */
export type Base = 'tshirt' | 'skirt'
export interface Options { tshirt: TshirtOptions; skirt: SkirtOptions }
export type AnyDraft = TshirtDraft | SkirtDraft

/** What may be stored and loaded: standard values, allowed words, and settings that may be left to the app. */
export const BASES: { [B in Base]: { defaults: Options[B]; choices: { [K in keyof Options[B]]?: readonly Options[B][K][] }; nullable: readonly (keyof Options[B])[] } } = {
  tshirt: {
    defaults: DEFAULTS, nullable: ['chestEase', 'buttonGap'],
    choices: {
      fit: ['close', 'regular', 'loose'], sleeve: ['none', 'short', 'elbow', 'threeQuarter', 'long'], neckline: ['crew', 'scoop', 'v', 'high', 'roll'], cloth: ['jersey', 'sweat'],
      lengthTo: ['crop', 'hip', 'thigh', 'knee', 'calf', 'ankle'], hemStyle: ['hem', 'rib'], cuffStyle: ['hem', 'rib'], bandCloth: ['rib', 'self'], overlap: ['left', 'right'],
    },
  },
  skirt: {
    defaults: SKIRT_DEFAULTS, nullable: ['hipEase', 'buttonGap'],
    choices: {
      cloth: ['jersey', 'sweat', 'cotton', 'denim', 'viscose'], shape: ['straight', 'aline', 'half', 'circle', 'square', 'tiers'], closing: ['elastic', 'zip', 'buttons'],
      fit: ['close', 'regular', 'loose'], lengthTo: ['mini', 'knee', 'midi', 'ankle'], overlap: ['left', 'right'],
    },
  },
}

/** fabricWidth in cm: it decides where wide pieces need an extra seam. */
export const draftOf = (base: Base, o: Options, m: Measurements, fabricWidth: number): AnyDraft =>
  base === 'skirt' ? draftSkirt(m, o.skirt, fabricWidth * 10) : draftTshirt(m, o.tshirt)
export const drapeOf = (d: AnyDraft): DrapeInput => (d.base === 'skirt' ? skirtInput(d) : drapeInput(d))
export const guideOf = (d: AnyDraft, t: Dict, lang: Lang, machine: Machine, fabricWidth: number): Guide =>
  d.base === 'skirt' ? buildSkirtGuide(d, t, lang, machine, fabricWidth) : buildGuide(d, t, lang, machine, fabricWidth)
