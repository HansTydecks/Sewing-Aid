import { describe, expect, it } from 'vitest'
import { checkDrape, type Case, run } from './drape'

const cases: Case[] = [
  ['plus-size woman, polo', 'female', 1650, 1240, 1120, 1300, { collar: true }],
]

describe('draping', () => {
  it.each(cases)('%s', (...c) => checkDrape(c as Case))

  it('a tighter shirt shows more stretch at the chest', () => {
    const at = (fit: 'close' | 'loose') => {
      const { r } = run(['', 'female', 1680, 920, 760, 1000, { fit }])
      const p = r.panels.find((x) => x.name === 'front')!
      let s = 0, n = 0
      for (let i = p.start; i < p.start + p.count; i++) if (r.uv[i * 2 + 1] > 230 && r.uv[i * 2 + 1] < 300) { s += r.strain[i]; n++ }
      return s / n
    }
    expect(at('close')).toBeGreaterThan(at('loose') + 0.02)
  })
})
