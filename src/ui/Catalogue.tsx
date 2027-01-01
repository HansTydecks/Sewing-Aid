import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../app/store'
import { CATALOGUE, GARMENTS, itemsOf, search, type Category, type Entry } from '../garments/catalogue'
import { thumbOf } from '../garments/thumb'
import { Modal, useText } from './controls'

const idOf = (c: Category) => 'cat-' + c.en.toLowerCase().replace(/[^a-z]+/g, '-')

/** Draws a garment when its card comes near the visible part of the list. */
function Thumb({ e }: { e: Entry }) {
  const ref = useRef<HTMLSpanElement>(null), [svg, setSvg] = useState('')
  useEffect(() => {
    const w = new IntersectionObserver((x) => { if (x.some((q) => q.isIntersecting)) { w.disconnect(); setSvg(thumbOf(e)) } }, { rootMargin: '300px' })
    w.observe(ref.current!)
    return () => w.disconnect()
  }, [e])
  return <span ref={ref} className="thumb" dangerouslySetInnerHTML={{ __html: svg }} />
}

export function Catalogue({ onClose }: { onClose: () => void }) {
  const { t, lang } = useText(), C = t.catalogue, [q, setQ] = useState(''), list = useRef<HTMLDivElement>(null)
  const current = useApp((s) => (s.base === 'kit' ? s.kit : s.base === 'skirt' ? s.skirt : s.shirt).garment)
  const found = useMemo(() => search(q), [q]), [at, setAt] = useState(''), count = found.reduce((n, c) => n + itemsOf(c).length, 0)
  const use = (e: Entry) => { useApp.getState().choose(e); onClose() }
  const jump = (c: Category) => document.getElementById(idOf(c))?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })

  // The list opens at the garment that is being sewn.
  useEffect(() => { list.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'center' }) }, [])
  // The category button follows while the list is scrolled.
  useEffect(() => {
    const box = list.current?.closest('dialog')
    if (!box) return
    const see = () => {
      const all = [...box.querySelectorAll<HTMLElement>('.category')], line = box.getBoundingClientRect().top + 220
      setAt((all.filter((s) => s.getBoundingClientRect().top < line).pop() ?? all[0])?.id ?? '')
    }
    see()
    box.addEventListener('scroll', see, { passive: true })
    return () => box.removeEventListener('scroll', see)
  }, [found])
  useEffect(() => {
    const b = list.current?.querySelector<HTMLElement>('.jump [aria-current]'), row = b?.parentElement
    if (b && row) row.scrollTo({ left: b.offsetLeft - (row.clientWidth - b.offsetWidth) / 2 })
  }, [at])

  return (
    <Modal title={C.title} onClose={onClose} wide>
      <div ref={list} className="catalogue">
        <p className="lead">{C.intro(GARMENTS.length, CATALOGUE.length)}</p>
        <div className="find">
          <input id="garment-search" type="search" className="text" placeholder={C.search} aria-label={C.search} value={q} onChange={(e) => { setQ(e.target.value); list.current?.closest('dialog')?.scrollTo(0, 0) }} />
          {found.length > 1 && <nav className="jump" aria-label={C.jump}>{found.map((c) => <button key={c.en} type="button" className="chip" aria-current={at === idOf(c) || undefined} onClick={() => jump(c)}>{c[lang]}</button>)}</nav>}
        </div>
        <p className="hidden" role="status">{q && C.found(count)}</p>
        {!found.length && <p>{C.none}</p>}
        {found.map((c) => (
          <section key={c.en} id={idOf(c)} className="category" aria-label={c[lang]}>
            <h3>{c[lang]} <small>{itemsOf(c).length}</small></h3>
            {c.groups.map((g) => (
              <div key={g.en} role="group" aria-label={g[lang]}>
                <h4>{g[lang]}</h4>
                <div className="cards">{g.items.map((e) => <button key={e.en} type="button" className="card" aria-pressed={e.en === current} onClick={() => use(e)}><Thumb e={e} />{e[lang]}</button>)}</div>
              </div>
            ))}
          </section>
        ))}
      </div>
    </Modal>
  )
}
