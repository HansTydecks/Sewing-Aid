import { it } from 'vitest'
import { CATALOGUE } from '../src/garments/catalogue'
import { checkSkirt, WOMAN } from './drape'

const names = CATALOGUE.flatMap((c) => c.items).filter((e) => e.base === 'skirt').map((e) => e.en)
// Two files share the work, so that they can run side by side.
it.each(names.filter((_, i) => i % 2 === 1))('%s', (g) => { checkSkirt([g, ...WOMAN]) }, 60000)
