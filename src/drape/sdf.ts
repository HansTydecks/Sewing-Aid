/**
 * Signed distance to the body on a regular grid (metres, negative inside).
 * Exact near the skin, approximate further away, which is all that cloth contact needs.
 */
export class BodyField {
  readonly data: Float32Array
  readonly nx: number; readonly ny: number; readonly nz: number

  constructor(readonly min: [number, number, number], max: [number, number, number], readonly cell: number) {
    this.nx = Math.ceil((max[0] - min[0]) / cell) + 1
    this.ny = Math.ceil((max[1] - min[1]) / cell) + 1
    this.nz = Math.ceil((max[2] - min[2]) / cell) + 1
    this.data = new Float32Array(this.nx * this.ny * this.nz).fill(1e3)
  }

  static build(pos: Float32Array, tris: Uint16Array, vertices: number, yMin: number, cell = 0.009, yMax = Infinity, skip?: Uint8Array): BodyField {
    let x1 = 0, y1 = 0, z0 = 0, z1 = 0
    for (let i = 0; i < vertices; i++) {
      if (pos[i * 3 + 1] < yMin || pos[i * 3 + 1] > yMax || skip?.[i]) continue
      x1 = Math.max(x1, Math.abs(pos[i * 3])); y1 = Math.max(y1, pos[i * 3 + 1])
      z0 = Math.min(z0, pos[i * 3 + 2]); z1 = Math.max(z1, pos[i * 3 + 2])
    }
    const pad = 0.06
    const f = new BodyField([-x1 - pad, yMin - pad, z0 - pad], [x1 + pad, y1 + pad, z1 + pad], cell)
    f.stamp(pos, tris, vertexNormals(pos, tris, vertices))
    f.fill()
    return f
  }

  /** Writes exact distances into all cells close to each triangle. */
  private stamp(p: Float32Array, tris: Uint16Array, nrm: Float32Array) {
    const { nx, ny, nz, cell, min, data } = this, band = cell * 2.2
    const out = [0, 0, 0, 0, 0, 0]
    for (let t = 0; t < tris.length; t += 3) {
      const a = tris[t] * 3, b = tris[t + 1] * 3, c = tris[t + 2] * 3
      const lo = (k: number) => Math.max(0, Math.ceil((Math.min(p[a + k], p[b + k], p[c + k]) - band - min[k]) / cell))
      const hi = (k: number, n: number) => Math.min(n - 1, Math.floor((Math.max(p[a + k], p[b + k], p[c + k]) + band - min[k]) / cell))
      const j1 = hi(1, ny)
      if (j1 < 0) continue
      const i0 = lo(0), i1 = hi(0, nx), j0 = lo(1), k0 = lo(2), k1 = hi(2, nz)
      for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
        const x = min[0] + i * cell, y = min[1] + j * cell, z = min[2] + k * cell
        closest(p, a, b, c, x, y, z, out)
        const dx = x - out[0], dy = y - out[1], dz = z - out[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz)
        const id = (j * nz + k) * nx + i
        if (d < Math.abs(data[id])) {
          const u = out[3], v = out[4], w = out[5]
          const s = dx * (u * nrm[a] + v * nrm[b] + w * nrm[c]) + dy * (u * nrm[a + 1] + v * nrm[b + 1] + w * nrm[c + 1]) + dz * (u * nrm[a + 2] + v * nrm[b + 2] + w * nrm[c + 2])
          data[id] = s < 0 ? -d : d
        }
      }
    }
  }

  /** Spreads distances to the remaining cells: outside is what the corner can reach, everything else is inside. */
  private fill() {
    const { nx, ny, nz, data, cell } = this, n = data.length, state = new Uint8Array(n), stack = [0]
    const far = 999
    state[0] = 1
    while (stack.length) {
      const id = stack.pop()!, i = id % nx, k = Math.floor(id / nx) % nz, j = Math.floor(id / (nx * nz))
      const go = (q: number) => { if (!state[q] && data[q] > far) { state[q] = 1; stack.push(q) } }
      if (i > 0) go(id - 1); if (i < nx - 1) go(id + 1)
      if (k > 0) go(id - nx); if (k < nz - 1) go(id + nx)
      if (j > 0) go(id - nx * nz); if (j < ny - 1) go(id + nx * nz)
    }
    const known = new Uint8Array(n)
    for (let q = 0; q < n; q++) { known[q] = data[q] > far ? 0 : 1; if (!known[q] && !state[q]) data[q] = -1e3 }
    const steps = [1, nx, nx * nz]
    for (let pass = 0; pass < 2; pass++) for (const dir of [1, -1]) for (let m = 0; m < n; m++) {
      const q = dir > 0 ? m : n - 1 - m
      if (known[q]) continue
      const s = data[q] < 0 ? -1 : 1
      let best = Math.abs(data[q])
      for (const st of steps) for (const r of [q - st, q + st]) if (r >= 0 && r < n && data[r] * s > 0) best = Math.min(best, Math.abs(data[r]) + cell)
      data[q] = s * best
    }
  }

  /** Distance at a point; grad receives the outward direction (not normalised). Outside the grid everything is free. */
  sample(x: number, y: number, z: number, grad?: Float64Array): number {
    const { nx, ny, nz, cell, min, data } = this
    const fx = (x - min[0]) / cell, fy = (y - min[1]) / cell, fz = (z - min[2]) / cell
    const i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz)
    if (i < 0 || j < 0 || k < 0 || i >= nx - 1 || j >= ny - 1 || k >= nz - 1) return 1
    const u = fx - i, v = fy - j, w = fz - k, o = (j * nz + k) * nx + i, J = nx * nz
    const a = data[o], b = data[o + 1], c = data[o + nx], d = data[o + nx + 1]
    const e = data[o + J], f = data[o + J + 1], g = data[o + J + nx], h = data[o + J + nx + 1]
    const ab = a + (b - a) * u, cd = c + (d - c) * u, ef = e + (f - e) * u, gh = g + (h - g) * u
    const lo = ab + (cd - ab) * w, hi = ef + (gh - ef) * w
    if (grad) {
      grad[0] = ((b - a) * (1 - w) + (d - c) * w) * (1 - v) + ((f - e) * (1 - w) + (h - g) * w) * v
      grad[1] = hi - lo
      grad[2] = (cd - ab) * (1 - v) + (gh - ef) * v
    }
    return lo + (hi - lo) * v
  }
}

export function vertexNormals(p: Float32Array, t: ArrayLike<number>, vertices: number): Float32Array {
  const n = new Float32Array(vertices * 3)
  for (let i = 0; i < t.length; i += 3) {
    const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2]
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx
    for (const q of [a, b, c]) { n[q] += x; n[q + 1] += y; n[q + 2] += z }
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l }
  return n
}

/** Closest point on triangle abc; writes the point and its barycentric weights. */
function closest(p: Float32Array, a: number, b: number, c: number, x: number, y: number, z: number, out: number[]) {
  const abx = p[b] - p[a], aby = p[b + 1] - p[a + 1], abz = p[b + 2] - p[a + 2]
  const acx = p[c] - p[a], acy = p[c + 1] - p[a + 1], acz = p[c + 2] - p[a + 2]
  const apx = x - p[a], apy = y - p[a + 1], apz = z - p[a + 2]
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz
  let v = 0, w = 0
  if (!(d1 <= 0 && d2 <= 0)) {
    const bpx = x - p[b], bpy = y - p[b + 1], bpz = z - p[b + 2]
    const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz
    const cpx = x - p[c], cpy = y - p[c + 1], cpz = z - p[c + 2]
    const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz
    const vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4
    if (d3 >= 0 && d4 <= d3) v = 1
    else if (d6 >= 0 && d5 <= d6) w = 1
    else if (vc <= 0 && d1 >= 0 && d3 <= 0) v = d1 / (d1 - d3)
    else if (vb <= 0 && d2 >= 0 && d6 <= 0) w = d2 / (d2 - d6)
    else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { w = (d4 - d3) / (d4 - d3 + (d5 - d6)); v = 1 - w }
    else { const s = 1 / (va + vb + vc); v = vb * s; w = vc * s }
  }
  out[0] = p[a] + abx * v + acx * w; out[1] = p[a + 1] + aby * v + acy * w; out[2] = p[a + 2] + abz * v + acz * w
  out[3] = 1 - v - w; out[4] = v; out[5] = w
}
