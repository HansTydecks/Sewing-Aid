import { it } from 'vitest'
import { checkMoves } from './live'

it('moves a blazer', () => checkMoves('Blazer'), 240000)
it('moves a kimono', () => checkMoves('Kimono'), 240000)
