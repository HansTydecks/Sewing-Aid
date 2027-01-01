import { pt, type Pt } from '../pattern/geom'

/** Colour roles. Screen, SVG and PDF each map them to real colours. */
export type Tone = 'ink' | 'soft' | 'faint' | 'sew' | 'paper' | 'right' | 'wrong' | 'rib' | 'iron' | 'pin'
export type Prim =
  | { k: 'line'; pts: Pt[]; close?: boolean; stroke?: Tone; w?: number; dash?: number[]; fill?: Tone }
  | { k: 'text'; at: Pt; s: string; size: number; tone?: Tone; anchor?: 'start' | 'middle' | 'end'; angle?: number; bold?: boolean }
  | { k: 'dot'; at: Pt; r: number; stroke?: Tone; w?: number; fill?: Tone }

export interface Picture { prims: Prim[]; w: number; h: number }

export const PALETTE: Record<Tone, string> = {
  ink: '#16211d', soft: '#5f6d67', faint: '#b9c4be', sew: '#d81e4a', paper: '#ffffff', right: '#8cc7b4', wrong: '#e3efe9', rib: '#f2c230', iron: '#c9b5e8', pin: '#1f6fd0',
}

export const move = (p: Prim[], dx: number, dy: number, s = 1): Prim[] => p.map((q) => {
  const m = (a: Pt) => pt(a.x * s + dx, a.y * s + dy)
  if (q.k === 'line') return { ...q, pts: q.pts.map(m), w: (q.w ?? 0.3) * s, dash: q.dash?.map((d) => d * s) }
  if (q.k === 'text') return { ...q, at: m(q.at), size: q.size * s }
  return { ...q, at: m(q.at), r: q.r * s, w: (q.w ?? 0.3) * s }
})

/** Turns a drawing a quarter clockwise about the origin. */
export const quarter = (p: Prim[]): Prim[] => p.map((q) => {
  const m = (a: Pt) => pt(-a.y, a.x)
  if (q.k === 'line') return { ...q, pts: q.pts.map(m) }
  if (q.k === 'text') return { ...q, at: m(q.at), angle: (q.angle ?? 0) + 90 }
  return { ...q, at: m(q.at) }
})

const n = (v: number) => (Math.round(v * 1000) / 1000).toString()
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
export const pathOf = (pts: Pt[], close?: boolean) => pts.map((p, i) => (i ? 'L' : 'M') + n(p.x) + ' ' + n(p.y)).join('') + (close ? 'Z' : '')

export function toSvg(prims: Prim[], colour: (t: Tone) => string = (t) => PALETTE[t], font = 'Helvetica, Arial, sans-serif'): string {
  return prims.map((p) => {
    if (p.k === 'line') return `<path d="${pathOf(p.pts, p.close)}" fill="${p.fill ? colour(p.fill) : 'none'}"${p.stroke ? ` stroke="${colour(p.stroke)}" stroke-width="${n(p.w ?? 0.3)}" stroke-linejoin="round" stroke-linecap="${p.dash ? 'butt' : 'round'}"${p.dash ? ` stroke-dasharray="${p.dash.map(n).join(' ')}"` : ''}` : ''}/>`
    if (p.k === 'dot') return `<circle cx="${n(p.at.x)}" cy="${n(p.at.y)}" r="${n(p.r)}" fill="${p.fill ? colour(p.fill) : 'none'}"${p.stroke ? ` stroke="${colour(p.stroke)}" stroke-width="${n(p.w ?? 0.3)}"` : ''}/>`
    return `<text x="${n(p.at.x)}" y="${n(p.at.y)}" font-family="${font}" font-size="${n(p.size)}"${p.bold ? ' font-weight="700"' : ''} text-anchor="${p.anchor ?? 'start'}" fill="${colour(p.tone ?? 'ink')}"${p.angle ? ` transform="rotate(${n(p.angle)} ${n(p.at.x)} ${n(p.at.y)})"` : ''}>${esc(p.s)}</text>`
  }).join('')
}

/** Rough width of a line of text, good enough for wrapping labels. */
export const textWidth = (s: string, size: number) => s.length * size * 0.52
export function wrap(s: string, size: number, width: number): string[] {
  const out: string[] = []
  let line = ''
  for (const w of s.split(' ')) {
    if (line && textWidth(line + ' ' + w, size) > width) { out.push(line); line = w } else line = line ? line + ' ' + w : w
  }
  return line ? [...out, line] : out
}
