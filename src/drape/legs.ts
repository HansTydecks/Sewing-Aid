import { lerp, type Pt } from '../pattern/geom'
import type { PanelMesh } from './mesh'
import type { BodyField } from './sdf'

interface Oval { x: number; a: number; z: number; b: number }

/** Width and depth of the trunk, or of the one leg at x > 0, at a height. */
function section(f: BodyField, y: number, one: boolean): Oval | null {
  let x0 = Infinity, x1 = 0, z0 = Infinity, z1 = -Infinity
  for (let i = 0; i < f.nx; i++) for (let k = 0; k < f.nz; k++) {
    const x = f.min[0] + i * f.cell, z = f.min[2] + k * f.cell
    if (x > 0 && f.sample(x, y, z) < 0) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z) }
  }
  if (x0 > x1) return null
  return one ? { x: (x0 + x1) / 2, a: (x1 - x0) / 2, z: (z0 + z1) / 2, b: (z1 - z0) / 2 } : { x: 0, a: x1, z: (z0 + z1) / 2, b: (z1 - z0) / 2 }
}

/** x of an edge chain at pattern height y. */
function along(p: PanelMesh, names: string[]) {
  const pts: Pt[] = names.flatMap((n) => p.edges[n] ?? []).map((i) => p.points[i]).sort((a, b) => a.y - b.y)
  return (y: number) => {
    if (y <= pts[0].y) return pts[0].x
    for (let i = 1; i < pts.length; i++) if (y <= pts[i].y) return lerp(pts[i - 1], pts[i], (y - pts[i - 1].y) / (pts[i].y - pts[i - 1].y || 1)).x
    return pts[pts.length - 1].x
  }
}

const round = (a: number, b: number) => Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)))
/** The oval grown until the cloth fits round it. */
const grown = (o: Oval, girth: number, least: number) => { let e = least; while (round(o.a + e, o.b + e) < girth && e < 0.4) e += 0.004; return e }

/** Puts trouser panels round the trunk and, from the crotch down, round each leg. Panels: legFront, legBack with R or L, bands cuffLeg, and the waistband. */
export function placeLegs(panels: PanelMesh[], from: number, level: number, f: BodyField): Float32Array {
  const pos = new Float32Array(panels.reduce((n, p) => n + p.points.length, 0) * 3), cache = new Map<string, Oval>()
  const fp = panels.find((p) => p.name === 'legFrontR')!, crotch = Math.max(...fp.edges.crotch.map((i) => fp.points[i].y)), longest = Math.max(...fp.points.map((q) => q.y))
  const oval = (y: number, one: boolean): Oval => {
    const k = Math.round(y / 0.02), key = k + (one ? 'l' : 't')
    let o = cache.get(key)
    if (!o) {
      o = section(f, k * 0.02, one) ?? (one && k * 0.02 < 0.2 ? oval((k + 1) * 0.02, one) : { x: one ? 0.09 : 0, a: one ? 0.06 : 0.16, z: 0, b: one ? 0.07 : 0.11 })
      // Just below the crotch the thighs still touch: each leg ends at the middle.
      cache.set(key, o)
    }
    return o
  }
  const widths = ['legFront', 'legBack'].map((n) => { const p = panels.find((q) => q.name === n + 'R')!; return { inner: along(p, ['crotch', 'inseam']), outer: along(p, ['side']) } })
  const girthAt = (y: number) => widths.reduce((s, w) => s + Math.abs(w.outer(y) - w.inner(y)), 0) / 1000
  const g = new Float64Array(3)
  let o = 0
  for (const p of panels) {
    const side = p.name.endsWith('L') ? -1 : 1, back = /Back/.test(p.name), w = widths[back ? 1 : 0], band = p.name === 'band', cuff = p.name.startsWith('cuffLeg'), len = Math.max(...p.points.map((q) => Math.abs(q.x)))
    for (const q of p.points) {
      let X: number, Y: number, Z: number
      if (band) {
        // Once round, from centre front.
        Y = level - q.y / 1000
        const v = oval(Y, false), e = grown(v, (2 * len) / 1000, 0.008), th = (q.x / len) * Math.PI
        X = Math.sin(th) * (v.a + e); Z = v.z + Math.cos(th) * (v.b + e)
      } else {
        const yy = cuff ? longest + Math.abs(q.y) : q.y
        Y = Math.max(0.012, level - from - yy / 1000)
        const inner = w.inner(q.y), outer = w.outer(q.y)
        // 0 at the middle or inside of the leg, 1 at the side seam.
        const share = cuff ? 0 : Math.max(0, Math.min(1, (Math.abs(q.x - 0) * Math.sign(q.x * side || 1) - inner) / (outer - inner || 1)))
        const k0 = Math.min(1, Math.max(0, (yy - (crotch - 90)) / 90)), k = k0 * k0 * (3 - 2 * k0)
        const T = oval(Y, false), te = grown(T, girthAt(Math.min(yy, crotch - 90)) * 2, 0.008), phi = (share * Math.PI) / 2, s = back ? -1 : 1
        const L = oval(Math.min(Y, level - from - crotch / 1000 - 0.01), true), le = grown(L, cuff ? len / 1000 : girthAt(Math.max(yy, crotch)), 0.006), cx = Math.max(L.x, L.a + le + 0.003), th = cuff ? (Math.abs(q.x) / len) * 2 * Math.PI : share * Math.PI
        const lx = cx - (L.a + le) * Math.cos(th), lz = L.z + (cuff ? 1 : s) * (L.b + le) * Math.sin(th)
        X = (T.a + te) * Math.sin(phi) * (1 - k) + lx * k; Z = (T.z + s * (T.b + te) * Math.cos(phi)) * (1 - k) + lz * k
        X = Math.max(0.002, X) * side
        for (let n = 0; n < 25 && f.sample(X, Y, Z, g) < 0.006; n++) { const l = Math.hypot(g[0], g[2]) || 1; X += (g[0] / l) * 0.004; Z += (g[2] / l) * 0.004; if (X * side < 0.002) X = 0.002 * side }
      }
      pos.set([X, Y, Z], o * 3); o++
    }
  }
  return pos
}

/** Which leg each sewn vertex belongs to; the seam in the middle belongs to neither. */
export function legHalf(panels: PanelMesh[], map: Uint32Array, n: number): Int8Array {
  const half = new Int8Array(n), seen = new Uint8Array(n)
  let o = 0
  for (const p of panels) {
    const s = p.name === 'band' ? 0 : p.name.endsWith('L') ? -1 : 1
    for (let i = 0; i < p.points.length; i++, o++) { const m = map[o]; if (!seen[m]) { seen[m] = 1; half[m] = s } else if (half[m] !== s) half[m] = 0 }
  }
  return half
}
