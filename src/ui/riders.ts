import * as T from 'three'
import { basis } from '../drape/shown'
import { Surface } from '../drape/near'
import type { BodyData } from '../body/mesh'
import type { Rig } from '../body/rig'
import type { Part } from './sheets'

export interface Ground { positions: Float32Array; normals: Float32Array; triangles: ArrayLike<number> }
type Spot = { t: number; u: number; v: number }

/** Everything that is laid on the garment or on the figure: it keeps its place there while both move. */
export class Riders {
  private soft: { at: T.BufferAttribute; nor: T.BufferAttribute; cloth: Uint32Array; spots: Spot[]; off: Float32Array; skin: Uint32Array; index: Uint8Array; weight: Float32Array; p0: Float32Array; n0: Float32Array }[] = []
  private firm: { o: T.Object3D; s: Spot | null; rel: T.Matrix4; was: T.Matrix4; bone: Uint8Array; w: Float32Array }[] = []
  private bodyFace: Surface; private clothFace: Surface | null

  constructor(group: T.Object3D, skip: T.Object3D[], private cloth: Ground | null, d: BodyData, body: Float32Array, private rig: Rig) {
    this.bodyFace = new Surface(body, d.triangles, 0.04)
    this.clothFace = cloth && cloth.triangles.length ? new Surface(cloth.positions, cloth.triangles, 0.03) : null
    for (const o of group.children) {
      if (skip.includes(o) || !(o instanceof T.Mesh)) continue
      o.frustumCulled = false
      o.updateMatrix()
      if (o.matrix.equals(new T.Matrix4())) this.sheet(o, d); else this.piece(o, d)
    }
  }

  private weights(d: BodyData, x: number, y: number, z: number, index: Uint8Array, weight: Float32Array, i: number) {
    const f = this.bodyFace.find(x, y, z, 0.6), sum = new Map<number, number>()
    if (f) [1 - f.u - f.v, f.u, f.v].forEach((w, c) => { const q = d.triangles[f.t + c] * 4; for (let k = 0; k < 4; k++) if (this.rig.weight[q + k]) sum.set(this.rig.index[q + k], (sum.get(this.rig.index[q + k]) ?? 0) + (w * this.rig.weight[q + k]) / 255) })
    else sum.set(0, 1)
    const top = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4), all = top.reduce((s, q) => s + q[1], 0) || 1
    top.forEach(([b, w], k) => { index[i * 4 + k] = b; weight[i * 4 + k] = w / all })
  }

  private sheet(o: T.Mesh, d: BodyData) {
    const g = o.geometry, at = g.getAttribute('position') as T.BufferAttribute, nor = g.getAttribute('normal') as T.BufferAttribute, n = at.count, P = (at.array as Float32Array).slice(), N = (nor.array as Float32Array).slice()
    // Sheets say which of them lie on the body; each of the others goes as a whole to what most of it lies on.
    const parts = (o.userData.parts as Part[] | undefined) ?? [{ from: 0, to: n, on: 'cloth' as const }], cloth: number[] = [], spots: Spot[] = [], off: number[] = [], skin: number[] = []
    for (const p of parts) {
      const mid = [0, 1, 2].map((c) => { let s = 0; for (let i = p.from; i < p.to; i++) s += P[i * 3 + c]; return s / (p.to - p.from) }), one = p.on === 'stiff' ? this.clothFace?.find(mid[0], mid[1], mid[2], 0.08) ?? null : null
      const found = Array.from({ length: p.to - p.from }, (_, k) => { const i = (p.from + k) * 3; return one ? { ...one, d: 0 } : p.on !== 'cloth' || !this.clothFace ? null : this.clothFace.find(P[i], P[i + 1], P[i + 2], 0.06) })
      const on = found.filter((f) => f && f.d < 0.03).length > found.length * 0.5
      found.forEach((f, k) => {
        const i = p.from + k
        const g = on && !f ? this.clothFace!.find(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], 0.4) : f
        if (!on || !g) { skin.push(i); return }
        const B = basis(this.cloth!.positions, this.cloth!.normals, this.cloth!.triangles, g.t, g.u, g.v)
        cloth.push(i); spots.push(g)
        for (let c = 0; c < 3; c++) off.push((P[i * 3] - B[9]) * B[c * 3] + (P[i * 3 + 1] - B[10]) * B[c * 3 + 1] + (P[i * 3 + 2] - B[11]) * B[c * 3 + 2])
        for (let c = 0; c < 3; c++) off.push(N[i * 3] * B[c * 3] + N[i * 3 + 1] * B[c * 3 + 1] + N[i * 3 + 2] * B[c * 3 + 2])
      })
    }
    const index = new Uint8Array(skin.length * 4), weight = new Float32Array(skin.length * 4)
    skin.forEach((i, k) => this.weights(d, P[i * 3], P[i * 3 + 1], P[i * 3 + 2], index, weight, k))
    this.soft.push({ at, nor, cloth: Uint32Array.from(cloth), spots, off: Float32Array.from(off), skin: Uint32Array.from(skin), index, weight, p0: P, n0: N })
  }

  private piece(o: T.Mesh, d: BodyData) {
    const p = o.position, f = this.clothFace?.find(p.x, p.y, p.z, 0.05) ?? null, bone = new Uint8Array(4), w = new Float32Array(4), was = o.matrix.clone()
    this.weights(d, p.x, p.y, p.z, bone, w, 0)
    o.matrixAutoUpdate = false
    this.firm.push({ o, s: f, was, rel: f ? frame(this.cloth!, f).invert().multiply(was) : was, bone, w })
  }

  move(cloth: Ground | null, M: Float32Array) {
    for (const s of this.soft) {
      const P = s.at.array as Float32Array, N = s.nor.array as Float32Array
      if (cloth) for (let k = 0, q = 0; k < s.cloth.length; k++, q += 6) {
        const i = s.cloth[k] * 3, f = s.spots[k], B = basis(cloth.positions, cloth.normals, cloth.triangles, f.t, f.u, f.v), o = s.off
        for (let c = 0; c < 3; c++) { P[i + c] = B[9 + c] + B[c] * o[q] + B[3 + c] * o[q + 1] + B[6 + c] * o[q + 2]; N[i + c] = B[c] * o[q + 3] + B[3 + c] * o[q + 4] + B[6 + c] * o[q + 5] }
      }
      for (let k = 0; k < s.skin.length; k++) {
        const i = s.skin[k] * 3, x = s.p0[i], y = s.p0[i + 1], z = s.p0[i + 2], a = s.n0[i], b = s.n0[i + 1], c = s.n0[i + 2]
        let X = 0, Y = 0, Z = 0, A = 0, B = 0, C = 0
        for (let j = k * 4; j < k * 4 + 4; j++) {
          const w = s.weight[j], m = s.index[j] * 16
          if (!w) continue
          X += w * (M[m] * x + M[m + 4] * y + M[m + 8] * z + M[m + 12]); Y += w * (M[m + 1] * x + M[m + 5] * y + M[m + 9] * z + M[m + 13]); Z += w * (M[m + 2] * x + M[m + 6] * y + M[m + 10] * z + M[m + 14])
          A += w * (M[m] * a + M[m + 4] * b + M[m + 8] * c); B += w * (M[m + 1] * a + M[m + 5] * b + M[m + 9] * c); C += w * (M[m + 2] * a + M[m + 6] * b + M[m + 10] * c)
        }
        P[i] = X; P[i + 1] = Y; P[i + 2] = Z; N[i] = A; N[i + 1] = B; N[i + 2] = C
      }
      s.at.needsUpdate = s.nor.needsUpdate = true
    }
    for (const r of this.firm) {
      if (r.s && cloth) r.o.matrix.multiplyMatrices(frame(cloth, r.s), r.rel)
      else if (!r.s) { const e = new Float32Array(16); for (let k = 0; k < 4; k++) for (let c = 0; c < 16; c++) e[c] += r.w[k] * M[r.bone[k] * 16 + c]; r.o.matrix.fromArray(e).multiply(r.was) }
      r.o.matrixWorldNeedsUpdate = true
    }
  }
}
const frame = (g: Ground, s: Spot) => { const B = basis(g.positions, g.normals, g.triangles, s.t, s.u, s.v); return new T.Matrix4().set(B[0], B[3], B[6], B[9], B[1], B[4], B[7], B[10], B[2], B[5], B[8], B[11], 0, 0, 0, 1) }
