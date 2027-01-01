import type { DrapeInput } from '../../drape/drape'
import { add, along, bezier, bounds, clamp, length, lerp, mul, pt, sub, unit, type Pt } from '../../pattern/geom'
import { cutLine, edge, type Cloth, type Edge, type Mark, type Notch, type Piece } from '../../pattern/piece'
import type { Check, Draft, Seam } from '../types'
import type { Wearer } from './body'
import { CLOTHS, type ClothInfo, type KitOptions, type Say } from './options'

export type Tint = 'main' | 'trim' | 'dark' | 'lining'
/** Things drawn onto the finished garment in 3D. Panel coordinates are those of the pattern. */
export type Extra =
  | { k: 'patch'; panel: string; poly: Pt[]; tint?: Tint; lift?: number; plain?: boolean }
  | { k: 'line'; panel: string; pts: Pt[]; seam?: boolean }
  | { k: 'buttons'; panel: string; at: Pt[]; size: number; slot: number; across?: boolean; toggle?: boolean }
  | { k: 'zip'; panel: string; pts: Pt[] }
  /** y is the distance below the neck point (upper garments) or the waist (lower ones). */
  | { k: 'belt'; y: number; h: number; tint?: Tint; knot?: 'front' | 'back'; buckle?: boolean; from: 'neck' | 'waist' }
  | { k: 'hood'; face: number; roomy: number; tint?: Tint }
  | { k: 'ruff'; h: number; full: number; tint?: Tint }
  | { k: 'bow'; panel: string; at: Pt; w: number; tint?: Tint }
  /** Runs over the shoulder from a height on the front to one on the back, x from the middle. */
  | { k: 'strap'; x: number; back?: number; from: number; to: number; w: number; lift: number; tint?: Tint; buckle?: boolean; neck?: boolean; level?: { front: number; back: number; side: number } }
  | { k: 'lacing'; panel: string; x: number; y0: number; y1: number; gap: number }

/** Tight garments follow the skin. Upper edges are measured in mm down from the neck point of the shoulder, lower ones in mm up from the floor. */
export interface Skin {
  lift: number
  tint?: Tint
  top:
    | { kind: 'level'; front: number; back: number; /** Dip in the middle of the front, and how far the sides lie lower. */ dip?: number; side?: number }
    | { kind: 'floor'; front: number; back: number }
    | { kind: 'neck'; drop: number; dropBack: number; wide: number; strap: number; armhole: number; halter?: boolean }
  low: { kind: 'level'; from: 'neck' | 'floor'; at: number } | { kind: 'brief'; side: number; gusset: number; front: number; back: number }
  /** Length along the arm. */
  sleeve?: number
  /** Seams: shares of a quarter turn from the middle to the side, in front and back. */
  seams?: number[]
  /** Only a stretch of both arms (mm from the wrist, towards the elbow) or legs (mm from the floor) is covered. */
  limb?: { part: 'arm' | 'leg'; from: number; to: number; /** Shoes: share of the foot, from the toes, that is covered on top. */ open?: number }
}
/** Cloth hung or wrapped round the figure in an even curve: aprons, capes, corsets, wrapped cloths. Heights from the floor. */
export interface Hull {
  from: number; to: number
  /** Share of a full turn that is covered, and where its middle lies (0 front, 0.5 back). */
  span: number; at?: number
  gap: number; flare?: number; folds?: number
  /** Width at the lower edge compared with the upper one. */
  taper?: number
  /** The lower edge drops by this much towards one side, or to a point in front. */
  slant?: number; point?: number; dip?: number
  tint?: Tint; lines?: boolean | number; arms?: boolean; lift?: number; lace?: 'front' | 'back'; band?: number
}

export interface Scene {
  drapes: DrapeInput[]
  skins: Skin[]
  hulls: Hull[]
  /** Stand-alone shapes: hats, scarves, gloves, bags. */
  form?: { name: string; v: number[] }
  extras: Extra[]
  /** Shown without the figure. */
  alone: boolean
  focus: 'upper' | 'lower' | 'whole' | 'head' | 'neck' | 'hands' | 'feet' | 'object'
}

export interface Show { pieces: string[]; edges?: string[] }
export interface KitStep { at: number; id: string; title: Say; text: Say[]; show?: Show; tip?: Say; done?: boolean }
export interface Need { text: Say; more?: Say }
/** The garment laid flat, for pictures: shapes from back to front. */
export interface Flat { poly: Pt[]; fill: 'right' | 'wrong' | 'rib' | 'paper' | 'pin'; lines?: Pt[][]; sewn?: Pt[][]; dots?: { at: Pt; r: number }[]; open?: boolean }

export interface KitDraft extends Draft {
  base: 'kit'
  options: KitOptions
  wearer: Wearer
  scene: Scene
  steps: KitStep[]
  needs: Need[]
  flat: Flat[]
}

/** A length inside a sentence. It is written in the reader's number format when the guide is made. */
export const mm = (v: number) => `⟦${Math.round(v * 10) / 10}⟧`

export const line = (name: string, a: Pt, b: Pt, sa: number, hem = false): Edge => ({ name, pts: [a, b], sa, hem })
export const curve = (name: string, pts: Pt[], sa: number, hem = false): Edge => ({ name, pts, sa, hem })
export const mirrorPanel = (e: Edge[], rename = (n: string) => n): Edge[] => [...e].reverse().map((x) => ({ ...x, name: rename(x.name), pts: [...x.pts].reverse().map((q) => pt(-q.x, q.y)) }))
export const flipX = (p: Pt[]) => p.map((q) => pt(-q.x, q.y))
/** Both halves of a shape whose half runs from the middle outwards and back to the middle. */
export const whole = (half: Pt[]) => [...half, ...flipX(half).reverse()]

interface PieceExtra { name: Say; fold?: string; cut?: Piece['cut']; count?: number; cloth?: Cloth; pair?: boolean; grain?: [Pt, Pt]; notches?: Notch[]; marks?: Mark[]; labelAt?: Pt; gathered?: boolean }

/** Collects everything one garment consists of while the blocks add to it. */
export class Build {
  pieces: Piece[] = []
  checks: Check[] = []
  steps: KitStep[] = []
  needs: Need[] = []
  finished: Record<string, number> = {}
  flat: Flat[] = []
  scene: Scene = { drapes: [], skins: [], hulls: [], extras: [], alone: false, focus: 'upper' }
  readonly cloth: ClothInfo

  constructor(readonly w: Wearer, readonly o: KitOptions, /** Fabric width in mm. */ readonly fabric: number) {
    this.cloth = CLOTHS[o.cloth]
  }

  piece(id: string, edges: Edge[], x: PieceExtra): Piece {
    const b = bounds(edges.flatMap((e) => e.pts)), w = b.x1 - b.x0, h = b.y1 - b.y0, upright = h > 60
    const g = x.grain ?? [pt(b.x0 + w * 0.22, b.y0 + h * (upright ? 0.3 : 0.15)), pt(b.x0 + w * 0.22, b.y0 + h * (upright ? 0.75 : 0.85))]
    const count = x.count ?? 1
    if (this.pieces.some((p) => p.id === id)) throw new Error(`${this.o.garment}: piece ${id} twice`)
    const p: Piece = {
      id, no: 0, name: x.name, edges, fold: x.fold, cut: x.cut ?? [{ cloth: x.cloth ?? 'main', count, pair: x.pair ?? (count === 2 && !x.fold && x.pair !== false) }],
      grain: g, notches: x.notches ?? [], marks: x.marks ?? [], labelAt: x.labelAt ?? pt(b.x0 + w * 0.55, b.y0 + h * 0.5), gathered: x.gathered,
    }
    this.pieces.push(p)
    return p
  }
  /** A straight strip, len long and h high. With fold its left end lies on the fold, so it is twice as long. */
  strip(id: string, name: Say, len: number, h: number, x: Omit<PieceExtra, 'name'> & { crease?: boolean; sa?: number; edges?: [string, string, string, string] } = {}): Piece {
    const sa = x.sa ?? this.o.sa, [top, right, bottom, left] = x.edges ?? ['top', 'end', 'bottom', 'start']
    // A long strip that does not fit across the fabric is cut in parts and joined.
    const fold = x.fold !== undefined, room = this.fabric - 20
    const n = Math.max(1, Math.ceil(((fold ? 2 * len : len) + 2 * sa) / room))
    if (n > 1) {
      this.joins = true
      len /= n
      x = { ...x, notches: [], marks: [], cut: x.cut?.map((c) => ({ ...c, count: c.count * n })), count: (x.count ?? 1) * n }
    }
    return this.piece(id, [line(top, pt(0, 0), pt(len, 0), sa), line(right, pt(len, 0), pt(len, h), sa), line(bottom, pt(len, h), pt(0, h), sa), line(fold ? 'fold' : left, pt(0, h), pt(0, 0), fold ? 0 : sa)], {
      ...x, name, fold: fold ? 'fold' : undefined, pair: false, labelAt: pt(len * 0.6, h * (x.crease ? 0.75 : 0.5)), grain: x.grain ?? (h > 24 ? [pt(len * 0.14, h * 0.12), pt(len * 0.14, h * 0.88)] : [pt(len * 0.1, h / 2), pt(len * 0.3, h / 2)]),
      marks: [...(x.marks ?? []), ...(x.crease ? [{ kind: 'line' as const, from: pt(0, h / 2), to: pt(len, h / 2), label: 'foldLine' }] : [])],
    })
  }
  /** Closed shape with one edge name, for anything that is not sewn edge to edge. */
  shape(id: string, name: Say, pts: Pt[], x: Omit<PieceExtra, 'name'> & { sa?: number; hem?: boolean } = {}): Piece {
    return this.piece(id, [{ name: 'outer', pts: [...pts, pts[0]], sa: x.sa ?? this.o.sa, hem: x.hem }], { ...x, name })
  }

  /** at puts the step in order: blocks add theirs independently of each other. */
  step(at: number, id: string, title: Say, text: (Say | false | '' | null | undefined)[], show?: Show, tip?: Say) { this.steps.push({ at, id, title, text: text.filter((t): t is Say => !!t), show, tip }) }
  need(text: Say, more?: Say) { this.needs.push({ text, more }) }
  check(level: Check['level'], id: string, say: Say) { this.checks.push({ id, level, say }) }
  extra(e: Extra) { this.scene.extras.push(e) }
  len(id: string, name: string) { return length(edge(this.pieces.find((p) => p.id === id)!, name).pts) }

  /** Some strips are longer than the fabric is wide. */
  joins = false

  /** Pieces too wide for folded fabric get a seam down the middle; what still does not fit is reported. */
  private fit() {
    const room = this.fabric / 2 - 5
    for (const p of this.pieces) {
      const b = bounds(cutLine(p)), w = b.x1 - (p.fold ? 0 : b.x0), h = b.y1 - b.y0
      if (p.fold && w > room) {
        p.edges = p.edges.map((e) => (e.name === p.fold ? { ...e, name: 'centre', sa: this.o.sa } : e)); p.fold = undefined
        p.cut = p.cut.map((c) => ({ ...c, count: c.count * 2, pair: true }))
        this.middle.push(p.name!)
        if (w + this.o.sa > this.fabric - 10) this.wide(p, w - this.fabric)
      } else if (!p.fold && Math.min(w, h) > this.fabric - 10) this.wide(p, Math.min(w, h) - this.fabric)
    }
    if (this.joins) this.steps.push({ at: 2, id: 'joins', title: ['Join the long strips', 'Lange Streifen zusammensetzen'], text: [['Some strips are longer than your fabric is wide, so they are cut in several parts. Sew their short ends together first and press the seams open.', 'Einige Streifen sind länger als dein Stoff breit ist und werden in Teilen zugeschnitten. Zuerst die kurzen Enden zusammennähen und die Nähte auseinanderbügeln.']] })
    if (this.middle.length) this.steps.push({ at: 3, id: 'middle', title: ['Close the middle seams', 'Mittelnähte schließen'], text: [[`Too wide for folded fabric, so they get a seam down the middle: ${this.middle.map((n) => n[0]).join(', ')}. Sew the two halves together and press the seam open.`, `Zu breit für gefalteten Stoff, deshalb mit Naht in der Mitte: ${this.middle.map((n) => n[1]).join(', ')}. Die beiden Hälften zusammennähen und die Naht auseinanderbügeln.`]] })
  }
  private middle: Say[] = []
  private wide(p: Piece, over: number) {
    this.check('error', 'tooWide', [`“${p.name![0]}” is ${mm(Math.max(10, over))} too wide for your fabric. Use a wider fabric, or make the garment shorter or less full.`, `„${p.name![1]}“ ist ${mm(Math.max(10, over))} zu breit für deinen Stoff. Nimm breiteren Stoff oder mach das Teil kürzer oder weniger weit.`])
  }

  done(): KitDraft {
    this.fit()
    this.pieces.forEach((p, i) => { p.no = i + 1 })
    this.steps = this.steps.map((s, i) => ({ s, i })).sort((a, z) => a.s.at - z.s.at || a.i - z.i).map(({ s }) => s)
    return { base: 'kit', options: this.o, wearer: this.w, pieces: this.pieces, checks: this.checks, finished: this.finished, scene: this.scene, steps: this.steps, needs: this.needs, flat: this.flat }
  }
}

export type Sew = (pa: string, ea: string, pb: string, eb: string, reverse?: boolean) => void
export const sewer = (seams: Seam[]): Sew => (pa, ea, pb, eb, reverse = false) => { seams.push({ a: { panel: pa, edge: ea }, b: { panel: pb, edge: eb, reverse } }) }

export { add, along, bezier, bounds, clamp, length, lerp, mul, pt, sub, unit, type Pt }
