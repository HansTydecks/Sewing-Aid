import type { Garment } from '../types'
import { draftTshirt, type TshirtDraft } from './draft'
import { DEFAULTS, type TshirtOptions } from './options'

export const tshirt = { id: 'tshirt', defaults: DEFAULTS, draft: draftTshirt } satisfies Garment<TshirtOptions>
export { draftTshirt, DEFAULTS, type TshirtDraft, type TshirtOptions }
