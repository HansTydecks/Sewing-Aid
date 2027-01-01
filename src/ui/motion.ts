import type { LiveAnswer, LiveStart, LiveStep } from '../app/live.worker'
import type { BodyData } from '../body/mesh'
import type { Move } from '../body/moves'
import type { Rig } from '../body/rig'
import type { Body } from '../body/solve'
import type { Draped } from '../drape/drape'
import type { Picture } from '../drape/shown'
import { bodyOf, type Bones } from './bones'

/** What has to be drawn for one moment: the bones, and the cloth that belongs to them (null: nothing is draped). */
export type Moment = (M: Float32Array, cloth: Picture | null) => void

/** Runs the movement. The cloth is calculated in the background; figure and cloth are always shown together. */
export class Motion {
  playing = true
  slow = false
  /** Milliseconds the last piece of cloth took, for curious people and for tests. */
  ms = 0
  private worker: Worker | null = null
  private ready = true
  private busy = false
  private spare: Picture | null = null
  private last = 0
  private still: Float32Array | null = null
  private wear: { draped: Draped; belts: [number, number][] } | null = null
  private data: BodyData | null = null; private rig: Rig | null = null; private body: Float32Array | null = null
  /** Whether the finished drape is on show again after a movement. */
  private home = true
  private wanted: Move = 'measure'

  constructor(readonly bones: Bones, private show: Moment, private redraw: () => void, private tell: (waiting: boolean) => void) {}

  bind(d: BodyData, rig: Rig, b: Body) {
    this.data = d; this.rig = rig; this.body = bodyOf(d, b)
    this.bones.bind(rig, b)
    this.still = this.bones.player!.mover.matrices(this.bones.player!.pose)
    this.restart()
  }
  /** Another garment, or none. Its cloth is only prepared when the figure is to move. */
  dress(draped: Draped | null, belts: [number, number][]) {
    if ((draped ?? null) === (this.wear?.draped ?? null)) return
    this.wear = draped?.sim ? { draped, belts } : null
    this.restart()
  }
  private restart() {
    this.stop()
    this.bones.player?.reset()
    if (this.still) this.bones.set(this.still)
    this.home = true
    this.go(this.wanted)
  }
  private stop() { this.worker?.terminate(); this.worker = null; this.ready = true; this.busy = false; this.spare = null; this.last = 0; this.now = null; this.tell(false) }

  go(m: Move) {
    this.wanted = m
    const p = this.bones.player
    if (!p) return
    if (m !== 'measure') this.home = false
    p.go(m)
    if (m !== 'measure' && this.wear && !this.worker) this.start()
    this.redraw()
  }
  private start() {
    const { wear, data, rig, body, still } = this
    if (!wear || !data || !rig || !body || !still) return
    try {
      const w = new Worker(new URL('../app/live.worker.ts', import.meta.url), { type: 'module' }), n = wear.draped.positions.length / 3
      this.worker = w; this.ready = false; this.tell(true)
      this.spare = { positions: new Float32Array(n * 3), normals: new Float32Array(n * 3), strain: new Float32Array(n), gap: new Float32Array(n) }
      w.onmessage = ({ data: a }: MessageEvent<LiveAnswer>) => {
        if (this.worker !== w) return
        if ('ready' in a) { this.ready = true; this.tell(false); this.redraw(); return }
        this.busy = false; this.ms = a.ms; this.spare = a.out
        this.bones.set(a.M); this.now = a.M
        this.show(a.M, a.out)
        if (a.back) this.home = true
        // If there is time left, the next picture waits for the screen; otherwise it is begun at once.
        if (performance.now() - this.last > 13) this.next(performance.now())
        this.redraw()
      }
      // Without background work the figure still moves; only the cloth keeps its finished shape.
      w.onerror = (e) => { e.preventDefault(); if (this.worker === w) { this.stop(); this.wear = null; this.redraw() } }
      const first: LiveStart = { data, rig, body, draped: { ...wear.draped }, belts: wear.belts, still }
      w.postMessage(first)
    } catch { this.worker = null; this.ready = true; this.tell(false) }
  }

  private next(now: number): boolean {
    const p = this.bones.player
    if (!p || !this.playing || !this.ready || (this.busy && this.worker) || (p.still && this.home) || document.hidden) { if (!this.busy) this.last = 0; return false }
    // A device that cannot keep up gets slow motion instead of jumps.
    const dt = Math.min(1 / 30, Math.max(1 / 240, this.last ? (now - this.last) / 1000 : 1 / 60)) * (this.slow ? 0.25 : 1), M = p.peek(dt)
    this.last = now
    if (this.worker && this.spare) {
      const q: LiveStep = { M, dt, still: p.still, out: this.spare }
      this.busy = true; this.spare = null
      this.worker.postMessage(q, [q.out.positions.buffer, q.out.normals.buffer, q.out.strain.buffer, q.out.gap.buffer])
      p.keep()
      return false
    }
    this.bones.set(M); this.now = M; this.show(M, null); p.keep()
    if (p.still) this.home = true
    return true
  }
  /** Shows the present moment once more, after the garment was drawn anew. */
  again() { if (this.home || !this.now || this.busy) return; if (!this.worker || this.spare) this.show(this.now, this.worker ? this.spare : null) }
  private now: Float32Array | null = null
  /** Called before every picture; true asks for another one. */
  advance(now: number): boolean { return this.next(now) }
  /** Nothing is moving and the finished drape is on show. */
  get resting() { return this.home }
  dispose() { this.stop() }
}
