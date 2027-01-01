import { useMemo, useState } from 'react'
import type { jsPDF } from 'jspdf'
import { fileName, saveFile } from '../app/save'
import { useApp } from '../app/store'
import { toSvg, type Picture } from '../draw/prims'
import * as files from '../export/files'
import { entryOf } from '../garments/catalogue'
import { buildGuide } from '../garments/tshirt/guide'
import { Choice, Length, useText } from './controls'
import { today } from './PatternStep'
import { Checks } from './ShirtStep'
import type { Shirt } from './useShirt'

const pdf = (d: jsPDF) => d.output('blob')

export function SewPanel({ shirt, allowance }: { shirt: Shirt; allowance: boolean }) {
  const { t, lang } = useText(), S = t.sew, { draft, m, person } = shirt, name = entryOf(draft.options.garment)[lang], { set } = useApp.getState()
  const machine = useApp((s) => s.machine), paper = useApp((s) => s.paper), fabricWidth = useApp((s) => s.fabricWidth)
  const [making, setMaking] = useState(''), [note, setNote] = useState('')
  const job = useMemo((): files.Job => ({ t, lang, draft, m, name, owner: person.name, date: today(lang), paper, machine, fabricWidth, allowance }), [t, lang, draft, m, name, person.name, paper, machine, fabricWidth, allowance])
  const plan = useMemo(() => ({ tiled: files.tiledPattern(job), a0: files.a0Pattern(job) }), [draft, paper, allowance, t])
  const blocked = draft.checks.some((c) => c.level === 'error')
  const who = person.name, make = async (id: string, name: string, f: () => Promise<Blob>) => {
    setMaking(id); setNote('')
    try { if (await saveFile(name, await f()) === 'declined') setNote(S.declined) } catch { setNote(S.failed) }
    setMaking('')
  }
  const Save = ({ id, title, hint, file, f, main }: { id: string; title: string; hint: string; file: string; f: () => Promise<Blob>; main?: boolean }) => (
    <button type="button" className={main ? 'file main' : 'file'} disabled={!!making || blocked} onClick={() => make(id, file, f)}><b>{title}</b><span>{making === id ? S.making : hint}</span></button>
  )
  return (
    <>
      <h1>{S.title}</h1>
      {blocked && <div className="stop"><p>{S.errorsFirst}</p><Checks shirt={shirt} /></div>}
      <Choice label={S.machine} value={machine} onChange={(machine) => set({ machine })} options={[{ id: 'sewing', name: S.sewing }, { id: 'overlocker', name: S.overlocker }]} />
      <Choice label={S.paper} value={paper} onChange={(paper) => set({ paper })} options={[{ id: 'a4', name: S.a4 }, { id: 'letter', name: S.letter }]} />
      <Length label={S.fabricWidth} value={fabricWidth * 10} min={900} max={2200} step={50} onChange={(v) => set({ fabricWidth: v / 10 })} />
      <h2>{S.print}</h2>
      <p className="lead">{S.printHint}</p>
      <div className="files">
        {Save({ id: 'tiled', main: true, title: S.tiled(paper === 'a4' ? S.a4 : S.letter), hint: S.tiledHint(plan.tiled.tiles.length + 1), file: fileName(name.toLowerCase(), who, paper) + '.pdf', f: async () => pdf(await files.makeTiled(job, plan.tiled)) })}
        {Save({ id: 'guide', title: S.guide, hint: S.guideHint, file: fileName(name.toLowerCase(), who, lang === 'de' ? 'anleitung' : 'instructions') + '.pdf', f: async () => pdf(await files.makeGuide(job)) })}
        {Save({ id: 'a0', title: S.a0, hint: S.a0Hint(plan.a0.length), file: fileName(name.toLowerCase(), who, 'a0') + '.pdf', f: async () => pdf(await files.makeA0(job, plan.a0)) })}
        {Save({ id: 'svg', title: S.svg, hint: S.svgHint, file: fileName(name.toLowerCase(), who) + '.svg', f: async () => new Blob([files.makeSvg(job)], { type: 'image/svg+xml' }) })}
      </div>
      <p className="status" role="status">{note}</p>
      <p className="note">{S.toile}</p>
    </>
  )
}

const Drawing = ({ p, label }: { p: Picture; label: string }) => <svg className="drawing" viewBox={`0 0 ${p.w} ${p.h}`} role="img" aria-label={label} dangerouslySetInnerHTML={{ __html: toSvg(p.prims, undefined, 'Figtree Variable, Helvetica, sans-serif') }} />

export function Guide({ shirt }: { shirt: Shirt }) {
  const { t, lang } = useText(), S = t.sew, machine = useApp((s) => s.machine), width = useApp((s) => s.fabricWidth)
  const g = useMemo(() => buildGuide(shirt.draft, t, lang, machine, width), [shirt.draft, t, lang, machine, width])
  return (
    <article className="guide">
      <section>
        <h2>{S.need}</h2>
        <ul className="need">{g.materials.map((x) => <li key={x.text}>{x.text}{x.more && <span>{x.more}</span>}</li>)}</ul>
      </section>
      <section>
        <h2>{S.cutting}</h2>
        <div className="cutting">
          <Drawing p={g.cutting.picture} label={S.cutting} />
          <div>
            <p>{g.cutting.text}</p>
            <ol className="list">{g.list.map((p) => <li key={p.no} value={p.no}><b>{p.name}</b>{p.cuts.map((c) => <span key={c}>{c}</span>)}</li>)}</ol>
          </div>
        </div>
      </section>
      <section>
        <h2>{S.steps}</h2>
        {g.stitch.map((s) => <p key={s} className="lead">{s}</p>)}
        <ol className="steps">
          {g.steps.map((s, i) => (
            <li key={s.id}>
              <div><h3>{i + 1}. {s.title}</h3><ul>{s.text.map((x) => <li key={x}>{x}</li>)}</ul>{s.tip && <p className="tip">{s.tip}</p>}</div>
              {s.picture && <Drawing p={s.picture} label={s.title} />}
            </li>
          ))}
        </ol>
      </section>
    </article>
  )
}
