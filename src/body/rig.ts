import type { Figure } from './measurements'
import type { BodyData } from './mesh'

/** Skeleton of the figure. Joint centres are fixed mixes of skin points, so they follow every set of measurements. */
export interface Rig {
  bones: string[]
  parent: number[]
  per: number
  ids: Uint16Array
  mix: Float32Array
  /** Four bones and weights (of 255) per skin point. */
  index: Uint8Array
  weight: Uint8Array
  /** Small changes of the face in mm, only for the picture. */
  faces: Record<Figure, { index: Uint16Array; delta: Float32Array }>
}

export function decodeRig(buf: ArrayBuffer, vertices: number): Rig {
  const size = new Uint32Array(buf, 0, 1)[0], meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, size))) as { bones: string[]; parent: number[]; per: number; faces: [number, number] }
  let at = 4 + size
  const take = (bytes: number) => { const o = at; at += (bytes + 3) & ~3; return o }
  const n = meta.bones.length * meta.per
  const ids = new Uint16Array(buf, take(n * 2), n), mix = new Float32Array(buf, take(n * 4), n)
  const index = new Uint8Array(buf, take(vertices * 4), vertices * 4), weight = new Uint8Array(buf, take(vertices * 4), vertices * 4)
  const face = (c: number) => ({ index: new Uint16Array(buf, take(c * 2), c), delta: Float32Array.from(new Int16Array(buf, take(c * 6), c * 3), (v) => v / 100) })
  return { bones: meta.bones, parent: meta.parent, per: meta.per, ids, mix, index, weight, faces: { female: face(meta.faces[0]), male: face(meta.faces[1]) } }
}

let loading: Promise<Rig> | null = null
export const loadRig = (base: string, d: BodyData) => (loading ??= fetch(base + 'rig.bin').then((r) => { if (!r.ok) throw Error('rig'); return r.arrayBuffer() }).then((b) => decodeRig(b, d.vertices)))

/** Joint centres of this body, in metres. */
export function joints(rig: Rig, positions: Float32Array): Float32Array {
  const out = new Float32Array(rig.bones.length * 3)
  for (let b = 0; b < rig.bones.length; b++) for (let i = b * rig.per; i < (b + 1) * rig.per; i++)
    for (let k = 0; k < 3; k++) out[b * 3 + k] += (rig.mix[i] * positions[rig.ids[i] * 3 + k]) / 1000
  return out
}

export type Quat = [number, number, number, number]
export type V3 = [number, number, number]
export const turn = (axis: V3, angle: number): Quat => { const l = Math.hypot(...axis) || 1, s = Math.sin(angle / 2) / l; return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)] }
/** First b, then a. */
export const mul = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
]

/**
 * Skin matrices (column by column) from one rotation per bone. Rotations are given in the axes of the measuring pose,
 * so no rotation anywhere means the measuring pose itself.
 */
export function skinMatrices(rig: Rig, J: Float32Array, R: (Quat | undefined)[], root: V3, yaw: number, out = new Float32Array(rig.bones.length * 16)) {
  const c = Math.cos(yaw), s = Math.sin(yaw), base = [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, root[0], root[1], root[2], 1], world: number[][] = []
  for (let b = 0; b < rig.bones.length; b++) {
    const P = rig.parent[b] < 0 ? base : world[rig.parent[b]], q = R[b] ?? [0, 0, 0, 1], [x, y, z, w] = q, j = b * 3
    const r = [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)]
    // Turning about the joint: p -> r (p - j) + j, carried along by the parent.
    const t = [0, 1, 2].map((k) => J[j + k] - (r[k] * J[j] + r[3 + k] * J[j + 1] + r[6 + k] * J[j + 2])), M = new Array(16).fill(0)
    for (let col = 0; col < 4; col++) {
      const v = col < 3 ? [r[col * 3], r[col * 3 + 1], r[col * 3 + 2], 0] : [t[0], t[1], t[2], 1]
      for (let k = 0; k < 4; k++) M[col * 4 + k] = P[k] * v[0] + P[4 + k] * v[1] + P[8 + k] * v[2] + P[12 + k] * v[3]
    }
    world[b] = M
    out.set(M, b * 16)
  }
  return out
}

/** Moves skin points (metres) with their bones. */
export function skin(rig: Rig, M: Float32Array, rest: Float32Array, n: number, out: Float32Array, directions = false): Float32Array {
  const { index, weight } = rig, w3 = directions ? 0 : 1
  for (let i = 0; i < n; i++) {
    const x = rest[i * 3], y = rest[i * 3 + 1], z = rest[i * 3 + 2]
    let X = 0, Y = 0, Z = 0
    for (let k = i * 4; k < i * 4 + 4; k++) {
      const w = weight[k] / 255
      if (!w) break
      const m = index[k] * 16
      X += w * (M[m] * x + M[m + 4] * y + M[m + 8] * z + M[m + 12] * w3)
      Y += w * (M[m + 1] * x + M[m + 5] * y + M[m + 9] * z + M[m + 13] * w3)
      Z += w * (M[m + 2] * x + M[m + 6] * y + M[m + 10] * z + M[m + 14] * w3)
    }
    out[i * 3] = X; out[i * 3 + 1] = Y; out[i * 3 + 2] = Z
  }
  return out
}
