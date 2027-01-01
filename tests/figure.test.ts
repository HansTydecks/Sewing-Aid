import { it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { measurementsOf, hairstyles, type Person } from '../src/body/measurements'
import { solveBody } from '../src/body/solve'
import { bodyData } from './load'
import { attachment } from '../src/ui/appearance'
import { draftTshirt, DEFAULTS } from '../src/garments/tshirt'
import { entryOf } from '../src/garments/catalogue'
import { drapeInput } from '../src/garments/tshirt/drapeInput'
import { drape } from '../src/drape/drape'
import { bustFit, fitCue } from '../src/drape/bust'
const d = bodyData()
const person: Person = {
  id: 'p',
  name: 'Test',
  figure: 'female',
  required: { height: 1680, chest: 1040, waist: 760, hip: 1000 },
  measured: { underbust: 800, highBust: 895 },
}
it('changes bust projection and height while preserving rib and full-bust measurements', () => {
  const results = [-1, 0, 1].map((projection) => {
    const b = solveBody(d, measurementsOf({ ...person, projection, lift: 20 * projection }))
    expect(Math.abs(b.measured.chest - 1040)).toBeLessThan(5)
    expect(Math.abs(b.measured.underbust - 800)).toBeLessThan(5)
    const front = Math.max(...b.positions.filter((_, i) => i % 3 === 2 && Math.abs(b.positions[i - 1] - b.levels.chest) < 30))
    return { y: b.levels.chest, front }
  })
  expect(results[2].y - results[0].y).toBeGreaterThan(30)
  expect(results[2].front - results[0].front).toBeGreaterThan(10)
})
it('binds hairstyles and facial features to both body meshes', () => {
  for (const name of [...hairstyles.filter((x) => x !== 'none'), 'high-poly', 'eyebrow001', 'eyelashes01']) {
    const b = readFileSync('public/appearance/' + name + '.bin')
    for (const { base } of Object.values(d.figures)) {
      const geo = attachment(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, base)
      expect(geo.attributes.uv.count).toBe(geo.attributes.position.count)
      expect(geo.attributes.position.array.every(Number.isFinite)).toBe(true)
      geo.computeBoundingBox()
      const {min,max}=geo.boundingBox!
      // Long hair runs down the back, but its roots must stay on the head.
      expect(max.y).toBeGreaterThan(.60)
      const length=name==='long01'?.82:name==='braid01'?.65:.52
      expect(max.y-min.y).toBeLessThan(length)
      if(name!=='long01' && name!=='braid01')expect(min.y).toBeGreaterThan(.25)
      geo.dispose()
    }
  }
})
it('samples a draped summer dress on a projected bust', () => {
  const m = measurementsOf({ ...person, projection: 1 })
  const b = solveBody(d, m)
  const dress = entryOf('Summer dress')
  if (dress.base !== 'tshirt') throw new Error('Expected a jersey dress')
  const draft = draftTshirt(m, { ...DEFAULTS, ...dress.preset })
  const cloth = drape(drapeInput(draft), d, b)
  const fit = bustFit(cloth, b.levels.chest, m.chest)
  expect(fit).toBeTruthy()
  expect(fit!.stretch).toBeLessThan(50)
  expect(fit!.gap).toBeLessThan(80)
  expect(Math.min(...cloth.gap)).toBeGreaterThan(-0.003)
}, 120000)

it('distinguishes local pulling from general looseness', () => {
  const pull = { stretch: 14, gap: 6 }
  expect(fitCue(pull, { gap: 34 }, 30)).toBe('local')
  expect(fitCue(pull, null, 30)).toBe('pull')
  expect(fitCue({ stretch: 2, gap: 32 }, { gap: 24 }, 30)).toBe('room')
})
it('reshapes a full bust without changing the target tape measurements', () => {
  const pair = [-1,1].map(k=>solveBody(d,measurementsOf({...person,spacing:k*25,breadth:k,fullness:k})))
  for(const b of pair){
    expect(Math.abs(b.measured.chest-1040)).toBeLessThan(6)
    expect(Math.abs(b.measured.underbust-800)).toBeLessThan(10)
  }
  expect(pair[0].positions.some((v,i)=>Math.abs(v-pair[1].positions[i])>15)).toBe(true)
})
