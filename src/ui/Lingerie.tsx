import {LacePanel} from './LacePanel'
import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { currentPerson, useApp } from '../app/store'
import { toSvg } from '../draw/prims'
import { limits, styles, type LingerieDraft, type Field } from '../garments/lingerie/draft'
import { flat } from '../garments/lingerie/guide'
import { Colour, Group, Length, useText } from './controls'
import { lingerieModel } from './lingerieModel'

const labels: Record<Field, [string, string]> = {
  under: ['Snug underbust', 'Unterbrustumfang'],
  base: ['Base of one cup', 'Breite je Körbchen'],
  height: ['Base to strap', 'Basis bis Träger'],
  shaping: ['Cup curve control', 'Körbchenwölbung'],
  gap: ['Space between cups', 'Abstand der Körbchen'],
  closure: ['Closure length after overlap', 'Verschlusslänge nach Überlappung'],
  bandEase: ['Band reduction', 'Bandabzug'],
  top: ['Body at top edge', 'Körperumfang am Bund'],
  rise: ['Total rise', 'Schrittlänge'],
  gusset: ['Gusset width', 'Zwickelbreite'],
  ease: ['Width reduction', 'Weitenabzug'],
  binding: ['Binding reduction', 'Gummiabzug'],
  stretch: ['Crosswise stretch', 'Querdehnung'],
}
const names = [
  ['Full triangle', 'Hoher Triangel-BH'],
  ['Plunge bralette', 'Tiefes Bralette'],
  ['High briefs', 'Taillenslip'],
  ['Bikini briefs', 'Bikinislip'],
]

export function LingeriePanel({ d }: { d: LingerieDraft }) {
  const { lang, t } = useText(),
    i = lang === 'de' ? 1 : 0,
    o = d.options
  const person = useApp(currentPerson),
    look = useApp((s) => s.look),
    { set, setPerson, setShirt } = useApp.getState()
  const saved = person.lingerie?.[o.garment]
  const update = (values: Partial<typeof o>) => setPerson({ lingerie: { ...person.lingerie, [o.garment]: values } })
  const field = (k: Field) => {
    const percent = ['binding', 'stretch', 'ease', 'bandEase'].includes(k)
    return (
      <Length
        key={k}
        label={labels[k][i] + (saved?.[k] === undefined ? (i ? ' · Vorschlag' : ' · suggested') : '')}
        value={o[k]}
        min={limits[k][0]}
        max={limits[k][1]}
        unit={percent ? '%' : k === 'shaping' ? 'mm' : 'cm'}
        step={percent || k === 'shaping' ? 1 : 5}
        onChange={(v) => update({ ...saved, [k]: v })}
      />
    )
  }
  const fit: Field[] = d.cups ? ['under', 'base', 'height', 'gap', 'shaping'] : ['top', 'rise', 'gusset']
  const fabric: Field[] = d.cups ? ['bandEase', 'closure', 'stretch', 'binding'] : ['ease', 'stretch', 'binding']
  return (
    <>
      <h2>{i ? 'Unterwäsche und Dessous' : 'Underwear and lingerie'}</h2>
      <div className="pieces">
        {styles.map((name, j) => (
          <button
            type="button"
            className="chip"
            key={name}
            aria-pressed={name === o.garment}
            onClick={() => setShirt({ garment: name })}
          >
            {names[j][i]}
          </button>
        ))}
      </div>
      <LacePanel draft={d}/>
        <Colour label={i ? 'Stoff' : 'Fabric'} value={look.fabric} onChange={(fabric) => set({ look: { ...look, fabric } })} />
        <Colour label={i ? 'Gummi' : 'Elastic'} value={look.trim} onChange={(trim) => set({ look: { ...look, trim } })} />
      <p className="lead">
        {d.cups
          ? i
            ? 'Bügellos, leichter Halt. Unter der Brust waagerecht messen. Basis entlang der Brustfalte, Höhe über die Brustspitze bis zum Träger messen. Mehr Wölbung gibt mehr Volumen.'
            : 'Wireless, light support. Measure snugly around the ribs. Follow the breast fold for the base and measure over the apex to the strap for height. Increase the curve for more volume.'
          : i
            ? 'Bundhöhe mit einem Gummi markieren. Von der vorderen Mitte durch den Schritt bis zur hinteren Mitte messen.'
            : 'Tie elastic at your chosen waistline. Measure from centre front through the crotch to centre back for total rise.'}
      </p>
      <p className="note">
        {i
          ? 'Vorschläge prüfen und vor dem Zuschnitt ein Probeteil nähen.'
          : 'Verify suggested measurements and sew a test garment before cutting final fabric.'}
      </p>
      {fit.map(field)}
      <button className="chip" type="button" onClick={() => update({})}>
        {i ? 'Vorschläge wiederherstellen' : 'Restore suggestions'}
      </button>
      <Group title={t.shirt.fabricGroup} open>
        <p className="hint">
          {t.shirt.stretchHint}{' '}
          {i
            ? 'Nur Stoff mit gutem Rücksprung verwenden. Gummi separat testen.'
            : 'Use fabric that springs back. Test the elastic separately.'}
        </p>
        {fabric.map(field)}
      </Group>
    </>
  )
}

export function Model({ d }: { d: LingerieDraft }) {
  const host = useRef<HTMLDivElement>(null),
    look = useApp((s) => s.look),
    { lang, t } = useText()
  const [fallback, setFallback] = useState(false)
  const save = useRef(()=>{})
  const turn = useRef<(angle: number) => void>(() => {})
  const show = useRef<(model: T.Group) => void>(() => {})
  useEffect(() => {
    const el = host.current!
    let renderer: T.WebGLRenderer
    try {
      renderer = new T.WebGLRenderer({ alpha: true, antialias: true })
    } catch {
      setFallback(true)
      return
    }
    renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    el.append(renderer.domElement)
    const scene = new T.Scene(),
      camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 5000),
      size = new T.Vector3()
    const light = new T.DirectionalLight(0xfff6ed, 2.1)
    light.position.set(-1, 2, 2)
    scene.add(light, new T.HemisphereLight(0xffffff, 0xc5c6e1, 1.65))
    camera.position.set(0, 180, 1600)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enablePan = false
    controls.enableZoom = true
    controls.enablePan = true
    controls.minZoom=.65
    controls.maxZoom=5
    const draw = () => renderer.render(scene, camera)
    save.current=()=>{
      draw()
      const a=document.createElement('a')
      a.href=renderer.domElement.toDataURL('image/png')
      a.download='Sewing-Aid.png'
      a.click()
    }
    controls.addEventListener('change', draw)
    turn.current = (angle) => {
      controls.target.set(0,0,0)
      camera.zoom=1
      camera.updateProjectionMatrix()
      camera.position.set(1600 * Math.sin(angle), 180, 1600 * Math.cos(angle))
      controls.update()
    }
    const resize = () => {
      const w = el.clientWidth,
        h = el.clientHeight
      if (!w || !h) return
      const scale = Math.max(size.x / w, size.z / w, (size.y + size.z * 0.14) / h) * 0.59
      camera.left = -w * scale
      camera.right = w * scale
      camera.top = h * scale
      camera.bottom = -h * scale
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
      draw()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(el)
    show.current = model => {
      const box = new T.Box3().setFromObject(model)
      box.getSize(size)
      model.position.sub(box.getCenter(new T.Vector3()))
      scene.add(model)
      resize()
    }
    return () => {
      observer.disconnect()
      controls.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [])
  useEffect(() => {
    if (fallback) return
    const model = lingerieModel(d, look)
    show.current(model)
    return () => {
      model.removeFromParent()
      model.traverse((m) => {
        if (m instanceof T.Mesh) {
          m.geometry.dispose()
          m.material.dispose()
        }
      })
    }
  }, [d, look, fallback])
  const pic = flat(d)
  return (
    <section className="room">
      <div className="over top">
        <span className="facts">
          {lang === 'de' ? 'Entwurfsansicht · keine Passformsimulation' : 'Design preview · fit is not simulated'}
        </span>
      </div>
      <div className="stage" style={{ inset: '60px 0 70px' }} ref={host} role="img" aria-label={d.options.garment}>
        {fallback && (
          <svg
            width="100%"
            height="100%"
            viewBox={`0 0 ${pic.w} ${pic.h}`}
            dangerouslySetInnerHTML={{ __html: toSvg(pic.prims) }}
          />
        )}
      </div>
      {!fallback && (
        <div className="over bottom">
          <div className="turns">
            <button type="button" className="chip" onClick={()=>save.current()}>PNG</button>
            {[t.view.front, t.view.side, t.view.back].map((s, i) => (
              <button type="button" className="chip" key={s} onClick={() => turn.current((i * Math.PI) / 2)}>
                {s}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
