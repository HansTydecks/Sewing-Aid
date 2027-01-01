export const motifs = ['plain', 'floral', 'vine', 'deco'] as const
export const placements = ['all', 'edge', 'side'] as const
export const accents = ['none', 'bow', 'pearl'] as const
export interface Lace {
  motif: (typeof motifs)[number]
  placement: (typeof placements)[number]
  accent: (typeof accents)[number]
  repeat: number
  scallops: boolean
  thread: string
  pair: boolean
}
export const initialLace: Lace = {
  motif: 'floral',
  placement: 'all',
  accent: 'pearl',
  repeat: 58,
  scallops: true,
  thread: '#ffe1cb',
  pair: false,
}
export function readLace(raw?: Partial<Lace>): Lace {
  const d = initialLace
  return {
    motif: raw?.motif && motifs.includes(raw.motif) ? raw.motif : d.motif,
    placement: raw?.placement && placements.includes(raw.placement) ? raw.placement : d.placement,
    accent: raw?.accent && accents.includes(raw.accent) ? raw.accent : d.accent,
    repeat: typeof raw?.repeat === 'number' && raw.repeat >= 32 && raw.repeat <= 96 ? raw.repeat : d.repeat,
    thread: typeof raw?.thread === 'string' && /^#[a-f0-9]{6}$/i.test(raw.thread) ? raw.thread : d.thread,
    scallops: typeof raw?.scallops === 'boolean' ? raw.scallops : d.scallops,
    pair: raw?.pair === true,
  }
}

/** One continuous edge measurement per side before elastic reduction. */
export function trimRun(d: import('./draft').LingerieDraft) {
  const [a, b] = d.bindingLengths
  const factor = 1 - d.options.binding / 100
  return d.cups ? (2 * (a + b)) / factor : d.finished.topEdge + 2 * d.finished.legOpening
}
