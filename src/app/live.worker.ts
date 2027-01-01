import type { BodyData } from '../body/mesh'
import type { Rig } from '../body/rig'
import type { Draped } from '../drape/drape'
import { Shown, type Picture } from '../drape/shown'

/** Begins with a garment at rest, then one message per picture. Buffers travel back and forth, so nothing is copied. */
export type LiveStart = { data: BodyData; rig: Rig; body: Float32Array; draped: Draped; belts: [number, number][]; still: Float32Array }
export type LiveStep = { M: Float32Array; dt: number; still: boolean; out: Picture }
export type LiveAnswer = { ready: true } | { M: Float32Array; out: Picture; back: boolean; ms: number }

const scope = self as unknown as { onmessage: (e: MessageEvent<LiveStart | LiveStep>) => void; postMessage: (m: LiveAnswer, t?: Transferable[]) => void }
let shown: Shown | null = null
scope.onmessage = ({ data: q }) => {
  if ('draped' in q) { shown = new Shown(q.data, q.body, q.rig, q.draped, q.belts); shown.cloth.settle(q.still); return scope.postMessage({ ready: true }) }
  const t = performance.now(), back = shown!.step(q.M, q.dt, q.still, q.out)
  scope.postMessage({ M: q.M, out: q.out, back, ms: performance.now() - t }, [q.out.positions.buffer, q.out.normals.buffer, q.out.strain.buffer, q.out.gap.buffer])
}
