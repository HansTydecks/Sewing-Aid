import type { Lang, Machine } from '../app/store'
import type { Measurements } from '../body/measurements'
import type { DrapeInput } from '../drape/drape'
import type { Dict } from '../i18n'
import type { KitInput } from '../drape/kit'
import type { KitDraft } from './kit/build'
import { draftKit, kitInput } from './kit/draft'
import { buildKitGuide } from './kit/guide'
import { KIT_CHOICES, KIT_DEFAULTS, type KitOptions } from './kit/options'
import { draftLingerie, isStyle, type Adjustments, type LingerieDraft } from './lingerie/draft'
import { draftSkirt, type SkirtDraft } from './skirt/draft'
import { skirtInput } from './skirt/drapeInput'
import { buildSkirtGuide } from './skirt/guide'
import { SKIRT_DEFAULTS, type SkirtOptions } from './skirt/options'
import { DEFAULTS, draftTshirt, type TshirtDraft, type TshirtOptions } from './tshirt'
import { drapeInput } from './tshirt/drapeInput'
import { buildGuide } from './tshirt/guide'
import type { Guide } from './types'

/** Every garment is drafted from one of these base patterns. */
export type Base = 'tshirt' | 'skirt' | 'kit'
export interface Options { tshirt: TshirtOptions; skirt: SkirtOptions; kit: KitOptions }
/** What the cloth simulation can put on the figure. Lingerie has a preview of its own. */
export type Drapable = TshirtDraft | SkirtDraft | KitDraft
export type AnyDraft = Drapable | LingerieDraft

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
  kit: { defaults: KIT_DEFAULTS, nullable: ['buttonGap'], choices: KIT_CHOICES },
}

/** fabricWidth in cm: it decides where wide pieces need an extra seam. Lingerie is drafted from adjustments kept with the person. */
export function draftOf(base: Base, o: Options, m: Measurements, fabricWidth: number, lingerie?: Adjustments): AnyDraft {
  if (base === 'kit') return draftKit(m, o.kit, fabricWidth)
  if (base === 'skirt') return draftSkirt(m, o.skirt, fabricWidth * 10)
  const name = o.tshirt.garment
  return isStyle(name) ? draftLingerie(m, name, lingerie?.[name]) : draftTshirt(m, o.tshirt)
}
/** Nothing where a garment of the construction kit is drawn directly on the figure. */
export const drapeOf = (d: Drapable): DrapeInput | KitInput | null => (d.base === 'kit' ? kitInput(d) : d.base === 'skirt' ? skirtInput(d) : drapeInput(d))
export const guideOf = (d: AnyDraft, t: Dict, lang: Lang, machine: Machine, fabricWidth: number): Guide =>
  d.base === 'kit' ? buildKitGuide(d, t, lang, machine, fabricWidth) : d.base === 'skirt' ? buildSkirtGuide(d, t, lang, machine, fabricWidth) : buildGuide(d, t, lang, machine, fabricWidth)
