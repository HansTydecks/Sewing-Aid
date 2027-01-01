import { loadBody, type BodyData } from '../body/mesh'
import type { Measurements } from '../body/measurements'
import type { Body } from '../body/solve'
import type { DrapeInput, Draped } from '../drape/drape'
import { NOTHING, type KitInput } from '../drape/kit'
import { drapeOf, type Drapable } from '../garments'
import { runJob, type Answer, type Job } from './job'

export interface FittingState {
  data: BodyData | null
  body: { body: Body; layer: Float32Array; m: Measurements } | null
  /** The last garment that was draped, with the draft it came from. */
  garment: { draped: Draped; draft: Drapable; key: string } | null
  busy: false | 'body' | 'garment'
  failed: 'load' | 'fit' | null
}

const shapeKey = (i: DrapeInput | KitInput) => JSON.stringify(i, (k, v) => (k === 'sa' ? undefined : typeof v === 'number' ? Math.round(v * 100) / 100 : v))

/** Keeps the 3D fitting up to date. New requests replace running ones; the last result stays on show meanwhile. */
export class Fitting {
  state: FittingState = { data: null, body: null, garment: null, busy: 'body', failed: null }
  private worker: Worker | null = null
  private working = false
  private inline = false
  private id = 0
  private timer = 0
  /** Without a draft only the body is wanted. */
  private wanted: { m: Measurements; draft: Drapable | null; bend:number } | null = null
  private running = ''
  private bodies = new Map<string, NonNullable<FittingState['body']>>()
  private listeners = new Set<() => void>()

  constructor(base: string) {
    loadBody(base).then((data) => { this.set({ data }); this.start() }).catch(() => this.set({ failed: 'load', busy: false }))
  }

  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f) } }
  snapshot = () => this.state
  private set(s: Partial<FittingState>) { this.state = { ...this.state, ...s }; this.listeners.forEach((f) => f()) }

  want(m: Measurements, draft: Drapable | null, bend=1) {
    this.wanted = { m, draft, bend }
    clearTimeout(this.timer)
    this.timer = window.setTimeout(() => this.start(), this.state.body ? 300 : 0)
  }

  private start() {
    const { data } = this.state, w = this.wanted
    if (!data || !w) return
    const mk = JSON.stringify(w.m), raw = w.draft ? drapeOf(w.draft) : null
    // Keep material stretch and the cut fixed while varying bending rigidity.
    const soften=(part:DrapeInput)=>({...part,body:part.body*w.bend})
    const input=raw && ('kit' in raw?{...raw,parts:raw.parts.map(soften)}:soften(raw))
    const key = mk + (input ? shapeKey(input) : 'body')
    if (this.running === key) return
    const known = this.bodies.get(mk)
    if (known && this.state.body !== known) this.set({ body: known })
    if (!input && known) {
      this.stop()
      this.running = ''
      // Hats, belts and tight garments are laid directly on the figure, without draping.
      return this.set({ garment: w.draft?.base === 'kit' ? { draped: NOTHING, draft: w.draft, key } : null, busy: false, failed: null })
    }
    if (w.draft && this.state.garment?.key === key) {
      // Only colours, buttons or allowances changed: the drape is still right.
      this.stop()
      this.running = ''
      return this.set({ garment: { ...this.state.garment, draft: w.draft }, busy: false })
    }
    this.stop()
    const id = ++this.id
    this.running = key
    this.set({ busy: known ? 'garment' : 'body', failed: null })
    const job: Job = { id, m: w.m, body: known?.body ?? null, input }
    const answer = (a: Answer) => {
      if (a.id !== this.id) return
      if (a.kind === 'body') {
        const body = { body: a.body, layer: a.layer, m: w.m }
        this.bodies.set(mk, body)
        if (this.bodies.size > 12) this.bodies.delete(this.bodies.keys().next().value!)
        // A garment draped on another body would not match the new one.
        if (!input) { this.working = false; this.running = '' }
        this.set({ body, garment: !input && w.draft?.base === 'kit' ? { draped: NOTHING, draft: w.draft, key } : null, busy: input ? 'garment' : false })
      } else if (a.kind === 'drape') {
        // The first rough shape is only worth showing when there is nothing better on screen.
        if (w.draft && (a.final || !this.state.garment)) this.set({ garment: { draped: a.draped, draft: w.draft, key: a.final ? key : '' } })
        if (a.final) { this.working = false; this.running = ''; this.set({ busy: false }) }
      } else { this.working = false; this.running = ''; this.set({ busy: false, failed: 'fit' }) }
    }
    this.send(data, job, answer)
  }

  private stop() {
    if (!this.working) return
    this.worker?.terminate()
    this.worker = null
    this.working = false
    this.id++
  }

  private send(data: BodyData, job: Job, answer: (a: Answer) => void) {
    this.working = true
    if (!this.inline && !this.worker) {
      try {
        this.worker = new Worker(new URL('./fit.worker.ts', import.meta.url), { type: 'module' })
        this.worker.postMessage({ data })
      } catch { this.inline = true }
    }
    if (this.inline || !this.worker) {
      // No workers here: the page freezes briefly, but the fitting still works.
      setTimeout(() => { if (job.id === this.id) try { runJob(data, job, answer) } catch (x) { answer({ id: job.id, kind: 'error', message: String(x) }) } }, 30)
      return
    }
    this.worker.onmessage = (e: MessageEvent<Answer>) => answer(e.data)
    this.worker.onerror = (e) => {
      e.preventDefault()
      this.worker?.terminate(); this.worker = null; this.inline = true
      if (job.id === this.id) this.send(data, job, answer)
    }
    this.worker.postMessage({ job })
  }
}
