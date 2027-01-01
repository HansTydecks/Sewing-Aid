import type { DrapeInput } from '../../drape/drape'
import type { TshirtDraft } from './draft'

export const drapeInput = (d: TshirtDraft): DrapeInput => ({
  shell: d.shell, seams: d.seams, nape: 22, armholeDepth: d.finished.armholeDepth,
  hemDepth: d.options.hemDepth,
  collar: d.collarShell ? { edges: d.collarShell, height: d.options.collarHeight } : null,
  stretch: d.options.stretch, bandSoft: d.options.bandCloth === 'rib' ? 0.35 : 0.8,
})
