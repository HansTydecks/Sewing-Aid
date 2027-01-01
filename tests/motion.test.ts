import { it, expect, vi } from 'vitest'
import { Motion } from '../src/ui/motion'
import { cupEstimate, cups } from '../src/body/measurements'
import { readPeople } from '../src/app/store'

it('uses actual underbust for EU estimates and rejects out-of-range busts', () => {
  expect(cupEstimate(800, cups.find((c) => c.letter === 'G')!.difference)).toBe(1050)
  expect(cupEstimate(1450, 300)).toBeNull()
  expect(cupEstimate(520, 130)).toBeNull()
})
it('restores valid contours and drops impossible adjustments', () => {
  const p = {
    id: 'a',
    name: '',
    figure: 'female',
    required: { height: 1680, chest: 1050, waist: 760, hip: 1000 },
    measured: { underbust: 800 },
    fullness: 1,
    breadth: -1,
    spacing: 20,
  }
  expect(readPeople([p])[0]).toMatchObject(p)
  expect(readPeople([{ ...p, spacing: 35 }])[0].spacing).toBeUndefined()
})
it('freezes motion on pause and lets the hem settle after returning to rest', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  const m = new Motion()
  try {
    m.pose = 'flow'
    for (let i = 0; i < 80; i++) expect(m.advance(i * 16)).toBe(true)
    m.pose = 'pause'
    expect(m.advance(1300)).toBe(false)
    m.pose = 'measure'
    expect(m.advance(1320)).toBe(true)
    for (let i = 84; i < 400; i++) m.advance(i * 16)
    expect(m.advance(6400)).toBe(false)
  } finally {
    m.dispose()
    vi.unstubAllGlobals()
  }
})
