import type { BodyData } from '../body/mesh'
import { runJob, type Answer, type Job } from './job'

const scope = self as unknown as { onmessage: (e: MessageEvent) => void; postMessage: (m: Answer) => void }
let data: BodyData | null = null
scope.onmessage = (e: MessageEvent<{ data: BodyData } | { job: Job }>) => {
  if ('data' in e.data) { data = e.data.data; return }
  const { job } = e.data
  try { runJob(data!, job, (a) => scope.postMessage(a)) }
  catch (x) { scope.postMessage({ id: job.id, kind: 'error', message: String(x) }) }
}
