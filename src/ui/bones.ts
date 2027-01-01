import * as T from 'three'
import type { BodyData } from '../body/mesh'
import type { Body } from '../body/solve'
import { worn } from '../body/worn'
import { joints, type Rig } from '../body/rig'
import { Mover, Player } from '../body/moves'

const COUNT = 52
/** One skeleton for everything that moves with the body. Its matrices come ready-made. */
class Ready extends T.Skeleton {
  next: Float32Array | null = null
  override update() { if (this.next) { this.boneMatrices!.set(this.next); this.next = null; if (this.boneTexture) this.boneTexture.needsUpdate = true } }
}

export class Bones {
  readonly skeleton: Ready = new Ready(Array.from({ length: COUNT }, () => new T.Bone()), Array.from({ length: COUNT }, () => new T.Matrix4()))
  player: Player | null = null
  set(M: Float32Array) { this.skeleton.next = M }
  bind(rig: Rig, b: Body) {
    const old = this.player
    this.player = new Player(new Mover(rig, joints(rig, b.positions)))
    if (old) this.player.go(old.move)
  }
}
export const bodyOf = (d: BodyData, b: Body) => Float32Array.from(worn(d, b).subarray(0, d.vertices * 3), (v) => v / 1000)

/** A mesh that bends with the skeleton. */
export function skinned(g: T.BufferGeometry, m: T.Material | T.Material[], b: Bones) {
  const mesh = new T.SkinnedMesh(g, m)
  mesh.bind(b.skeleton, new T.Matrix4())
  mesh.frustumCulled = false
  return mesh
}

/** Keeps the four strongest of several bone weights and writes them as bytes. */
export function strongest(list: [number, number][], index: Uint8Array, weight: Uint8Array, i: number) {
  const sum = new Map<number, number>()
  for (const [b, w] of list) if (w > 0) sum.set(b, (sum.get(b) ?? 0) + w)
  const top = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4), all = top.reduce((s, [, w]) => s + w, 0)
  let left = 255
  top.forEach(([b, w], k) => { const q = Math.min(left, Math.round((w / all) * 255)); index[i * 4 + k] = b; weight[i * 4 + k] = q; left -= q })
  weight[i * 4] += left
}
