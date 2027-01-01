/** A virtual measuring tape: cuts the body with a plane and pulls a tape tight round the cut. */
export type Vec = [number, number, number]

export interface Loop { points: [number, number][]; length: number }

/**
 * Cuts the mesh with the plane through `o` spanned by unit vectors `u` and `v`.
 * Returns the cut as 2D points in (u, v), grouped into connected loops.
 */
export function slice(pos: Float32Array, tris: Uint16Array, o: Vec, u: Vec, v: Vec, near?: number): [number, number][][] {
  const n: Vec = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
  const side = (i: number) => (pos[i * 3] - o[0]) * n[0] + (pos[i * 3 + 1] - o[1]) * n[1] + (pos[i * 3 + 2] - o[2]) * n[2]
  const pts: [number, number][] = [], ids = new Map<number, number>(), parent: number[] = []
  const find = (a: number): number => { while (parent[a] !== a) a = parent[a] = parent[parent[a]]; return a }
  const cut = (i: number, j: number, di: number, dj: number) => {
    const key = i < j ? i * 65536 + j : j * 65536 + i
    let id = ids.get(key)
    if (id === undefined) {
      const t = di / (di - dj)
      const p = [0, 1, 2].map((k) => pos[i * 3 + k] + t * (pos[j * 3 + k] - pos[i * 3 + k]) - o[k])
      id = pts.length
      pts.push([p[0] * u[0] + p[1] * u[1] + p[2] * u[2], p[0] * v[0] + p[1] * v[1] + p[2] * v[2]])
      ids.set(key, id); parent.push(id)
    }
    return id
  }
  for (let t = 0; t < tris.length; t += 3) {
    const a = tris[t], b = tris[t + 1], c = tris[t + 2]
    const da = side(a), db = side(b), dc = side(c)
    if ((da > 0 && db > 0 && dc > 0) || (da <= 0 && db <= 0 && dc <= 0)) continue
    if (near !== undefined && Math.hypot(pos[a * 3] - o[0], pos[a * 3 + 1] - o[1], pos[a * 3 + 2] - o[2]) > near) continue
    const hit: number[] = []
    if (da > 0 !== db > 0) hit.push(cut(a, b, da, db))
    if (db > 0 !== dc > 0) hit.push(cut(b, c, db, dc))
    if (dc > 0 !== da > 0) hit.push(cut(c, a, dc, da))
    if (hit.length === 2) { const x = find(hit[0]), y = find(hit[1]); if (x !== y) parent[x] = y }
  }
  const groups = new Map<number, [number, number][]>()
  pts.forEach((p, i) => { const r = find(i); const g = groups.get(r); if (g) g.push(p); else groups.set(r, [p]) })
  return [...groups.values()].filter((g) => g.length > 5)
}

export function hull(points: [number, number][]): [number, number][] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (src: [number, number][]) => {
    const h: [number, number][] = []
    for (const q of src) { while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q) }
    h.pop()
    return h
  }
  return [...half(p), ...half(p.reverse())]
}

export const perimeter = (p: [number, number][]) =>
  p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + Math.hypot(a[0] - b[0], a[1] - b[1]) }, 0)

const X: Vec = [1, 0, 0], Z: Vec = [0, 0, 1]

/** Tape round the trunk at height y. Arms cut by the same plane are separate loops and are left out. */
export function trunkLoop(pos: Float32Array, tris: Uint16Array, y: number): [number, number][] {
  let best: [number, number][] = [], score = Infinity
  const loops = slice(pos, tris, [0, y, 0], X, Z)
  for (const l of loops) {
    const h = hull(l), cx = Math.abs(h.reduce((s, q) => s + q[0], 0) / h.length)
    const s = cx - perimeter(h) * 0.05
    if (s < score) { score = s; best = h }
  }
  return best
}
export const trunk = (pos: Float32Array, tris: Uint16Array, y: number) => perimeter(trunkLoop(pos, tris, y))

/** Tape round a limb at point c, square to the direction d, as points in space. */
export function limbLoop(pos: Float32Array, tris: Uint16Array, c: Vec, d: Vec, near: number): Vec[] {
  const l = Math.hypot(...d), n = d.map((x) => x / l) as Vec
  const a: Vec = Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]
  const u = norm(crossv(a, n)), v = crossv(n, u)
  let best: [number, number][] = [], score = Infinity
  for (const g of slice(pos, tris, c, u, v, near)) {
    const h = hull(g), m = Math.hypot(h.reduce((s, q) => s + q[0], 0) / h.length, h.reduce((s, q) => s + q[1], 0) / h.length)
    if (m < score) { score = m; best = h }
  }
  return best.map(([x, y]) => [0, 1, 2].map((k) => c[k] + u[k] * x + v[k] * y) as Vec)
}
export const limb = (pos: Float32Array, tris: Uint16Array, c: Vec, d: Vec, near: number) => {
  const p = limbLoop(pos, tris, c, d, near)
  return p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) }, 0)
}
const crossv = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a: Vec): Vec => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l] }
