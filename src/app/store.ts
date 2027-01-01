import {readLace,type Lace} from '../garments/lingerie/lace'
import { readAdjustments } from '../garments/lingerie/draft'
import { create } from 'zustand'
import { hairstyles, LIMITS, OPTIONAL, REQUIRED, type Figure, type Person } from '../body/measurements'
import { BASES, type Base, type Options } from '../garments'
import { isReady, type Entry } from '../garments/catalogue'

export const STEPS = ['person', 'design', 'pattern', 'sew'] as const
export type Step = (typeof STEPS)[number]
export type Lang = 'en' | 'de'
export type Machine = 'sewing' | 'overlocker'
export type Paper = 'a4' | 'letter'
export interface Look { lace?: Lace; fabric: string; trim: string; button: string }

export interface Saved {
  people: Person[]
  current: string
  /** The base pattern in use. The settings of the others are kept. */
  base: Base
  shirt: Options['tshirt']
  skirt: Options['skirt']
  kit: Options['kit']
  look: Look
  lang: Lang
  machine: Machine
  paper: Paper
  fabricWidth: number
}
interface State extends Saved {
  step: Step
  storageWorks: boolean
  set: (p: Partial<Saved & { step: Step }>) => void
  setShirt: (p: Partial<Options['tshirt']>) => void
  setSkirt: (p: Partial<Options['skirt']>) => void
  setKit: (p: Partial<Options['kit']>) => void
  /** Starts a garment from the catalogue with its own settings. */
  choose: (e: Entry) => void
  setPerson: (p: Partial<Person>) => void
  addPerson: (p: Person) => void
  removePerson: (id: string) => void
}

const KEY = 'sewing-aid'
const newId = () => Math.random().toString(36).slice(2, 10)
const AVERAGE: Record<Figure, Person['required']> = {
  female: { height: 1680, chest: 920, waist: 760, hip: 1000 },
  male: { height: 1800, chest: 1000, waist: 880, hip: 1000 },
}
export const makePerson = (name: string, figure: Figure = 'female'): Person => ({ id: newId(), name, figure, required: { ...AVERAGE[figure] }, measured: {} })
export const copyPerson = (p: Person, name: string): Person => ({ ...structuredClone(p), id: newId(), name })

/** Reads people from a file or storage. Anything malformed is dropped instead of breaking the app. */
export function readPeople(x: unknown): Person[] {
  const list = Array.isArray(x) ? x : Array.isArray((x as { people?: unknown })?.people) ? (x as { people: unknown[] }).people : []
  const num = (v: unknown, [lo, hi]: [number, number]) => (typeof v === 'number' && v >= lo && v <= hi ? v : undefined)
  const out: Person[] = []
  for (const q of list as Partial<Person>[]) {
    if (!q || typeof q !== 'object' || (q.figure !== 'female' && q.figure !== 'male')) continue
    const required = Object.fromEntries(REQUIRED.map((k) => [k, num(q.required?.[k], LIMITS[k])]))
    if (Object.values(required).some((v) => v === undefined)) continue
    const measured = Object.fromEntries(OPTIONAL.map((k) => [k, num(q.measured?.[k], LIMITS[k])]).filter(([, v]) => v !== undefined))
    out.push({
      id: typeof q.id === 'string' && q.id ? q.id : newId(), name: String(q.name ?? '').slice(0, 60), figure: q.figure,
      required: required as Person['required'], measured,
      build: q.build === 'soft' || q.build === 'athletic' ? q.build : undefined,
      spacing: num(q.spacing, [-30,30]), breadth: num(q.breadth, [-1,1]), fullness: num(q.fullness, [-1,1]),
      lift: num(q.lift, [-30,30]), projection: num(q.projection, [-1,1]),
      hair: q.hair && hairstyles.includes(q.hair) ? q.hair : undefined,
      hairColour: q.hairColour && colour(q.hairColour,'#58372b'),
      lingerie: readAdjustments(q.lingerie), tone: typeof q.tone === 'number' ? q.tone : undefined,
    })
  }
  return out
}

/** Keeps saved options of the right type only, so older saves still load. */
function readOptions<B extends Base>(base: B, x: unknown): Options[B] {
  const { defaults, choices, nullable } = BASES[base], o = (x ?? {}) as Record<string, unknown>, out = { ...defaults } as Record<string, unknown>
  for (const k in defaults) {
    const v = o[k], words = choices[k] as readonly unknown[] | undefined
    if ((nullable as readonly string[]).includes(k) ? v === null || Number.isFinite(v) : typeof v === typeof out[k] && (typeof v !== 'number' || Number.isFinite(v)) && (!words || words.includes(v))) out[k] = v
  }
  if (!isReady(out.garment as string, base)) out.garment = defaults.garment
  return out as unknown as Options[B]
}

const pick = <T extends string>(v: unknown, of: readonly T[], or: T): T => (of.includes(v as T) ? (v as T) : or)
const colour = (v: unknown, or: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : or)

function load(): { saved: Saved; works: boolean } {
  let raw: Partial<Saved> = {}, works = true
  try { raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {} } catch { works = false }
  try { localStorage.setItem(KEY + '-test', '1'); localStorage.removeItem(KEY + '-test') } catch { works = false }
  const lang = pick<Lang>(raw.lang, ['en', 'de'], navigator.language?.toLowerCase().startsWith('de') ? 'de' : 'en')
  let people = readPeople(raw.people)
  if (!people.length) people = [makePerson(lang === 'de' ? 'Beispiel Anna' : 'Example Anna'), makePerson(lang === 'de' ? 'Beispiel Ben' : 'Example Ben', 'male')]
  return {
    works,
    saved: {
      people, lang, current: people.some((p) => p.id === raw.current) ? raw.current! : people[0].id,
      base: pick<Base>(raw.base, ['tshirt', 'skirt', 'kit'], 'tshirt'), shirt: readOptions('tshirt', raw.shirt), skirt: readOptions('skirt', raw.skirt), kit: readOptions('kit', raw.kit),
      look: { lace: readLace(raw.look?.lace), fabric: colour(raw.look?.fabric, '#e9544a'), trim: colour(raw.look?.trim, '#e9544a'), button: colour(raw.look?.button, '#f4efe3') },
      machine: pick<Machine>(raw.machine, ['sewing', 'overlocker'], 'sewing'),
      paper: pick<Paper>(raw.paper, ['a4', 'letter'], 'a4'),
      fabricWidth: Number.isFinite(raw.fabricWidth) ? Math.min(220, Math.max(90, raw.fabricWidth!)) : 150,
    },
  }
}

const first = load()
export const useApp = create<State>((set) => ({
  ...first.saved,
  step: 'person',
  storageWorks: first.works,
  set: (p) => set(p),
  setShirt: (p) => set((s) => ({ shirt: { ...s.shirt, ...p } })),
  setSkirt: (p) => set((s) => ({ skirt: { ...s.skirt, ...p } })),
  setKit: (p) => set((s) => ({ kit: { ...s.kit, ...p } })),
  choose: (e) => set((s) => e.base === 'kit' ? { base: 'kit', kit: { ...BASES.kit.defaults, ...e.preset } } : e.base === 'skirt' ? { base: 'skirt', skirt: { ...s.skirt, ...e.preset } } : e.base === 'tshirt' ? { base: 'tshirt', shirt: { ...s.shirt, ...e.preset } } : s),
  setPerson: (p) => set((s) => ({ people: s.people.map((q) => (q.id === s.current ? { ...q, ...p } : q)) })),
  addPerson: (p) => set((s) => ({ people: [...s.people, p], current: p.id })),
  removePerson: (id) => set((s) => {
    const people = s.people.filter((p) => p.id !== id)
    return people.length ? { people, current: s.current === id ? people[0].id : s.current } : s
  }),
}))

let timer = 0
useApp.subscribe((s) => {
  clearTimeout(timer)
  timer = window.setTimeout(() => {
    const { people, current, base, shirt, skirt, kit, look, lang, machine, paper, fabricWidth } = s
    try { localStorage.setItem(KEY, JSON.stringify({ people, current, base, shirt, skirt, kit, look, lang, machine, paper, fabricWidth })) }
    catch { if (s.storageWorks) useApp.setState({ storageWorks: false }) }
  }, 200)
})
export const currentPerson = (s: Saved) => s.people.find((p) => p.id === s.current) ?? s.people[0]
