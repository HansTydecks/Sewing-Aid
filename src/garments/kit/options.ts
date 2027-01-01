/** A text in both languages, English first. A missing translation does not compile. */
export type Say = readonly [en: string, de: string]

export type KitCloth = 'jersey' | 'sweat' | 'lycra' | 'fleece' | 'cotton' | 'linen' | 'flannel' | 'denim' | 'twill' | 'wool' | 'viscose' | 'satin' | 'tulle' | 'brocade' | 'terry' | 'rain' | 'quilted'
export interface ClothInfo {
  name: Say; knit: boolean; stretch: number
  /** kg per square metre, and stiffness in bending compared with jersey. */
  weight: number; body: number
  needle: Say
  /** How it is drawn: 0 knit, 1 woven, 2 diagonal weave, 3 quilted, 4 pile. */
  look: 0 | 1 | 2 | 3 | 4
  rough: number
}
const UNI: Say = ['Universal needle 80/12', 'Universalnadel 80/12'], FINE: Say = ['Fine needle 70/10', 'Feine Nadel 70/10'], THICK: Say = ['Universal needle 100/16', 'Universalnadel 100/16'], JER: Say = ['Jersey needle 80/12', 'Jerseynadel 80/12'], STR: Say = ['Stretch needle 75/11', 'Stretchnadel 75/11']
export const CLOTHS: Record<KitCloth, ClothInfo> = {
  jersey: { name: ['cotton jersey', 'Baumwolljersey'], knit: true, stretch: 40, weight: 0.18, body: 1, needle: JER, look: 0, rough: 0.92 },
  sweat: { name: ['sweatshirt fabric', 'Sweatstoff'], knit: true, stretch: 25, weight: 0.3, body: 2.5, needle: ['Jersey needle 90/14', 'Jerseynadel 90/14'], look: 0, rough: 0.95 },
  lycra: { name: ['stretch jersey with elastane (swimwear or sports fabric)', 'elastischer Jersey (Bade- oder Sportstoff)'], knit: true, stretch: 60, weight: 0.2, body: 0.8, needle: STR, look: 0, rough: 0.55 },
  fleece: { name: ['fleece', 'Fleece'], knit: true, stretch: 20, weight: 0.3, body: 3, needle: ['Jersey needle 90/14', 'Jerseynadel 90/14'], look: 4, rough: 1 },
  cotton: { name: ['cotton (poplin or similar)', 'Baumwolle (Popeline oder ähnlich)'], knit: false, stretch: 2, weight: 0.13, body: 2.5, needle: UNI, look: 1, rough: 0.9 },
  linen: { name: ['linen', 'Leinen'], knit: false, stretch: 2, weight: 0.17, body: 2.5, needle: UNI, look: 1, rough: 0.95 },
  flannel: { name: ['flannel', 'Flanell'], knit: false, stretch: 2, weight: 0.18, body: 2, needle: UNI, look: 1, rough: 1 },
  denim: { name: ['denim', 'Jeansstoff'], knit: false, stretch: 2, weight: 0.36, body: 9, needle: ['Jeans needle 100/16', 'Jeansnadel 100/16'], look: 2, rough: 0.95 },
  twill: { name: ['cotton twill', 'Baumwollköper'], knit: false, stretch: 2, weight: 0.25, body: 5, needle: ['Universal needle 90/14', 'Universalnadel 90/14'], look: 2, rough: 0.92 },
  wool: { name: ['wool cloth', 'Wollstoff'], knit: false, stretch: 3, weight: 0.35, body: 6, needle: ['Universal needle 90/14', 'Universalnadel 90/14'], look: 1, rough: 1 },
  viscose: { name: ['viscose or another flowing fabric', 'Viskose oder ein anderer fließender Stoff'], knit: false, stretch: 3, weight: 0.13, body: 0.7, needle: FINE, look: 1, rough: 0.8 },
  satin: { name: ['satin', 'Satin'], knit: false, stretch: 2, weight: 0.15, body: 1.2, needle: FINE, look: 1, rough: 0.35 },
  tulle: { name: ['tulle', 'Tüll'], knit: false, stretch: 5, weight: 0.05, body: 6, needle: FINE, look: 1, rough: 0.8 },
  brocade: { name: ['brocade or velvet', 'Brokat oder Samt'], knit: false, stretch: 2, weight: 0.32, body: 5, needle: ['Universal needle 90/14', 'Universalnadel 90/14'], look: 1, rough: 0.5 },
  terry: { name: ['towelling', 'Frottee'], knit: false, stretch: 8, weight: 0.4, body: 4, needle: ['Universal needle 90/14', 'Universalnadel 90/14'], look: 4, rough: 1 },
  rain: { name: ['light waterproof fabric', 'leichter Regenstoff'], knit: false, stretch: 1, weight: 0.14, body: 4, needle: ['Microtex needle 70/10', 'Microtexnadel 70/10'], look: 1, rough: 0.45 },
  quilted: { name: ['quilted fabric, or two layers with wadding between', 'Steppstoff, oder zwei Lagen mit Volumenvlies dazwischen'], knit: false, stretch: 2, weight: 0.3, body: 10, needle: THICK, look: 3, rough: 0.85 },
}

export type Kind = 'top' | 'legs' | 'skirt' | 'close' | 'corset' | 'cape' | 'item'
/** How the front (or back) opens. */
export type Front = 'plain' | 'placket' | 'buttons' | 'double' | 'zip' | 'wrap' | 'open' | 'lace'
export type Back = 'plain' | 'zip' | 'lace' | 'buttons'
export type Neck = 'round' | 'v' | 'square' | 'boat'
export type Collar = 'none' | 'band' | 'stand' | 'shirt' | 'flat' | 'sailor' | 'lapel' | 'shawl' | 'hood' | 'ruffle'
export type Sleeve = 'none' | 'set' | 'puff' | 'bishop' | 'bell' | 'square' | 'bag'
export type Ending = 'hem' | 'rib' | 'band' | 'elastic'
export type SkirtShape = 'straight' | 'aline' | 'gather' | 'half' | 'circle' | 'tiers' | 'pleats' | 'gores' | 'godets' | 'mermaid' | 'bubble' | 'wrap' | 'kilt'
export type WaistEnd = 'elastic' | 'drawstring' | 'fly' | 'zip' | 'flap' | 'tie'
export type TopEdge = 'none' | 'strapless' | 'straps' | 'tank' | 'halter' | 'high' | 'offShoulder' | 'bustStraps'
export type LowEdge = 'bust' | 'waist' | 'hip' | 'brief' | 'thong' | 'short' | 'knee' | 'ankle' | 'skirt'

/** All lengths in mm. Lengths that grow with the body are given in percent, so that one setting suits everyone. */
export interface KitOptions {
  garment: string
  kind: Kind
  /** Which recipe an accessory follows. */
  item: string
  p1: number; p2: number; p3: number; p4: number; p5: number
  cloth: KitCloth
  stretch: number
  /** Body height of a child in cm; 0 is the chosen grown-up. */
  child: number

  // ---- Upper body
  cut: 'darts' | 'straight' | 'square'
  /** Extra width at the chest; how closely the waist is followed, in percent. */
  ease: number
  waistFit: number
  /** Worn over other clothes: 0 on the skin, 1 a jacket, 2 a coat. */
  layer: number
  /** From the waist down, in percent of the way to the floor. Negative is above the waist. */
  len: number
  flare: number
  front: Front
  back: Back
  placketLen: number
  neck: Neck
  neckDrop: number
  neckWide: number
  collar: Collar
  collarH: number
  sleeve: Sleeve
  sleeveLen: number
  sleeveWide: number
  cuff: Ending
  cuffH: number
  strap: number
  hem: Ending
  hemH: number
  yoke: boolean
  lining: boolean
  slit: number
  /** Words joined by spaces: chest, hip, flap, kangaroo, welt, slant, inseam, back, cargo. */
  pockets: string
  belt: 'none' | 'tie' | 'buckle' | 'obi' | 'sash'
  /** Words joined by spaces: epaulettes, toggles, frogs, bow, braid, tail, hoops, apron, bag. */
  trim: string

  // ---- From the waist down
  lower: 'none' | 'skirt' | 'legs'
  /** Sewn to the upper part, or a garment of its own (a suit). */
  apart: boolean
  /** Where the lower part begins: 0 waist, positive higher up. */
  seamUp: number
  skirt: SkirtShape
  skirtLen: number
  full: number
  skirtFlare: number
  parts: number
  /** Lower edge of the legs in percent of the way from crotch to floor. */
  legLen: number
  hipEase: number
  kneeEase: number
  hemEase: number
  riseAdj: number
  waistEnd: WaistEnd
  bandH: number
  pleats: number
  legEnd: Ending | 'turnup'
  legEndH: number
  bib: 'none' | 'bib'

  // ---- Close-fitting stretch garments
  top: TopEdge
  low: LowEdge

  buttonCount: number
  buttonSize: number
  buttonGap: number | null
  overlap: 'left' | 'right'
  sa: number
  hemDepth: number
}

export const KIT_DEFAULTS: KitOptions = {
  garment: 'Button-up shirt', kind: 'top', item: '', p1: 0, p2: 0, p3: 0, p4: 0, p5: 0, cloth: 'cotton', stretch: 2, child: 0,
  cut: 'straight', ease: 120, waistFit: 30, layer: 0, len: 22, flare: 0, front: 'plain', back: 'plain', placketLen: 160,
  neck: 'round', neckDrop: 0, neckWide: 0, collar: 'none', collarH: 40, sleeve: 'set', sleeveLen: 100, sleeveWide: 0, cuff: 'hem', cuffH: 60, strap: 45,
  hem: 'hem', hemH: 60, yoke: false, lining: false, slit: 0, pockets: '', belt: 'none', trim: '',
  lower: 'none', apart: false, seamUp: 0, skirt: 'aline', skirtLen: 45, full: 50, skirtFlare: 200, parts: 6,
  legLen: 92, hipEase: 60, kneeEase: 80, hemEase: 80, riseAdj: 0, waistEnd: 'fly', bandH: 40, pleats: 0, legEnd: 'hem', legEndH: 50, bib: 'none',
  top: 'tank', low: 'hip',
  buttonCount: 7, buttonSize: 11, buttonGap: null, overlap: 'left', sa: 10, hemDepth: 20,
}

export const KIT_CHOICES: { [K in keyof KitOptions]?: readonly KitOptions[K][] } = {
  kind: ['top', 'legs', 'skirt', 'close', 'corset', 'cape', 'item'], cloth: Object.keys(CLOTHS) as KitCloth[], cut: ['darts', 'straight', 'square'],
  front: ['plain', 'placket', 'buttons', 'double', 'zip', 'wrap', 'open', 'lace'], back: ['plain', 'zip', 'lace', 'buttons'], neck: ['round', 'v', 'square', 'boat'],
  collar: ['none', 'band', 'stand', 'shirt', 'flat', 'sailor', 'lapel', 'shawl', 'hood', 'ruffle'], sleeve: ['none', 'set', 'puff', 'bishop', 'bell', 'square', 'bag'],
  cuff: ['hem', 'rib', 'band', 'elastic'], hem: ['hem', 'rib', 'band', 'elastic'], legEnd: ['hem', 'rib', 'band', 'elastic', 'turnup'], belt: ['none', 'tie', 'buckle', 'obi', 'sash'],
  lower: ['none', 'skirt', 'legs'], skirt: ['straight', 'aline', 'gather', 'half', 'circle', 'tiers', 'pleats', 'gores', 'godets', 'mermaid', 'bubble', 'wrap', 'kilt'],
  waistEnd: ['elastic', 'drawstring', 'fly', 'zip', 'flap', 'tie'], bib: ['none', 'bib'],
  top: ['none', 'strapless', 'straps', 'tank', 'halter', 'high', 'offShoulder', 'bustStraps'], low: ['bust', 'waist', 'hip', 'brief', 'thong', 'short', 'knee', 'ankle', 'skirt'], overlap: ['left', 'right'],
}
export const has = (words: string, w: string) => words.split(' ').includes(w)
