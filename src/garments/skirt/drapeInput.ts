import type { DrapeInput } from '../../drape/drape'
import type { SkirtDraft } from './draft'
import { isPanel, type SkirtCloth } from './options'

/** kg per square metre, stiffness in bending compared with jersey, and how many folds a metre of surplus width makes. */
const CLOTH: Record<SkirtCloth, { weight: number; body: number; folds: number }> = {
  jersey: { weight: 0.18, body: 1, folds: 3.6 }, sweat: { weight: 0.3, body: 2.5, folds: 2.8 }, cotton: { weight: 0.15, body: 3, folds: 2.8 },
  denim: { weight: 0.36, body: 9, folds: 2.2 }, viscose: { weight: 0.13, body: 0.7, folds: 4 },
}

export const skirtInput = (d: SkirtDraft): DrapeInput => {
  const c = CLOTH[d.options.cloth]
  return {
    shell: d.shell, seams: d.seams, nape: 22, armholeDepth: 0, hemDepth: d.options.hemDepth, stretch: d.options.stretch,
    bandSoft: d.options.closing === 'elastic' ? 0.6 : 1.5, weight: c.weight, body: c.body, roll: 0, stand: false, collar: null,
    skirt: { wrap: d.wrap, folds: c.folds, loose: !isPanel(d.options.shape) },
  }
}
