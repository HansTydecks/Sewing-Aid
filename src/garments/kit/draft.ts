import { dressFlat, lower } from './flat'
import type { DrapeInput } from '../../drape/drape'
import type { KitInput } from '../../drape/kit'
import type { Measurements } from '../../body/measurements'
import { unfold, type Edge } from '../../pattern/piece'
import { wearer } from './body'
import { Build, type KitDraft } from './build'
import { cape } from './cape'
import { close } from './close'
import { corset } from './corset'
import { item } from './items'
import { legs } from './legs'
import type { KitOptions } from './options'
import { skirt } from './skirts'
import { trims } from './trims'
import { upper, type Upper } from './upper'
import type { Lower } from './waist'

/** fabricWidth in cm. */
export function draftKit(m: Measurements, given: KitOptions, fabricWidth: number): KitDraft {
  // Collars that lie flat need a round neckline, and every tier gathers the one above it once more.
  const o = { ...given, neck: given.neck === 'square' && (given.collar === 'flat' || given.collar === 'sailor') ? 'round' as const : given.neck, full: given.skirt === 'tiers' ? Math.min(given.full, 90) : given.full, parts: given.skirt === 'godets' ? Math.min(given.parts, 12) : given.parts }
  const b = new Build(wearer(m, o.child), { ...o }, fabricWidth * 10)
  if (o.child) b.scene.alone = true
  if (o.kind === 'close') close(b)
  else if (o.kind === 'corset') corset(b)
  else if (o.kind === 'cape') cape(b)
  else if (o.kind === 'item') item(b)
  else {
    const up = o.kind === 'top' ? upper(b, o.lower !== 'none' && !o.apart) : undefined
    const top = b.flat.splice(0)
    const low = o.kind === 'legs' || o.lower === 'legs' ? legs(b, up) : o.kind === 'skirt' || o.lower === 'skirt' ? skirt(b, up) : undefined
    const bottom = b.flat.splice(0), seamAt = up && !o.apart ? up.waistY - o.seamUp : 0
    trims(b, up, low)
    // Underneath lies the lower part, in its own coordinates while the details are added. In a set it starts at the waist of the upper one.
    b.flat.unshift(...lower(dressFlat(lower(bottom, -seamAt), b.scene.extras, 'lower'), up ? (o.apart ? up.waistY : seamAt) : 0), ...dressFlat(top, b.scene.extras, 'upper'))
    if (up) b.scene.drapes.push(upperInput(b, up))
    if (low) b.scene.drapes.push(lowerInput(b, low))
    b.scene.focus = up && (low || up.endY > up.waistY + 350) ? 'whole' : up ? 'upper' : 'lower'
  }
  return b.done()
}

function clothInput(b: Build) {
  const c = b.cloth, o = b.o
  return { nape: 22, hemDepth: o.hemDepth, stretch: c.knit ? o.stretch : 8, weight: c.weight * (o.lining ? 1.25 : 1), body: c.body, roll: 0, stand: false, collar: null, most: 13000, gathered: true }
}
function upperInput(b: Build, u: Upper): DrapeInput {
  const { __collar, ...shell } = u.shell as Record<string, Edge[]>, o = b.o
  return {
    ...clothInput(b), shell, seams: u.seams, armholeDepth: u.depth, bandSoft: o.hem === 'rib' || o.cuff === 'rib' ? 0.4 : 1,
    stand: o.collar === 'stand' && !!shell.neckband, collar: __collar ? { edges: unfold({ edges: __collar, fold: 'fold' } as Parameters<typeof unfold>[0]), height: o.collarH } : null,
    sleeveDrop: o.sleeve === 'none' ? 0 : Math.max(0, u.shoulder.x - b.w.shoulder / 2), thick: 0.004 + o.layer * 0.004 + (o.apart ? 0.006 : 0),
  }
}
function lowerInput(b: Build, l: Lower): DrapeInput {
  const o = b.o, c = clothInput(b), loose = !['straight', 'aline', 'kilt', 'mermaid', 'godets', 'gores', 'wrap', 'pleats'].includes(o.skirt)
  const base: DrapeInput = { ...c, shell: l.shell, seams: l.seams, armholeDepth: 0, bandSoft: o.waistEnd === 'elastic' || o.waistEnd === 'drawstring' ? 0.6 : 1.5, lowered: l.lowered }
  return l.legs ? { ...base, legs: { from: 0 } } : { ...base, skirt: { wrap: l.wrap!, folds: 2.2 + 1.5 / Math.max(0.7, Math.sqrt(b.cloth.body)), loose } }
}

/** What the cloth simulation has to do for a garment; nothing for shapes that are built directly. */
export function kitInput(d: KitDraft): KitInput | null {
  const o = d.options
  if (!d.scene.drapes.length && !o.child) return null
  const w = d.wearer
  return {
    kit: true, parts: d.scene.drapes, sewn: !o.apart,
    ghost: o.child ? ghostOf(w) : undefined,
  }
}
export function ghostOf(w: KitDraft['wearer']): NonNullable<KitInput['ghost']> {
  // A grown-up form with the child's proportions, made smaller afterwards.
  const H = 1700, k = H / w.height, keep: (keyof Measurements)[] = ['chest', 'waist', 'hip', 'highBust', 'neck', 'shoulder', 'backLength', 'armLength', 'upperArm', 'wrist', 'hipDepth', 'head']
  const m = { ...w, figure: 'male', height: H } as unknown as Measurements
  for (const q of keep) (m as unknown as Record<string, number>)[q] = Math.round((w as unknown as Record<string, number>)[q] * k)
  return { m: Object.fromEntries(Object.entries(m).filter(([q]) => q === 'figure' || q === 'height' || (keep as string[]).includes(q))) as unknown as Measurements, scale: 1 / k }
}
