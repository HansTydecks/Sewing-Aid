import type { Figure } from './measurements'

/** Body coordinates: mm, y up, z towards the viewer, +x is the figure's left side. */
export interface Morph { index: Uint16Array; delta: Float32Array }
export interface FigureData { base: Float32Array; morphs: Record<string, [Morph, Morph]> }
export interface BodyData {
  /** Surface vertices; landmark points follow after them in every position array. */
  vertices: number
  landmarks: string[]
  triangles: Uint16Array
  figures: Record<Figure, FigureData>
}

interface RawMorph { count: number; scale: number; index: number; delta: number }
interface Meta {
  vertices: number; landmarks: string[]; triangles: { count: number; offset: number }
  figures: Record<Figure, { base: number; morphs: Record<string, [RawMorph, RawMorph]> }>
}

export function decodeBody(meta: Meta, buf: ArrayBuffer): BodyData {
  const total = meta.vertices + meta.landmarks.length
  const cache = new Map<number, Morph>()
  const morph = (m: RawMorph): Morph => {
    const hit = cache.get(m.delta)
    if (hit) return hit
    const raw = new Int16Array(buf, m.delta, m.count * 3)
    const out = { index: new Uint16Array(buf, m.index, m.count), delta: Float32Array.from(raw, (v) => v * m.scale) }
    cache.set(m.delta, out)
    return out
  }
  const fig = (f: Figure): FigureData => ({
    base: new Float32Array(buf, meta.figures[f].base, total * 3),
    morphs: Object.fromEntries(Object.entries(meta.figures[f].morphs).map(([k, [a, b]]) => [k, [morph(a), morph(b)]])),
  })
  return {
    vertices: meta.vertices, landmarks: meta.landmarks,
    triangles: new Uint16Array(buf, meta.triangles.offset, meta.triangles.count),
    figures: { female: fig('female'), male: fig('male') },
  }
}

export async function loadBody(base: string): Promise<BodyData> {
  const [meta, buf] = await Promise.all([
    fetch(base + 'body.json').then((r) => r.json()), fetch(base + 'body.bin').then((r) => r.arrayBuffer()),
  ])
  return decodeBody(meta, buf)
}

/** Applies shape weights. Negative weights use the "less" target, positive the "more" target; past 1 they extrapolate. */
export function shape(fig: FigureData, w: Record<string, number>, out = new Float32Array(fig.base.length)): Float32Array {
  out.set(fig.base)
  for (const k in w) {
    const v = w[k]
    if (!v || !fig.morphs[k]) continue
    const m = fig.morphs[k][v < 0 ? 0 : 1], a = Math.abs(v)
    for (let i = 0; i < m.index.length; i++) {
      const o = m.index[i] * 3
      out[o] += a * m.delta[i * 3]; out[o + 1] += a * m.delta[i * 3 + 1]; out[o + 2] += a * m.delta[i * 3 + 2]
    }
  }
  return out
}

export function landmark(d: BodyData, pos: Float32Array, name: string): [number, number, number] {
  const i = d.landmarks.indexOf(name)
  if (i < 0) throw new Error('No landmark ' + name)
  const o = (d.vertices + i) * 3
  return [pos[o], pos[o + 1], pos[o + 2]]
}
