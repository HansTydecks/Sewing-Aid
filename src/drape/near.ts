/** Where the last search of spot() ended: weights of the second and third corner. */
export let U = 0, V = 0
/** Squared distance to a triangle (corners at a, b, c of p); leaves the closest place in U and V. */
export function spot(p: Float32Array, a: number, b: number, c: number, x: number, y: number, z: number): number {
  const ax = p[a], ay = p[a + 1], az = p[a + 2], ux = p[b] - ax, uy = p[b + 1] - ay, uz = p[b + 2] - az, vx = p[c] - ax, vy = p[c + 1] - ay, vz = p[c + 2] - az, wx = x - ax, wy = y - ay, wz = z - az
  const uu = ux * ux + uy * uy + uz * uz, uv = ux * vx + uy * vy + uz * vz, vv = vx * vx + vy * vy + vz * vz, wu = wx * ux + wy * uy + wz * uz, wv = wx * vx + wy * vy + wz * vz, det = uu * vv - uv * uv || 1e-20
  let s = (vv * wu - uv * wv) / det, t = (uu * wv - uv * wu) / det
  if (s < 0 || t < 0 || s + t > 1) {
    // Outside: the best of the three sides.
    const s1 = Math.max(0, Math.min(1, wu / (uu || 1e-20))), t2 = Math.max(0, Math.min(1, wv / (vv || 1e-20))), ex = vx - ux, ey = vy - uy, ez = vz - uz, r = Math.max(0, Math.min(1, ((wx - ux) * ex + (wy - uy) * ey + (wz - uz) * ez) / (ex * ex + ey * ey + ez * ez || 1e-20)))
    const d1 = (wx - ux * s1) ** 2 + (wy - uy * s1) ** 2 + (wz - uz * s1) ** 2, d2 = (wx - vx * t2) ** 2 + (wy - vy * t2) ** 2 + (wz - vz * t2) ** 2, q = 1 - r
    const d3 = (wx - ux * q - vx * r) ** 2 + (wy - uy * q - vy * r) ** 2 + (wz - uz * q - vz * r) ** 2
    if (d1 <= d2 && d1 <= d3) { U = s1; V = 0; return d1 }
    if (d2 <= d3) { U = 0; V = t2; return d2 }
    U = q; V = r; return d3
  }
  U = s; V = t
  return (wx - ux * s - vx * t) ** 2 + (wy - uy * s - vy * t) ** 2 + (wz - uz * s - vz * t) ** 2
}

/** Finds the closest place on a surface that stays as it is. Metres. */
export class Surface {
  private cells = new Map<number, number[]>()
  constructor(readonly p: Float32Array, readonly tris: ArrayLike<number>, private cell = 0.03, skip?: (corner: number) => boolean) {
    for (let t = 0; t < tris.length; t += 3) {
      const [a, b, c] = [tris[t], tris[t + 1], tris[t + 2]]
      if (skip?.(a)) continue
      const lo = [0, 1, 2].map((k) => Math.floor(Math.min(p[a * 3 + k], p[b * 3 + k], p[c * 3 + k]) / cell)), hi = [0, 1, 2].map((k) => Math.floor(Math.max(p[a * 3 + k], p[b * 3 + k], p[c * 3 + k]) / cell))
      for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = id(x, y, z), l = this.cells.get(k); if (l) l.push(t); else this.cells.set(k, [t]) }
    }
  }
  /** First corner of the closest triangle, weights and distance; null further away than reach. */
  find(x: number, y: number, z: number, reach: number): { t: number; u: number; v: number; d: number } | null {
    const c = this.cell, X = Math.floor(x / c), Y = Math.floor(y / c), Z = Math.floor(z / c), most = Math.ceil(reach / c), best = { t: -1, u: 0, v: 0, d: reach * reach }
    for (let r = 0; r <= most; r++) {
      // Nothing further out can be closer than what was found.
      if (r > 1 && best.t >= 0 && (r - 1) * c > Math.sqrt(best.d)) break
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k += Math.abs(i) === r || Math.abs(j) === r ? 1 : 2 * r || 1) {
        const l = this.cells.get(id(X + i, Y + j, Z + k))
        if (l) for (const t of l) { const d = spot(this.p, this.tris[t] * 3, this.tris[t + 1] * 3, this.tris[t + 2] * 3, x, y, z); if (d < best.d) { best.t = t; best.u = U; best.v = V; best.d = d } }
      }
    }
    return best.t < 0 ? null : { ...best, d: Math.sqrt(best.d) }
  }
}
const id = (x: number, y: number, z: number) => (x + 512) * 1048576 + (y + 512) * 1024 + z + 512
