import type { LingerieDraft } from '../lingerie/draft'
import { lingerieGuide } from '../lingerie/guide'
import type { Lang, Machine } from '../../app/store'
import { cutting, type Cutting, type Lay } from '../../draw/layout'
import type { Picture } from '../../draw/prims'
import { cm, num, type Dict } from '../../i18n'
import type { StepContext, StepText } from '../../i18n/en'
import { bounds, pt } from '../../pattern/geom'
import { cutLine, type Cloth, type Piece } from '../../pattern/piece'
import type { TshirtDraft } from './draft'
import { pictures } from './pictures'

export interface Step extends StepText { id: string; picture?: Picture }
export interface Guide {
  materials: { text: string; more?: string }[]
  list: { no: number; name: string; cuts: string[] }[]
  cutting: { plan: Cutting; picture: Picture; text: string }
  stitch: string[]
  steps: Step[]
}

const SHRINK = 1.05
export const fabricLength = (c: Cutting) => Math.ceil(((c.length + 30) * SHRINK) / 100) * 100

/** What goes on the shirt fabric, one entry per cut through both layers. */
function lays(pieces: Piece[]): Lay[] {
  return pieces.flatMap((p) => p.cut.filter((c) => c.cloth === 'main').flatMap((c) => {
    const times = p.fold ? c.count : Math.ceil(c.count / 2)
    return Array.from({ length: times }, () => ({ id: p.id, no: p.no, poly: cutLine(p), grain: p.grain, label: p.labelAt, onFold: !!p.fold }))
  }))
}

export function buildGuide(d: TshirtDraft | LingerieDraft, t: Dict, lang: Lang, machine: Machine, fabricWidth: number): Guide {
  if ('cups' in d) {
    const plan = cutting(lays(d.pieces), fabricWidth * 10)
    return lingerieGuide(d, t, lang, machine, plan, pictures.cutting(plan, id => t.piece[id as Piece['id']], t.sew.fold), fabricLength(plan))
  }
  const o = d.options, bare = o.sleeve === 'none', len = (mm: number, digits = 1) => `${cm(lang, mm, digits)} cm`, over = machine === 'overlocker'
  const gap = d.buttons.length > 1 ? d.buttons[1] - d.buttons[0] : 0
  const c: StepContext = {
    over, sa: len(o.sa), placketSa: len(Math.min(o.sa, o.placketWidth / 2 - 4)), hem: len(o.hemDepth), band: len(o.bandWidth), ribbed: o.bandCloth === 'rib',
    placketWidth: len(o.placketWidth), placketLength: len(o.placketLength), top: o.overlap, buttons: d.buttons.length, buttonSize: `${num(lang, o.buttonSize)} mm`,
    buttonhole: `${num(lang, d.buttonhole)} mm`, firstButton: len(d.buttons[0] ?? 0), buttonGap: len(gap), sleeveLong: o.sleeve === 'long', roll: o.neckline === 'roll', stand: o.neckline === 'roll' || o.neckline === 'high',
    sleeveless: bare, hemBody: o.hemStyle === 'hem', hemSleeve: !bare && o.cuffStyle === 'hem', ribBody: o.hemStyle === 'rib', ribSleeve: !bare && o.cuffStyle === 'rib',
    bodyRib: len(o.hemRib), sleeveRib: len(o.cuffRib), armBand: len(d.finished.armBand),
  }
  const G = t.guide, steps: Step[] = [], add = (id: string, s: StepText, picture?: Picture) => steps.push({ id, ...s, picture })
  const plan = cutting(lays(d.pieces), fabricWidth * 10), plan_ = pictures.cutting(plan, (id) => t.piece[id as Piece['id']], t.sew.fold)

  add('prepare', G.prepare())
  add('cut', G.cut(c))
  if (o.placket) {
    add('interface', G.interface(c), pictures.interface(d))
    add('placketCut', G.placketCut(c), pictures.placket(d, 'cut'))
    add('placketSew', G.placketSew(c), pictures.placket(d, 'sew'))
    if (!o.collar) add('placketTurn', G.placketTurn(c), pictures.placket(d, 'turn'))
  }
  add('shoulders', G.shoulders(c), pictures.shoulders(d))
  if (o.collar) {
    add('collarMake', G.collarMake(c), pictures.collarMake(d))
    add('collarSew', G.collarSew(c), pictures.neckline(d))
    add('placketTurn', G.placketTurn(c), pictures.placket(d, 'turn'))
  } else {
    const v = o.neckline === 'v'
    add('band', o.placket ? G.bandFlat(c) : v ? G.bandV(c) : c.stand ? G.standLoop(c) : G.bandLoop(c), pictures.band(d))
    add('bandSew', o.placket ? G.bandSewFlat(c) : v ? G.bandSewV(c) : G.bandSew(c), pictures.neckline(d))
  }
  if (!bare) add('sleeves', G.sleeves(c), pictures.sleeve(d))
  add('sides', bare ? G.sidesPlain(c) : G.sides(c), pictures.sides(d))
  if (bare) add('armbands', G.armbands(c), pictures.armbands(d))
  if (c.ribBody || c.ribSleeve) add('ribs', G.ribs(c), pictures.ribs(d))
  if (c.hemBody || c.hemSleeve) add('hems', G.hems(c), pictures.hems(d))
  if (o.placket) add('buttons', G.buttons(c), pictures.buttons(d, (mm) => len(mm)))
  add('finish', G.finish(), pictures.done(d))

  const box = (id: string) => { const b = bounds(cutLine(d.pieces.find((p) => p.id === id)!)); return pt(b.x1 - b.x0, b.y1 - b.y0) }
  const S = t.sew, materials: Guide['materials'] = [{ text: S.fabric(num(lang, fabricLength(plan) / 1000, 1), num(lang, fabricWidth), o.cloth === 'sweat'), more: S.fabricMore(num(lang, o.stretch)) }]
  // Ribbing stretches crosswise, so all strips lie across it, one below the other. Cuffs and armhole bands go side by side.
  const ribs = d.pieces.filter((p) => p.cut.some((q) => q.cloth === 'rib')).map((p) => { const b = box(p.id), n = p.fold ? 1 : 2; return { w: b.x * 2 + (n - 1) * 10, h: b.y } })
  if (ribs.length) materials.push({ text: S.ribbing(num(lang, Math.ceil(Math.max(...ribs.map((r) => r.w)) / 10 + 1), 0), num(lang, Math.ceil(ribs.reduce((s, r) => s + r.h + 10, 0) / 10), 0)) })
  if (o.placket) {
    const p = box('placket'), k = o.collar ? box('collar') : pt(0, 0)
    const w = Math.max(2 * p.x, 2 * k.x), h = p.y + k.y
    materials.push({ text: S.interfacing(`${num(lang, Math.ceil(w / 10 + 1), 0)} × ${num(lang, Math.ceil(h / 10 + 1), 0)}`) }, { text: S.buttons(o.buttonCount, num(lang, o.buttonSize)) })
  }
  materials.push({ text: over ? S.overThread : S.thread }, { text: S.needle(o.cloth === 'sweat') }, { text: S.twin })
  if (over) materials.splice(-2, 0, { text: S.thread })
  if (o.collar) materials.push({ text: S.tape })

  return {
    materials, steps, stitch: [S.stitch[machine]],
    list: d.pieces.map((p) => ({ no: p.no, name: t.piece[p.id], cuts: p.cut.map((q) => t.cut(q.count, t.cloth[q.cloth as Cloth], !!p.fold, !!q.pair)) })),
    cutting: { plan, picture: plan_, text: plan.single ? S.layoutOne : S.layout },
  }
}
