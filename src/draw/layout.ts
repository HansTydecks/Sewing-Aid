import type { Box, Pt } from '../pattern/geom'
import { bounds, pt } from '../pattern/geom'
import type { Prim } from './prims'
import { move, quarter } from './prims'

export interface Item { id: string; prims: Prim[]; box: Box; turn?: boolean }
export interface Placed { id: string; prims: Prim[]; x: number; y: number; w: number; h: number; turned: boolean }

const GAP = 12

function orders<T>(a: T[]): T[][] {
  return a.length < 2 ? [a] : a.flatMap((x, i) => orders([...a.slice(0, i), ...a.slice(i + 1)]).map((r) => [x, ...r]))
}

/** Lowest free spot for each box in turn, against the boxes already placed. */
function settle(sizes: { w: number; h: number }[], width: number): { x: number; y: number }[] | null {
  const done: { x: number; y: number; w: number; h: number }[] = []
  for (const s of sizes) {
    if (s.w > width + 0.01) return null
    let best: { x: number; y: number } | null = null
    const xs = [0, ...done.map((d) => d.x + d.w + GAP), ...done.map((d) => d.x)], ys = [0, ...done.map((d) => d.y + d.h + GAP)].sort((a, b) => a - b)
    for (const y of ys) {
      for (const x of xs) {
        if (x + s.w > width + 0.01 || (best && (y > best.y || (y === best.y && x >= best.x)))) continue
        if (done.every((d) => x >= d.x + d.w + GAP - 0.01 || x + s.w + GAP <= d.x + 0.01 || y >= d.y + d.h + GAP - 0.01 || y + s.h + GAP <= d.y + 0.01)) best = { x, y }
      }
      if (best) break
    }
    done.push({ ...best!, ...s })
  }
  return done
}

/** Tries orders and quarter turns and keeps the arrangement with the lowest cost. */
function arrange(items: Item[], widths: number[], cost: (p: Placed[], width: number) => number): { placed: Placed[]; width: number } | null {
  let best: { placed: Placed[]; width: number } | null = null, low = Infinity
  const size = items.map((i) => ({ w: i.box.x1 - i.box.x0, h: i.box.y1 - i.box.y0 }))
  const turnable = items.map((i, k) => (i.turn ? k : -1)).filter((k) => k >= 0)
  const perms = orders(items.map((_, i) => i).slice(1)).map((r) => [0, ...r]).slice(0, 130)
  let pick: { order: number[]; turned: Set<number>; at: { x: number; y: number }[]; width: number } | null = null
  for (const width of widths) for (const order of perms) for (let mask = 0; mask < 1 << turnable.length; mask++) {
    const turned = new Set(turnable.filter((_, b) => mask & (1 << b)))
    const s = order.map((i) => (turned.has(i) ? { w: size[i].h, h: size[i].w } : size[i]))
    const at = settle(s, width)
    if (!at) continue
    const c = cost(at.map((a, k) => ({ id: '', prims: [], ...a, ...s[k], turned: false })), width)
    if (c < low - 1e-6) { low = c; pick = { order, turned, at, width } }
  }
  if (pick) {
    const { order, turned, at, width } = pick
    best = { width, placed: order.map((i, k) => place(items[i], at[k].x, at[k].y, turned.has(i))) }
  }
  return best
}

export function place(item: Item, x: number, y: number, turned = false): Placed {
  const w = item.box.x1 - item.box.x0, h = item.box.y1 - item.box.y0
  if (!turned) return { id: item.id, x, y, w, h, turned, prims: move(item.prims, x - item.box.x0, y - item.box.y0) }
  return { id: item.id, x, y, w: h, h: w, turned, prims: move(quarter(item.prims), x + item.box.y1, y - item.box.x0) }
}

export interface Tile { col: number; row: number }
export interface Tiled { placed: Placed[]; cols: number; rows: number; tiles: Tile[]; tw: number; th: number }

/** Spreads the pieces over as few small pages as possible. tw × th is the usable frame of one page. */
export function tile(items: Item[], tw: number, th: number): Tiled {
  const M = 4, widest = Math.max(...items.map((i) => Math.min(i.box.x1 - i.box.x0, i.turn ? i.box.y1 - i.box.y0 : Infinity)))
  const first = Math.max(1, Math.ceil((widest + 2 * M) / tw)), widths = [0, 1, 2, 3, 4].map((k) => (first + k) * tw - 2 * M).filter((w) => w < 1700)
  const used = (p: Placed[]) => {
    const s = new Set<number>()
    for (const q of p) for (let r = Math.floor((q.y + M) / th); r <= Math.floor((q.y + q.h + M) / th); r++) for (let c = Math.floor((q.x + M) / tw); c <= Math.floor((q.x + q.w + M) / tw); c++) s.add(r * 1000 + c)
    return s
  }
  const r = arrange(items, widths, (p, w) => used(p).size + Math.max(...p.map((q) => q.y + q.h)) / 1e5 + w / 1e6)!
  const placed = r.placed.map((p) => ({ ...p, x: p.x + M, y: p.y + M, prims: move(p.prims, M, M) }))
  const need = new Map<string, Tile>()
  for (const p of placed) for (const q of p.prims) {
    for (const s of spots(q)) need.set(`${Math.floor(s.y / th)},${Math.floor(s.x / tw)}`, { row: Math.floor(s.y / th), col: Math.floor(s.x / tw) })
  }
  const tiles = [...need.values()].filter((q) => q.row >= 0 && q.col >= 0).sort((a, b) => a.row - b.row || a.col - b.col)
  return { placed, tiles, cols: Math.max(...tiles.map((q) => q.col)) + 1, rows: Math.max(...tiles.map((q) => q.row)) + 1, tw, th }
}

/** Points every few millimetres along a shape, to see which pages it touches. */
function spots(q: Prim): Pt[] {
  if (q.k !== 'line') return [q.at]
  const P = q.close ? [...q.pts, q.pts[0]] : q.pts
  return P.slice(1).flatMap((b, i) => { const a = P[i], n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 3) || 1; return Array.from({ length: n + 1 }, (_, k) => pt(a.x + ((b.x - a.x) * k) / n, a.y + ((b.y - a.y) * k) / n)) })
}

/** Large sheets for a copy shop, 841 mm wide. Pieces that do not fit on the first sheet go to the next. */
export function sheets(items: Item[], w = 841 - 40, h = 1189 - 70): Placed[][] {
  const height = (p: Placed[]) => Math.max(...p.map((q) => q.y + q.h))
  const all = arrange(items, [w], height)
  if (all && height(all.placed) <= h) return [all.placed]
  const sorted = [...items].sort((a, b) => (b.box.y1 - b.box.y0) * (b.box.x1 - b.box.x0) - (a.box.y1 - a.box.y0) * (a.box.x1 - a.box.x0))
  const out: Item[][] = []
  for (const i of sorted) {
    const home = out.find((s) => { const r = arrange([...s, i], [w], height); return r && height(r.placed) <= h })
    if (home) home.push(i); else out.push([i])
  }
  return out.map((s) => arrange(s, [w], height)?.placed ?? s.map((i) => place(i, 0, 0)))
}

export interface Cutting { width: number; length: number; single: boolean; placed: { id: string; poly: Pt[]; grain: [Pt, Pt]; at: Pt; flip: boolean; no: number }[] }
/** What goes on the folded fabric. onFold pieces are halves whose x = 0 lies on a fold. */
export interface Lay { id: string; no: number; poly: Pt[]; grain: [Pt, Pt]; label: Pt; onFold: boolean }

/** Cutting plan on fabric folded from both sides to the middle, or folded once when the halves are too wide for that. */
export function cutting(lays: Lay[], width: number): Cutting {
  const W = width / 2, box = (l: Lay) => bounds(l.poly), front = lays.find((l) => l.id === 'front')!, back = lays.find((l) => l.id === 'back')!
  const single = !front || !back || box(front).x1 + box(back).x1 + 10 > W
  const done: { x0: number; y0: number; x1: number; y1: number }[] = [], placed: Cutting['placed'] = []
  const put = (l: Lay, x: number, y: number, flip: boolean) => {
    const b = box(l), m = (p: Pt) => pt(flip ? x - p.x : x + p.x, y + p.y - b.y0)
    const poly = l.poly.map(m), q = bounds(poly)
    done.push(q)
    placed.push({ id: l.id, no: l.no, poly, grain: [m(l.grain[0]), m(l.grain[1])], at: m(l.label), flip })
  }
  if (front) put(front, 0, 0, false)
  if (single && front && back) put(back, 0, box(front).y1 - box(front).y0 + 10, false)
  else if (!single) put(back, W, 0, true)
  const rest = lays.filter((l) => l !== front && l !== back).sort((a, b) => { const A = box(a), B = box(b); return (B.y1 - B.y0) * (B.x1 - B.x0) - (A.y1 - A.y0) * (A.x1 - A.x0) })
  for (const l of rest) {
    const b = box(l), w = b.x1 - b.x0, h = b.y1 - b.y0
    let hit: [number, number, boolean] | null = null
    for (let y = 0; !hit && y < 6000; y += 5) {
      const free = (x0: number) => done.every((d) => x0 >= d.x1 + 6 || x0 + w + 6 <= d.x0 || y >= d.y1 + 6 || y + h + 6 <= d.y0)
      if (l.onFold) { if (free(0)) hit = [0, y, false]; else if (!single && free(W - w)) hit = [W, y, true] }
      else for (let x = 0; !hit && x + w <= W - 10; x += 10) if (free(x)) hit = [x - b.x0, y, false]
    }
    if (hit) put(l, ...hit)
  }
  return { width: W, length: Math.max(...done.map((d) => d.y1)), single, placed }
}
