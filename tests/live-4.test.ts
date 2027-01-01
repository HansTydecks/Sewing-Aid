import { expect, it } from 'vitest'
import { live } from './live'

it('swings out when she turns and hangs down again', () => {
  const { cloth, run } = live('Circle skirt')
  const wide = () => { let r = 0; for (let i = 0; i < cloth.n; i++) r = Math.max(r, Math.hypot(cloth.x[i * 3], cloth.x[i * 3 + 2])); return r }
  const still = wide()
  let most = 0
  run('turn', 3, () => { most = Math.max(most, wide()) })
  expect(most).toBeGreaterThan(still * 1.15)
  run('measure', 5)
  expect(wide()).toBeLessThan(most)
}, 120000)

it('folds a soft fabric more than a stiff one', () => {
  // How far neighbouring points face different ways, on average.
  const bent = (k: number) => {
    const { cloth, run } = live('T-shirt', 'female', {}, k)
    run('twist', 4)
    const N = cloth.refresh(), T = cloth.garment.sim![0].tris
    let s = 0
    for (let t = 0; t < T.length; t++) { const a = T[t] * 3, b = T[t - (t % 3) + ((t + 1) % 3)] * 3; s += 1 - (N[a] * N[b] + N[a + 1] * N[b + 1] + N[a + 2] * N[b + 2]) }
    return s / T.length
  }
  expect(bent(0.36)).toBeGreaterThan(bent(8) * 1.15)
}, 120000)
