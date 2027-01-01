import type { Lang } from '../app/store'
import { de } from './de'
import { en, type Dict } from './en'

export const dicts: Record<Lang, Dict> = { en, de }
export type { Dict }

/** Millimetres written as centimetres in the reader's own number format. */
export const cm = (lang: Lang, mm: number, digits = 1) =>
  (mm / 10).toLocaleString(lang === 'de' ? 'de-DE' : 'en-GB', { maximumFractionDigits: digits, minimumFractionDigits: 0, useGrouping: false })
export const num = (lang: Lang, v: number, digits = 1) =>
  v.toLocaleString(lang === 'de' ? 'de-DE' : 'en-GB', { maximumFractionDigits: digits, useGrouping: false })
export const signed = (lang: Lang, mm: number) => (mm > 0 ? '+' : mm < 0 ? '−' : '±') + cm(lang, Math.abs(mm))

/** Values of a check for its sentence: lengths in cm; names ending in _n are plain numbers. */
/** Picks the language of a text that carries both, and writes its lengths. */
export const said = (lang: Lang, s: readonly [string, string]) => s[lang === 'de' ? 1 : 0].replace(/⟦(-?[\d.]+)⟧/g, (_, v) => `${cm(lang, Number(v))} cm`)

export function checkText(t: Dict, lang: Lang, c: { id: string; values?: Record<string, number>; say?: readonly [string, string] }): string {
  if (c.say) return said(lang, c.say)
  const v: Record<string, string> = {}
  for (const k in c.values) { v[k] = cm(lang, c.values[k]); v[k + '_n'] = num(lang, Math.ceil(c.values[k]), 0) }
  return (t.checks[c.id as 'headTight'])(v)
}
