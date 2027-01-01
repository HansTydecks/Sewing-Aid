import { toSvg, type Picture } from '../draw/prims'
import { measurementsOf } from '../body/measurements'
import { BASES } from './index'
import type { Entry } from './catalogue'
import { draftKit } from './kit/draft'
import { flatPicture } from './kit/guide'
import { draftLingerie, isStyle } from './lingerie/draft'
import { flat } from './lingerie/guide'
import { draftSkirt } from './skirt/draft'
import { skirtPictures } from './skirt/pictures'
import { draftTshirt } from './tshirt'
import { pictures } from './tshirt/pictures'

const m = measurementsOf({ id: '', name: '', figure: 'female', required: { height: 1680, chest: 920, waist: 760, hip: 1000 }, measured: {} })

/** The finished garment in an average size, as the instructions show it in their last step. */
export function pictureOf(e: Entry): Picture | undefined {
  if (e.base === 'kit') return flatPicture(draftKit(m, { ...BASES.kit.defaults, ...e.preset }, 140).flat)
  if (e.base === 'skirt') return skirtPictures.done(draftSkirt(m, { ...BASES.skirt.defaults, ...e.preset }, 1400))
  return isStyle(e.en) ? flat(draftLingerie(m, e.en)) : pictures.done(draftTshirt(m, { ...BASES.tshirt.defaults, ...e.preset }))
}

const drawn = new Map<string, string>()
/** A small drawing for the catalogue. Every garment is drafted only once. */
export function thumbOf(e: Entry): string {
  const hit = drawn.get(e.en)
  if (hit !== undefined) return hit
  let svg = ''
  try {
    const p = pictureOf(e)
    // Thin lines vanish at this size.
    if (p) svg = `<svg viewBox="0 0 ${p.w} ${p.h}" aria-hidden="true">${toSvg(p.prims.map((q) => (q.k === 'line' && q.stroke !== 'sew' ? { ...q, w: Math.max(q.w ?? 0.3, Math.max(p.w, p.h) / 110) } : q)))}</svg>`
  } catch (err) { console.error(e.en, err) }
  drawn.set(e.en, svg)
  return svg
}
