/** 2D geometry in millimetres. x points right, y points down, as on the printed pattern. */
export interface Pt { x: number; y: number }

export const pt = (x: number, y: number): Pt => ({ x, y })
export const add = (a: Pt, b: Pt): Pt => pt(a.x + b.x, a.y + b.y)
export const sub = (a: Pt, b: Pt): Pt => pt(a.x - b.x, a.y - b.y)
export const mul = (a: Pt, k: number): Pt => pt(a.x * k, a.y * k)
export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)
export const lerp = (a: Pt, b: Pt, t: number): Pt => pt(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)
export const unit = (a: Pt): Pt => { const l = Math.hypot(a.x, a.y) || 1; return pt(a.x / l, a.y / l) }
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export function bezier(p0: Pt, c0: Pt, c1: Pt, p1: Pt, n = 32): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t
    const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t
    out.push(pt(a * p0.x + b * c0.x + c * c1.x + d * p1.x, a * p0.y + b * c0.y + c * c1.y + d * p1.y))
  }
  return out
}

/** Joins polylines that share end points into one. */
export function join(...lines: Pt[][]): Pt[] {
  const out: Pt[] = []
  for (const l of lines) for (const p of l) if (!out.length || dist(out[out.length - 1], p) > 1e-6) out.push(p)
  return out
}

export function length(pts: Pt[]): number {
  let s = 0
  for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i])
  return s
}

/** Point at a given distance along a polyline, with the unit tangent there. */
export function along(pts: Pt[], d: number): { p: Pt; t: Pt } {
  let left = d
  for (let i = 1; i < pts.length; i++) {
    const l = dist(pts[i - 1], pts[i])
    if (left <= l || i === pts.length - 1) {
      return { p: lerp(pts[i - 1], pts[i], l ? clamp(left / l, 0, 1) : 0), t: unit(sub(pts[i], pts[i - 1])) }
    }
    left -= l
  }
  return { p: pts[0], t: pt(1, 0) }
}

/** n+1 points at equal spacing along the polyline; the ends are exact. */
export function resample(pts: Pt[], n: number): Pt[] {
  const total = length(pts)
  const out = [pts[0]]
  for (let i = 1; i < n; i++) out.push(along(pts, (total * i) / n).p)
  out.push(pts[pts.length - 1])
  return out
}

export function lineX(a: Pt, da: Pt, b: Pt, db: Pt): Pt | null {
  const den = da.x * db.y - da.y * db.x
  if (Math.abs(den) < 1e-9) return null
  const t = ((b.x - a.x) * db.y - (b.y - a.y) * db.x) / den
  return pt(a.x + da.x * t, a.y + da.y * t)
}

export function area(poly: Pt[]): number {
  let s = 0
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length]
    s += a.x * b.y - b.x * a.y
  }
  return s / 2
}

export interface Box { x0: number; y0: number; x1: number; y1: number }
export function bounds(pts: Pt[]): Box {
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
  for (const p of pts) {
    b.x0 = Math.min(b.x0, p.x); b.y0 = Math.min(b.y0, p.y)
    b.x1 = Math.max(b.x1, p.x); b.y1 = Math.max(b.y1, p.y)
  }
  return b
}

const cross = (o: Pt, a: Pt, b: Pt) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)

/** First pair of non-neighbouring sides of the closed polygon that cross. */
export function firstCrossing(poly: Pt[]): { i: number; j: number; at: Pt } | null {
  const n = poly.length
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n]
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue
      const c = poly[j], d = poly[(j + 1) % n]
      if (cross(a, b, c) * cross(a, b, d) < -1e-9 && cross(c, d, a) * cross(c, d, b) < -1e-9) {
        return { i, j, at: lineX(a, sub(b, a), c, sub(d, c))! }
      }
    }
  }
  return null
}

export const selfIntersects = (poly: Pt[]) => firstCrossing(poly) !== null

export function inside(p: Pt, poly: Pt[]): boolean {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c
  }
  return c
}

/** Solves f(x) = 0 for an increasing f on [lo, hi]; returns the nearer end when there is no root. */
export function bisect(f: (x: number) => number, lo: number, hi: number, steps = 50): number {
  if (f(lo) >= 0) return lo
  if (f(hi) <= 0) return hi
  for (let i = 0; i < steps; i++) { const m = (lo + hi) / 2; if (f(m) < 0) lo = m; else hi = m }
  return (lo + hi) / 2
}
