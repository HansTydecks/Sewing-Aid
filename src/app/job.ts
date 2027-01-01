import { baseLayer, solveBody, type Body } from '../body/solve'
import type { BodyData } from '../body/mesh'
import type { Measurements } from '../body/measurements'
import { drape, type DrapeInput, type Draped } from '../drape/drape'
import { drapeKit, type KitInput } from '../drape/kit'

export interface Job { id: number; m: Measurements; body: Body | null; input: DrapeInput | KitInput | null }
export type Answer =
  | { id: number; kind: 'body'; body: Body; layer: Float32Array }
  | { id: number; kind: 'drape'; draped: Draped; final: boolean }
  | { id: number; kind: 'error'; message: string }

/** The heavy part of a fitting: shape the body, then sew and drape the garment on it. */
export function runJob(d: BodyData, job: Job, answer: (a: Answer) => void) {
  const body = job.body ?? solveBody(d, job.m)
  if (!job.body) answer({ id: job.id, kind: 'body', body, layer: baseLayer(d, job.m.figure).edge })
  if (!job.input) return
  const first = (r: Draped) => answer({ id: job.id, kind: 'drape', draped: r, final: false })
  const draped = 'kit' in job.input ? drapeKit(job.input, d, body, first) : drape(job.input, d, body, job.input.collar ? undefined : first)
  answer({ id: job.id, kind: 'drape', draped, final: true })
}
