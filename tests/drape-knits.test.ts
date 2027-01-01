import { describe, it } from 'vitest'
import { entryOf } from '../src/garments/catalogue'
import { checkDrape, type Case } from './drape'

const on = (garment: string, figure: 'female' | 'male', ...size: [number, number, number, number]): Case => [`${garment}, ${figure}`, figure, ...size, entryOf(garment).preset as Case[6]]
const cases: Case[] = [
  on('Tank top', 'female', 1650, 1240, 1120, 1300), on('Turtleneck', 'female', 1680, 920, 760, 1000),
  on('Sweatshirt', 'male', 1800, 1000, 880, 1000), on('Maxi dress', 'female', 1680, 920, 760, 1000),
]

describe('draping other knit garments', () => {
  it.each(cases)('%s', (...c) => checkDrape(c as Case))
})
