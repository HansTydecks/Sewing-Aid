import { useMemo, useState } from 'react'
import { useApp } from '../app/store'
import { CATALOGUE, search, type Entry } from '../garments/catalogue'
import { Modal, useText } from './controls'

const total = CATALOGUE.reduce((s, c) => s + c.items.length, 0)

export function Catalogue({ onClose }: { onClose: () => void }) {
  const { t, lang } = useText(), C = t.catalogue, [q, setQ] = useState('')
  const found = useMemo(() => search(q), [q])
  const ready = found.flatMap((c) => c.items.filter((i) => i.preset))
  const use = (e: Entry) => { useApp.getState().setShirt(e.preset!); onClose() }
  return (
    <Modal title={C.title} onClose={onClose} wide>
      <p className="lead">{C.intro} {C.count(total)}.</p>
      <input id="garment-search" type="search" className="text" placeholder={C.search} aria-label={C.search} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="ready">{ready.map((e) => <button key={e.en} type="button" className="chip on" onClick={() => use(e)}>{e[lang]}</button>)}</div>
      {!found.length && <p>{C.none}</p>}
      {found.map((c) => (
        <section key={c.en} className="category">
          <h3>{c[lang]}</h3>
          <p>{c.items.map((i, k) => <span key={i.en}>{k > 0 && ', '}{i[lang]}</span>)}</p>
        </section>
      ))}
      <p className="lead">{C.planned}</p>
    </Modal>
  )
}
