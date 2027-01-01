import type { Lang, Machine } from '../../app/store'
import { nest, type Cut } from '../../draw/layout'
import { cm, num, type Dict } from '../../i18n'
import type { SkirtContext, StepText } from '../../i18n/en'
import { bounds } from '../../pattern/geom'
import { cutLine, type Cloth } from '../../pattern/piece'
import { cuttingPicture } from '../drawing'
import type { Guide, Step } from '../types'
import type { SkirtDraft } from './draft'
import { isKnit, isRound } from './options'
import { skirtPictures as P } from './pictures'

const SHRINK = 1.05

export function buildSkirtGuide(d: SkirtDraft, t: Dict, lang: Lang, machine: Machine, fabricWidth: number): Guide {
  const o = d.options, len = (mm: number, digits = 1) => `${cm(lang, mm, digits)} cm`, over = machine === 'overlocker', knit = isKnit(o.cloth), firm = o.closing !== 'elastic'
  const c: SkirtContext = {
    over, knit, firm, closing: o.closing, sa: len(o.sa), centreSa: len(Math.max(o.sa, 20)), hem: len(o.hemDepth), band: len(o.bandHeight),
    darts: d.pieces.some((p) => p.marks.some((m) => m.kind === 'dart')), split: d.split, tiers: o.shape === 'tiers' ? d.pieces.length - 1 : 0, gathered: d.pieces.some((p) => p.gathered), ruffle: o.ruffle > 0,
    slit: len(o.slit), slitAt: o.slit ? (o.closing === 'zip' ? 'back' : 'side') : null, round: isRound(o.shape),
    zip: len(d.zip), elastic: len(d.elastic), elasticWidth: len(Math.max(10, o.bandHeight - 5)), facing: len(2 * d.overlap),
    top: o.overlap, buttons: d.buttons.length + 1, buttonSize: `${num(lang, o.buttonSize)} mm`, buttonhole: `${num(lang, d.buttonhole)} mm`, firstButton: len(d.buttons[0] ?? 0), buttonGap: len(d.buttons.length > 1 ? d.buttons[1] - d.buttons[0] : 0),
  }
  const G = t.guide, steps: Step[] = [], add = (id: string, s: StepText, picture?: Step['picture']) => steps.push({ id, ...s, picture })
  const cuts: Cut[] = d.pieces.flatMap((p) => p.cut.filter((q) => q.cloth === 'main').map((q) => ({ id: p.id, no: p.no, poly: cutLine(p), grain: p.grain, label: p.labelAt, onFold: !!p.fold, count: q.count })))
  const plan = nest(cuts, fabricWidth * 10), cutting = cuttingPicture(plan, (id) => t.piece[id as 'front'], t.sew.fold)

  add('prepare', G.prepare())
  add('cut', G.skirtCut(c), cutting)
  if (firm) add('interface', G.skirtInterface(c), P.interface(d))
  if (c.tiers) {
    add('tierRings', G.tierRings(c), P.gather(d))
    add('tierJoin', G.tierJoin(c), P.joined(d))
  } else {
    if (c.darts) add('darts', G.darts(), P.darts(d))
    if (c.split) add('centreSeams', G.centreSeams(c), P.centre(d, false))
    if (o.closing === 'zip') add('zipSeam', G.zipSeam(c), P.centre(d, true))
    if (o.closing === 'buttons') add('frontEdge', G.frontEdge(c), P.frontEdge(d))
    add('sides', G.skirtSides(c), P.sides(d))
  }
  if (o.closing === 'elastic') { add('band', G.bandElastic(c), P.band(d)); add('elastic', G.elastic(c), P.elastic(d)) }
  if (o.closing === 'zip') { add('band', G.bandZip(c), P.band(d)); add('zip', G.zip(c), P.zip(d)) }
  if (o.closing === 'buttons') add('band', G.bandButtons(c), P.band(d))
  if (c.ruffle) add('ruffle', G.ruffleSew(c), P.gather(d))
  if (c.slitAt) add('slit', G.slit(c), P.slit(d))
  add('hem', G.skirtHem(c), P.hem(d))
  if (o.closing === 'buttons') add('buttons', G.skirtButtons(c), P.buttons(d, (mm) => len(mm)))
  add('finish', G.finish(), P.done(d))

  const S = t.sew, K = S.skirt, box = (id: string) => { const b = bounds(cutLine(d.pieces.find((p) => p.id === id)!)); return { w: b.x1 - b.x0, h: b.y1 - b.y0 } }
  const amount = Math.ceil(((plan.length + 30) * SHRINK) / 100) * 100
  const materials: Guide['materials'] = [{ text: K.fabric(num(lang, amount / 1000, 1), num(lang, fabricWidth), K.cloth[o.cloth]), more: knit ? S.fabricMore(num(lang, o.stretch)) : K.woven }]
  if (!firm) materials.push({ text: K.elastic(c.elasticWidth, c.elastic) })
  if (firm) {
    const b = box('band'), area = 2 * b.w, h = b.h + (o.closing === 'buttons' ? 2 * (2 * d.overlap + 10) : 0), w = Math.max(area, o.closing === 'buttons' ? d.finished.length + 40 : 0)
    materials.push({ text: K.interfacing(`${num(lang, Math.ceil(w / 10), 0)} × ${num(lang, Math.ceil(h / 10 + 1), 0)}`) })
  }
  if (o.closing === 'zip') materials.push({ text: K.zip(c.zip) }, { text: K.zipFoot })
  if (o.closing === 'buttons') materials.push({ text: S.buttons(c.buttons, num(lang, o.buttonSize)) })
  materials.push({ text: S.thread }, ...(over ? [{ text: S.overThread }] : []), { text: K.needle[o.cloth] }, ...(knit ? [{ text: S.twin }] : []))

  return {
    materials, steps, stitch: [knit ? S.stitch[machine] : K.stitch[machine]],
    list: d.pieces.map((p) => ({ no: p.no, name: t.piece[p.id as 'front'], cuts: p.cut.map((q) => t.cut(q.count, t.cloth[q.cloth as Cloth], !!p.fold, !!q.pair)) })),
    cutting: { plan, picture: cutting, text: [plan.open ? K.open : plan.single ? K.single : K.double, ...(plan.turned ? [K.turned] : [])].join(' ') },
  }
}
