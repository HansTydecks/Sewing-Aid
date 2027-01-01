import { bezier, join, pt, type Pt } from '../pattern/geom'

/** Smooth side seam through (y, x) knots without overshooting between them. */
export function sideCurve(knots: Pt[]): Pt[] {
  const n = knots.length
  const d = knots.slice(1).map((k, i) => (k.x - knots[i].x) / (k.y - knots[i].y))
  const m = knots.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])))
  return join(...knots.slice(1).map((b, i) => {
    const a = knots[i], h = (b.y - a.y) / 3
    return bezier(a, pt(a.x + m[i] * h, a.y + h), pt(b.x - m[i + 1] * h, b.y - h), b, 16)
  }))
}
