import { it } from 'vitest'
import { checkMoves } from './live'

it('moves a T-shirt', () => checkMoves('T-shirt'), 240000)
it('moves jeans on a man', () => checkMoves('Jeans', 'male'), 240000)
