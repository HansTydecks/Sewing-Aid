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

/** With many pieces not every order can be tried: the largest first, then a few shuffles that are always the same. */
function someOrders(size: { w: number; h: number }[], n: number): number[][] {
  const big = size.map((_, i) => i).sort((a, b) => size[b].w * size[b].h - size[a].w * size[a].h), tall = size.map((_, i) => i).sort((a, b) => size[b].h - size[a].h), out = [big, tall]
  let seed = 7
  while (out.length < n) { const a = [...big]; for (let i = a.length - 1; i > 0; i--) { seed = (seed * 1103515245 + 12345) % 2147483648; const j = Math.max(0, i - (seed % 4)); [a[i], a[j]] = [a[j], a[i]] } out.push(a) }
  return out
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
  const many = items.length > 7, perms = many ? someOrders(size, 8) : orders(items.map((_, i) => i).slice(1)).map((r) => [0, ...r]).slice(0, 130)
  // Likewise for the quarter turns: as drawn, all turned, or every wide strip upright.
  const turns = many ? [new Set<number>(), new Set(turnable), new Set(turnable.filter((i) => size[i].w > size[i].h))] : Array.from({ length: 1 << turnable.length }, (_, mask) => new Set(turnable.filter((_, b) => mask & (1 << b))))
  let pick: { order: number[]; turned: Set<number>; at: { x: number; y: number }[]; width: number } | null = null
  for (const width of widths) for (const order of perms) for (const turned of turns) {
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

/** open: the fabric lies flat in one layer, for pieces too wide for folded fabric. */
export interface Cutting { width: number; length: number; single: boolean; open?: boolean; /** Some pieces lie upside down to save fabric. */ turned?: boolean; placed: { id: string; poly: Pt[]; grain: [Pt, Pt]; at: Pt; flip: boolean; no: number }[] }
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

/** Pieces to cut: how many, and whether half of them are mirrored. */
export interface Cut { id: string; no: number; poly: Pt[]; grain: [Pt, Pt]; label: Pt; onFold: boolean; count: number }

const CELL = 10, ROWS = 3000
/** Packs pieces by their real outlines, so that curved ones fit into each other. Tries one fold, two folds and flat fabric. */
export function nest(cuts: Cut[], width: number): Cutting {
  const half = width / 2, wide = (c: Cut) => { const b = bounds(c.poly); return c.onFold ? b.x1 : b.x1 - b.x0 }
  const size = (c: Cut) => { const b = bounds(c.poly); return (b.x1 - b.x0) * (b.y1 - b.y0) }
  const sorted = [...cuts].sort((a, b) => size(b) - size(a)), widest = Math.max(...cuts.map(wide))
  const plans: Cutting[] = []
  if (widest <= half) plans.push(pack(sorted, half, 'single'), pack(sorted, half, 'double'))
  // Flat fabric costs more care, so it has to be worth it.
  if (widest > half || !plans.length) plans.push(pack(sorted, width, 'open'))
  return plans.reduce((a, b) => (b.length < a.length - 50 ? b : a))
}

function pack(cuts: Cut[], W: number, how: 'single' | 'double' | 'open'): Cutting {
  const cols = Math.ceil(W / CELL), taken = new Uint8Array(cols * ROWS), placed: Cutting['placed'] = []
  let length = 0, turned = false
  for (const c of cuts) {
    const open = how === 'open', full = open && c.onFold ? [...c.poly, ...[...c.poly].reverse().map((p) => pt(-p.x, p.y))] : c.poly
    const layers = open ? c.count : c.onFold ? c.count : Math.ceil(c.count / 2)
    for (let n = 0; n < layers; n++) {
      let best: { x: number; y: number; poly: Pt[]; m: (p: Pt) => Pt; flip: boolean; down: boolean; cells: [number, number][] } | null = null
      const fixed = c.onFold && !open
      for (const [sx, sy] of fixed ? (how === 'double' ? [[1, 1], [-1, 1], [1, -1], [-1, -1]] : [[1, 1], [1, -1]]) : open && !c.onFold ? (n % 2 ? [[-1, 1], [1, -1]] : [[1, 1], [-1, -1]]) : [[1, 1], [-1, -1]]) {
        const turned = full.map((p) => pt(p.x * sx, p.y * sy)), b = bounds(turned), poly = turned.map((p) => pt(p.x - b.x0, p.y - b.y0)), w = b.x1 - b.x0
        // Against the far fold a piece does not start on a grid line.
        const edge = fixed && sx < 0 ? W - w : 0, off = edge % CELL, rim = cells(poly.map((p) => pt(p.x + off, p.y))), tall = Math.ceil((b.y1 - b.y0) / CELL)
        const xs = fixed ? [Math.floor(edge / CELL)] : Array.from({ length: Math.max(0, Math.floor((W - w) / CELL) + 1) }, (_, i) => i)
        seek: for (let y = 0; y < ROWS - tall - 2 && (!best || y + tall < best.y + Math.ceil((bounds(best.poly).y1) / CELL)); y++) for (const x of xs) {
          if (rim.some(([i, j]) => x + i >= 0 && x + i < cols && y + j >= 0 && taken[(y + j) * cols + x + i])) continue
          const dx = fixed ? edge : x * CELL
          best = { x: dx, y, poly, flip: sx < 0, down: sy < 0, cells: rim, m: (p) => pt(p.x * sx - b.x0 + dx, p.y * sy - b.y0 + y * CELL) }
          break seek
        }
      }
      if (!best) continue
      const { m, x, y } = best, gx = Math.floor(x / CELL + 1e-6)
      for (const [i, j] of best.cells) if (gx + i >= 0 && gx + i < cols && y + j >= 0) taken[(y + j) * cols + gx + i] = 1
      const poly = full.map(m)
      placed.push({ id: c.id, no: c.no, poly, grain: [m(c.grain[0]), m(c.grain[1])], at: m(open && c.onFold ? pt(0, c.label.y) : c.label), flip: best.flip })
      length = Math.max(length, bounds(poly).y1)
      turned ||= best.down
    }
  }
  return { width: W, length, single: how === 'single', open: how === 'open', turned, placed }
}

/** Grid cells that a piece covers, including a narrow margin. */
function cells(poly: Pt[]): [number, number][] {
  const b = bounds(poly), out: [number, number][] = []
  for (let j = 0; j <= Math.floor(b.y1 / CELL); j++) {
    // Each row of cells is covered wherever the outline passes through it or encloses its middle.
    const y0 = j * CELL - 2, y1 = (j + 1) * CELL + 2, hits: number[] = []
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length], ym = (y0 + y1) / 2
      if ((p.y - ym) * (q.y - ym) <= 0 && p.y !== q.y) hits.push(p.x + ((ym - p.y) / (q.y - p.y)) * (q.x - p.x))
      const a = Math.max(y0, Math.min(p.y, q.y)), z = Math.min(y1, Math.max(p.y, q.y))
      if (a > z) continue
      const at = (y: number) => (p.y === q.y ? p.x : p.x + ((y - p.y) / (q.y - p.y)) * (q.x - p.x))
      const [l, r] = (p.y === q.y ? [p.x, q.x] : [at(a), at(z)]).sort((u, v) => u - v)
      for (let i = Math.floor((l - 2) / CELL); i <= Math.floor((r + 2) / CELL); i++) out.push([i, j])
    }
    hits.sort((a, z) => a - z)
    for (let k = 0; k + 1 < hits.length; k += 2) for (let i = Math.floor(hits[k] / CELL); i <= Math.floor(hits[k + 1] / CELL); i++) out.push([i, j])
  }
  return [...new Map(out.map((c) => [c[0] * 4096 + c[1], c])).values()]
}
