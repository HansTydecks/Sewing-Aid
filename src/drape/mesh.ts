import cdt2d from 'cdt2d'
import { bounds, dist, inside, length, resample, type Pt } from '../pattern/geom'
import type { Edge } from '../pattern/piece'
import type { Seam } from '../garments/types'

/** A flat triangulated panel in pattern millimetres. */
export interface PanelMesh {
  name: string
  points: Pt[]
  tris: [number, number, number][]
  /** Vertices along each edge, in edge order. */
  edges: Record<string, number[]>
}

const id = (panel: string, edge: string) => panel + '.' + edge

/** Number of segments per edge, equal on both sides of every seam so that stitches meet vertex to vertex. */
function segmentCounts(shell: Record<string, Edge[]>, seams: Seam[], h: number) {
  const parent = new Map<string, string>()
  const find = (k: string): string => { const p = parent.get(k); return !p || p === k ? k : find(p) }
  for (const s of seams) {
    const a = find(id(s.a.panel, s.a.edge)), b = find(id(s.b.panel, s.b.edge))
    if (a !== b) parent.set(a, b)
  }
  const n = new Map<string, number>()
  for (const [panel, edges] of Object.entries(shell)) for (const e of edges) {
    const r = find(id(panel, e.name))
    n.set(r, Math.max(n.get(r) ?? 1, Math.round(length(e.pts) / h)))
  }
  return (panel: string, edge: string) => n.get(find(id(panel, edge)))!
}

export function meshPanels(shell: Record<string, Edge[]>, seams: Seam[], h: number): PanelMesh[] {
  const count = segmentCounts(shell, seams, h)
  return Object.entries(shell).map(([name, edges]) => {
    const points: Pt[] = [], index: Record<string, number[]> = {}
    for (const e of edges) {
      const q = resample(e.pts, count(name, e.name))
      index[e.name] = q.slice(0, -1).map((p) => points.push(p) - 1)
    }
    edges.forEach((e, i) => index[e.name].push(index[edges[(i + 1) % edges.length].name][0]))
    const rim = points.length, poly = points.slice(), b = bounds(poly)
    const segs = poly.map((_, i) => [i, (i + 1) % rim])
    const nearRim = (p: Pt) => {
      for (let i = 0; i < rim; i++) {
        const a = poly[i], c = poly[(i + 1) % rim], l = dist(a, c) ** 2
        const t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * (c.x - a.x) + (p.y - a.y) * (c.y - a.y)) / l)) : 0
        if (Math.hypot(p.x - a.x - t * (c.x - a.x), p.y - a.y - t * (c.y - a.y)) < h * 0.5) return true
      }
      return false
    }
    // Hexagonal rows, symmetric about x = 0 so that the two halves of a shirt drape alike.
    const dy = h * 0.866, rows = Math.max(1, Math.round((b.y1 - b.y0) / dy)), step = (b.y1 - b.y0) / rows
    for (let r = 1; r < rows; r++) {
      const y = b.y0 + r * step, shift = r % 2 ? h / 2 : 0
      for (let k = Math.floor(b.x0 / h) - 1; k * h <= b.x1 + h; k++) {
        const p = { x: k * h + shift, y }
        if (inside(p, poly) && !nearRim(p)) points.push(p)
      }
    }
    const tris = cdt2d(points.map((p) => [p.x, p.y]), segs, { exterior: false }) as [number, number, number][]
    return { name, points, tris, edges: index }
  })
}

/** Finds, for each target point, its place inside a coarser mesh of the same panel. */
export function locate(mesh: PanelMesh, targets: Pt[]): { tri: [number, number, number]; w: [number, number, number] }[] {
  // Triangles by area of the pattern; only points just outside the mesh need the full search.
  const CELL = 40, cells = new Map<number, [number, number, number][]>(), key = (x: number, y: number) => Math.floor(x / CELL) * 4096 + Math.floor(y / CELL)
  for (const t of mesh.tris) {
    const [a, b, c] = t.map((i) => mesh.points[i])
    for (let x = Math.floor(Math.min(a.x, b.x, c.x) / CELL); x <= Math.floor(Math.max(a.x, b.x, c.x) / CELL); x++) for (let y = Math.floor(Math.min(a.y, b.y, c.y) / CELL); y <= Math.floor(Math.max(a.y, b.y, c.y) / CELL); y++) {
      const k = key(x * CELL, y * CELL), l = cells.get(k)
      if (l) l.push(t); else cells.set(k, [t])
    }
  }
  return targets.map((p) => {
    for (const t of cells.get(key(p.x, p.y)) ?? []) {
      const a = mesh.points[t[0]], b = mesh.points[t[1]], c = mesh.points[t[2]], d = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y)
      if (Math.abs(d) < 1e-9) continue
      const u = ((b.y - c.y) * (p.x - c.x) + (c.x - b.x) * (p.y - c.y)) / d, v = ((c.y - a.y) * (p.x - c.x) + (a.x - c.x) * (p.y - c.y)) / d
      if (Math.min(u, v, 1 - u - v) >= 0) return { tri: t, w: [u, v, 1 - u - v] as [number, number, number] }
    }
    let best = { tri: mesh.tris[0], w: [1, 0, 0] as [number, number, number] }, score = -Infinity
    for (const t of mesh.tris) {
      const a = mesh.points[t[0]], b = mesh.points[t[1]], c = mesh.points[t[2]]
      if (Math.abs(a.x - p.x) > 80 && Math.abs(b.x - p.x) > 80) continue
      const d = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y)
      if (Math.abs(d) < 1e-9) continue
      const u = ((b.y - c.y) * (p.x - c.x) + (c.x - b.x) * (p.y - c.y)) / d
      const v = ((c.y - a.y) * (p.x - c.x) + (a.x - c.x) * (p.y - c.y)) / d
      const m = Math.min(u, v, 1 - u - v)
      if (m > score) { score = m; best = { tri: t, w: [u, v, 1 - u - v] }; if (m >= 0) break }
    }
    return best
  })
}
