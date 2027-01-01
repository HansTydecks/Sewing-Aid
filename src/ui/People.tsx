import { useRef, useState } from 'react'
import { REQUIRED, type Person } from '../body/measurements'
import { copyPerson, currentPerson, makePerson, readPeople, useApp } from '../app/store'
import { saveFile } from '../app/save'
import { cm } from '../i18n'
import { Modal, useText } from './controls'

export function People({ onClose }: { onClose: () => void }) {
  const { t, lang } = useText(), P = t.people, people = useApp((s) => s.people), person = useApp(currentPerson), works = useApp((s) => s.storageWorks)
  const { set, addPerson, removePerson } = useApp.getState()
  const [note, setNote] = useState(''), [gone, setGone] = useState<Person | null>(null), file = useRef<HTMLInputElement>(null)
  const name = (p: Person) => p.name || P.unnamed
  const load = async (f?: File) => {
    if (!f) return
    let found: Person[] = []
    try { found = readPeople(JSON.parse(await f.text())) } catch { /* reported below */ }
    // New ids, so that loading a file never replaces someone already here.
    found.forEach((p) => addPerson(copyPerson(p, p.name)))
    setGone(null); setNote(found.length ? P.imported(found.length) : P.importFailed)
  }
  const save = async () => {
    try { if (await saveFile('sewing-aid-people.json', new Blob([JSON.stringify({ app: 'sewing-aid', people }, null, 2)], { type: 'application/json' })) === 'declined') setNote(t.sew.declined) }
    catch { setNote(t.sew.failed) }
  }
  return (
    <Modal title={P.title} onClose={onClose}>
      <ul className="people">
        {people.map((p) => (
          <li key={p.id}>
            <button type="button" aria-pressed={p.id === person.id} onClick={() => { set({ current: p.id }); onClose() }}>
              <b>{name(p)}</b><span>{REQUIRED.map((k) => `${t.measure[k]} ${cm(lang, p.required[k])}`).join(', ')}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="status" role="status">{note}{gone && <> <button type="button" className="link" onClick={() => { addPerson(gone); setGone(null); setNote('') }}>{P.undo}</button></>}</p>
      <div className="row">
        <button type="button" className="main" onClick={() => { addPerson(makePerson(P.newName(people.length + 1))); set({ step: 'person' }); onClose() }}>{P.add}</button>
        <button type="button" className="chip" onClick={() => { addPerson(copyPerson(person, P.copyOf(name(person)))); setGone(null); setNote('') }}>{P.copy}: {name(person)}</button>
        {people.length > 1 && <button type="button" className="chip" onClick={() => { removePerson(person.id); setGone(person); setNote(P.removed(name(person))) }}>{P.remove}: {name(person)}</button>}
      </div>
      <div className="row">
        <button type="button" className="link" onClick={save}>{P.export}</button>
        <button type="button" className="link" onClick={() => file.current!.click()}>{P.import}</button>
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => { void load(e.target.files?.[0]); e.target.value = '' }} />
      </div>
      <p className="lead">{works ? P.privacy : P.noStorage}</p>
    </Modal>
  )
}
