import { it } from 'vitest'
import { checkSkirt, FULLER, MAN, type SkirtCase } from './drape'

const cases: SkirtCase[] = [
  ...['Pencil skirt', 'Circle skirt', 'Denim skirt', 'Tiered skirt'].map((g): SkirtCase => [g, ...MAN]),
  ...['Pencil skirt', 'Half-circle skirt', 'Denim skirt', 'Ruffled skirt', 'Maxi skirt'].map((g): SkirtCase => [g, ...FULLER]),
]
it.each(cases)('%s, %s', (...c) => { checkSkirt(c) }, 60000)
