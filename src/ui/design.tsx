import { useState, type ReactNode } from 'react'
import { useApp } from '../app/store'
import type { AnyDraft } from '../garments'
import { entryOf } from '../garments/catalogue'
import { checkText } from '../i18n'
import { Catalogue } from './Catalogue'
import { Choice, Colour, Length, useText } from './controls'

export function Checks({ draft }: { draft: AnyDraft }) {
  const { t, lang } = useText(), { checks } = draft
  return (
    <div className="checks" role="status">
      {checks.length ? checks.map((c) => <p key={c.id} className={c.level}>{checkText(t, lang, c)}</p>) : 'cups' in draft ? null : <p className="ok">{t.checks.ok}</p>}
    </div>
  )
}

/** The garment's name and the way to the catalogue. */
export function Picker({ draft }: { draft: AnyDraft }) {
  const { t, lang } = useText(), S = t.shirt, [list, setList] = useState(false)
  return (
    <>
      <h1>{S.title}</h1>
      <button type="button" className="garment" onClick={() => setList(true)}><span>{entryOf(draft.options.garment)[lang]}</span><em>{S.all}</em></button>
      {list && <Catalogue onClose={() => setList(false)} />}
    </>
  )
}

/** What the design screens share: garment, remarks and the reset. */
export function Frame({ draft, more, children }: { draft: AnyDraft; more?: ReactNode; children: ReactNode }) {
  const { t, lang } = useText(), S = t.shirt, entry = entryOf(draft.options.garment), name = entry[lang]
  return (
    <>
      <Picker draft={draft} />
      {more}
      <Checks draft={draft} />
      {children}
      <button type="button" className="link" onClick={() => useApp.getState().choose(entry)}>{S.resetAll(name)}</button>
    </>
  )
}

interface ButtonOptions { buttonCount: number; buttonSize: number; buttonGap: number | null; overlap: 'left' | 'right' }
/** Number, size and spacing of the buttons, and which side lies on top. Further lengths go in as children. */
export function ButtonSettings({ o, buttons, max, set, hint, spaced = 1, children }: { o: ButtonOptions; buttons: number[]; max: number; set: (p: Partial<ButtonOptions>) => void; hint?: string; /** The spacing counts from this many buttons. */ spaced?: number; children?: ReactNode }) {
  const S = useText().t.shirt, autoGap = buttons.length > 1 ? buttons[1] - buttons[0] : 40
  return (
    <>
      <div className="pair">
        <Length label={S.buttonCount} unit="" step={1} value={o.buttonCount} min={1} max={max} hint={hint} onChange={(v) => set({ buttonCount: Math.round(v) })} />
        <Length label={S.buttonSize} unit="mm" step={0.5} value={o.buttonSize} min={7} max={30} onChange={(buttonSize) => set({ buttonSize })} />
        {children}
      </div>
      {o.buttonCount > spaced && <Choice label={S.buttonGap} value={o.buttonGap === null ? 'auto' : 'manual'} onChange={(v) => set({ buttonGap: v === 'auto' ? null : Math.round(autoGap) })} options={[{ id: 'auto', name: S.auto }, { id: 'manual', name: S.manual }]} />}
      {o.buttonCount > spaced && o.buttonGap !== null && <Length label={S.buttonGap} value={o.buttonGap} min={15} max={200} onChange={(buttonGap) => set({ buttonGap })} />}
      <Choice label={S.overlap} value={o.overlap} onChange={(overlap) => set({ overlap })} options={[{ id: 'left', name: S.left }, { id: 'right', name: S.right }]} />
    </>
  )
}

export function Colours({ trim, buttons }: { trim?: boolean | string; buttons: boolean }) {
  const S = useText().t.shirt, look = useApp((s) => s.look), { set } = useApp.getState(), same = look.trim === look.fabric
  return (
    <>
      <Colour label={S.colour} value={look.fabric} onChange={(c) => set({ look: { ...look, fabric: c, trim: same ? c : look.trim } })} />
      {trim && <Colour label={trim === true ? S.trim : trim} value={look.trim} onChange={(c) => set({ look: { ...look, trim: c } })} same={{ name: S.sameColour, on: same, set: () => set({ look: { ...look, trim: look.fabric } }) }} />}
      {buttons && <Colour label={S.button} value={look.button} onChange={(c) => set({ look: { ...look, button: c } })} presets={['#f4efe3', '#1d2430', '#7b4b2a', '#b9bec1', '#e9544a', '#2f5fa8']} />}
    </>
  )
}
