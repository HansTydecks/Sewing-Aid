import { along, area, bounds, dist, firstCrossing, length, lineX, pt, sub, unit, type Box, type Pt } from './geom'

/** One named side of a pattern piece. The name ties drawing, seam allowance, notches, 3D sewing and text together. */
export interface Edge {
  name: string
  pts: Pt[]
  /** Seam allowance in mm; 0 for a fold. */
  sa: number
  /** A turned-up hem: its allowance is mirrored so that it lies flat when folded. */
  hem?: boolean
}

export interface Notch { edge: string; at: number; double?: boolean; /** Written beside it. */ note?: 'zip' }
export type Mark =
  | { kind: 'button'; at: Pt; d: number }
  | { kind: 'buttonhole'; at: Pt; len: number; vertical: boolean }
  /** Two lines that are sewn together, down to the tip. */
  | { kind: 'dart'; a: Pt; tip: Pt; b: Pt }
  | { kind: 'line'; from: Pt; to: Pt; label?: string }

/** Known names have a translation in the dictionaries; pieces of the construction kit bring their own. */
export type KnownPiece = 'innerCup' | 'outerCup' | 'gusset' | 'front' | 'back' | 'sleeve' | 'neckband' | 'collar' | 'placket' | 'waistband' | 'cuff' | 'armband' | 'band' | 'ruffle' | 'tier1' | 'tier2' | 'tier3' | 'tier4'
export type PieceId = KnownPiece | (string & {})
export type Cloth = 'lining' | 'main' | 'rib' | 'interfacing' | 'wadding' | 'contrast' | 'inner'

export interface Piece {
  id: PieceId
  no: number
  /** Closed outline of stitching lines, in order. */
  edges: Edge[]
  /** Edge that lies on the folded fabric. */
  fold?: string
  cut: { cloth: Cloth; count: number; pair?: boolean }[]
  grain: [Pt, Pt]
  notches: Notch[]
  marks: Mark[]
  labelAt: Pt
  /** Its upper edge is gathered onto a shorter one. */
  gathered?: boolean
  /** English and German name, where the dictionaries have none. */
  name?: readonly [string, string]
}

export const pieceName = (p: Pick<Piece, 'id' | 'name'>, known: Record<KnownPiece, string>, lang: 'en' | 'de'): string => p.name?.[lang === 'de' ? 1 : 0] ?? known[p.id as KnownPiece] ?? p.id

export const edge = (p: Piece, name: string): Edge => {
  const e = p.edges.find((x) => x.name === name)
  if (!e) throw new Error(`Piece ${p.id} has no edge ${name}`)
  return e
}
export const edgeLength = (p: Piece, name: string) => length(edge(p, name).pts)

export function outline(p: Piece): Pt[] {
  const out: Pt[] = []
  for (const e of p.edges) for (let i = 0; i < e.pts.length - 1; i++) out.push(e.pts[i])
  return out
}

/** Cutting line: every edge moved outwards by its own allowance and mitred at the corners. */
export function cutLine(p: Piece): Pt[] {
  const sign = area(outline(p)) > 0 ? 1 : -1
  const normal = (t: Pt): Pt => pt(t.y * sign, -t.x * sign)
  const out: Pt[] = []
  const E = p.edges
  for (let k = 0; k < E.length; k++) {
    const e = E[k], next = E[(k + 1) % E.length]
    const q = e.pts
    for (let i = 1; i < q.length - 1; i++) {
      const n0 = normal(unit(sub(q[i], q[i - 1]))), n1 = normal(unit(sub(q[i + 1], q[i])))
      const m = unit(pt(n0.x + n1.x, n0.y + n1.y))
      const c = Math.max(0.5, m.x * n0.x + m.y * n0.y)
      out.push(pt(q[i].x + (m.x * e.sa) / c, q[i].y + (m.y * e.sa) / c))
    }
    const corner = q[q.length - 1]
    const da = unit(sub(corner, q[q.length - 2]))
    const db = unit(sub(next.pts[1], next.pts[0]))
    const na = normal(da), nb = normal(db)
    const la = pt(corner.x + na.x * e.sa, corner.y + na.y * e.sa)
    const lb = pt(corner.x + nb.x * next.sa, corner.y + nb.y * next.sa)
    if (next.hem && !e.hem && e.sa > 0) out.push(...hemCorner(la, da, corner, db, lb))
    else if (e.hem && !next.hem && next.sa > 0) out.push(...hemCorner(lb, db, corner, da, la).reverse())
    else {
      const x = lineX(la, da, lb, db)
      // On a fold the line must run exactly to the fold, however sharp the angle.
      const onFold = e.sa === 0 || next.sa === 0
      const max = onFold ? Infinity : 2.5 * Math.max(e.sa, next.sa)
      if (x && dist(x, corner) <= max) out.push(x)
      else out.push(la, lb)
    }
  }
  return dropLoops(dedupe(p.fold ? out.filter((q) => beyond(p, q, sign) < 1e-6) : out))
}

/** How far a point lies outside the fold. Nothing can be cut there, whatever the allowance says. */
function beyond(p: Piece, q: Pt, sign: number): number {
  const f = edge(p, p.fold!).pts, t = unit(sub(f[f.length - 1], f[0])), d = sub(q, f[0])
  return (d.x * t.y - d.y * t.x) * sign
}

/** Side allowance continued past the hem line as its mirror image, so the folded hem matches the garment above it. */
function hemCorner(side: Pt, dSide: Pt, corner: Pt, dHem: Pt, hemLine: Pt): Pt[] {
  // A curve that runs out almost along the hem would make a point as long as the garment.
  const a = lineX(side, dSide, corner, dHem), most = 3 * Math.max(dist(side, corner), dist(hemLine, corner))
  if (!a || dist(a, corner) > most) return [side, hemLine]
  const k = 2 * (dSide.x * dHem.x + dSide.y * dHem.y)
  const r = pt(k * dHem.x - dSide.x, k * dHem.y - dSide.y)
  const b = lineX(a, r, hemLine, dHem)
  return b && dist(b, corner) <= most ? [a, b] : [a, hemLine]
}

/** Where an inward curve is tighter than the allowance, the moved line ties a small knot; cut it off at the crossing. */
function dropLoops(pts: Pt[]): Pt[] {
  let out = pts
  for (let guard = 0; guard < 50; guard++) {
    const hit = firstCrossing(out)
    if (!hit) break
    const { i, j, at } = hit
    const innerLoop = j - i <= out.length / 2
    out = dedupe(innerLoop ? [...out.slice(0, i + 1), at, ...out.slice(j + 1)] : [at, ...out.slice(i + 1, j + 1)])
  }
  return out
}

function dedupe(pts: Pt[]): Pt[] {
  return pts.filter((p, i) => dist(p, pts[(i + 1) % pts.length]) > 1e-4)
}

/** Position and outward direction of each notch on the stitching line. */
export function notchMarks(p: Piece): { at: Pt; out: Pt; sa: number; double: boolean; note?: 'zip' }[] {
  const sign = area(outline(p)) > 0 ? 1 : -1
  return p.notches.map((n) => {
    const e = edge(p, n.edge)
    const { p: at, t } = along(e.pts, n.at)
    return { at, out: pt(t.y * sign, -t.x * sign), sa: e.sa, double: !!n.double, note: n.note }
  })
}

export const pieceBounds = (p: Piece): Box => bounds([...cutLine(p), ...outline(p)])

/** The whole piece for anything cut on the fold, as a closed outline. Names get an R or L suffix for the two halves. */
export function unfold(p: Piece): Edge[] {
  if (!p.fold) return p.edges
  const i = p.edges.findIndex((e) => e.name === p.fold)
  const half = [...p.edges.slice(i + 1), ...p.edges.slice(0, i)]
  const mirrored = [...half].reverse().map((e) => ({
    ...e, name: e.name + 'L', pts: [...e.pts].reverse().map((q) => pt(-q.x, q.y)),
  }))
  return [...half.map((e) => ({ ...e, name: e.name + 'R' })), ...mirrored]
}
