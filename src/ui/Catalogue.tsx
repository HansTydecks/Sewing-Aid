import { useMemo, useState } from 'react'
import { useApp } from '../app/store'
import { CATALOGUE, search, type Entry } from '../garments/catalogue'
import { Modal, useText } from './controls'

const all = CATALOGUE.flatMap((c) => c.items), ready = all.filter((i) => i.preset || i.lingerie).length

export function Catalogue({ onClose }: { onClose: () => void }) {
  const { t, lang } = useText(), C = t.catalogue, current = useApp((s) => s.shirt.garment), [q, setQ] = useState('')
  const found = useMemo(() => search(q), [q])
  const use = (e: Entry) => { useApp.getState().setShirt(e.preset ?? { garment: e.en }); onClose() }
  return (
    <Modal title={C.title} onClose={onClose} wide>
      <p className="lead">{C.intro} {C.count(ready, all.length)}.</p>
      <input id="garment-search" type="search" className="text" placeholder={C.search} aria-label={C.search} value={q} onChange={(e) => setQ(e.target.value)} />
      {!found.length && <p>{C.none}</p>}
      {found.map((c) => {
        const now = c.items.filter((i) => i.preset || i.lingerie), later = c.items.filter((i) => !i.preset && !i.lingerie)
        return (
          <section key={c.en} className="category">
            <h3>{c[lang]}</h3>
            {!!now.length && <div className="ready">{now.map((e) => <button key={e.en} type="button" className="chip on" aria-pressed={e.en === current} onClick={() => use(e)}>{e[lang]}</button>)}</div>}
            {!!later.length && <p><b>{C.planned}:</b> {later.map((i) => i[lang]).join(', ')}</p>}
          </section>
        )
      })}
    </Modal>
  )
}
