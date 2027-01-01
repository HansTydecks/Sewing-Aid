import { describe, it } from 'vitest'
import { checkDrape, type Case } from './drape'

const cases: Case[] = [
  ['woman, regular crew', 'female', 1680, 920, 760, 1000, {}],
  ['woman, close V-neck', 'female', 1620, 860, 700, 940, { fit: 'close', neckline: 'v', waistShape: 1 }],
]

describe('draping', () => {
  it.each(cases)('%s', (...c) => checkDrape(c as Case))
})
