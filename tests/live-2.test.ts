import { it } from 'vitest'
import { checkMoves } from './live'

it('moves a wrap dress', () => checkMoves('Wrap dress'), 240000)
it('moves a circle skirt', () => checkMoves('Circle skirt'), 240000)
