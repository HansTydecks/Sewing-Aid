import { describe, it } from 'vitest'
import { checkDrape, type Case } from './drape'

const cases: Case[] = [
  ['man, loose with long sleeves', 'male', 1800, 1000, 880, 1000, { fit: 'loose', sleeve: 'long' }],
  ['plus-size man, scoop', 'male', 1780, 1260, 1240, 1220, { neckline: 'scoop' }],
]

describe('draping', () => {
  it.each(cases)('%s', (...c) => checkDrape(c as Case))
})
