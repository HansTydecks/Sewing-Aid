import { useEffect, useRef } from 'react'
import { useApp } from '../app/store'
import { accents, initialLace, motifs, placements, trimRun, type Lace } from '../garments/lingerie/lace'
import { embroidery } from './lace'
import { Choice, Colour, Group, Length, useText } from './controls'

const palettes = [
  ['Nocturne', 'Nachtblau', '#142138', '#080d21', '#e5b978'],
  ['Rosewood', 'Rosenholz', '#701833', '#3a0b22', '#ffc5ca'],
  ['Ivory', 'Elfenbein', '#ecdbc5', '#a88162', '#fffdf4'],
  ['Orchid', 'Orchidee', '#372643', '#25142c', '#ce9bec'],
]
function Sample({ motif, base, thread }: { motif: Lace['motif']; base: string; thread: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!.getContext('2d')
    if (!c) return
    c.setTransform(2, 0, 0, 2, 0, 0)
    c.fillStyle = base
    c.fillRect(0, 0, 100, 100)
    embroidery(c, motif, thread)
  }, [motif, base, thread])
  return <canvas aria-hidden ref={ref} width={200} height={200} />
}

export function LacePanel({ draft }: { draft: import('../garments/lingerie/draft').LingerieDraft }) {
  const look = useApp((s) => s.look),
    l = look.lace ?? initialLace
  const { lang } = useText(),
    de = lang === 'de'
  const update = (patch: Partial<Lace>, fabric = look.fabric, trim = look.trim) =>
    useApp.getState().set({ look: { ...look, fabric, trim, lace: { ...l, ...patch } } })
  return (
    <Group title={de ? 'Spitze und Verzierungen' : 'Lace and embellishments'} open>
      <div className="laceGrid">
        {motifs.map((motif, i) => (
          <button type="button" key={motif} aria-pressed={l.motif === motif} onClick={() => update({ motif })}>
            <Sample motif={motif} base={look.fabric} thread={l.thread} />
            {(de ? ['Uni', 'Blüten', 'Ranken', 'Art déco'] : ['Plain', 'Floral', 'Vines', 'Art deco'])[i]}
          </button>
        ))}
      </div>
      <div className="laceGrid">
        {palettes.map(([en, german, fabric, trim, thread]) => (
          <button
            type="button"
            key={en}
            aria-pressed={fabric === look.fabric && trim === look.trim && thread === l.thread}
            onClick={() => update({ thread }, fabric, trim)}
          >
            <i style={{ background: 'linear-gradient(115deg,' + fabric + ' 48%,' + trim + ' 48% 72%,' + thread + ' 72%)' }} />
            {de ? german : en}
          </button>
        ))}
      </div>
      <button type="button" className="chip" aria-pressed={l.pair} onClick={() => update({ pair: !l.pair })}>
        {de ? 'Passendes Set am Körper' : 'Matching set on person'}
      </button>
      {l.motif !== 'plain' && (
        <>
          <Choice
            label={de ? 'Platzierung' : 'Placement'}
            value={l.placement}
            onChange={(placement) => update({ placement })}
            options={placements.map((id, i) => ({
              id,
              name: (de ? ['Flächig', 'Kante', 'Seitlich'] : ['All over', 'Border', 'Sides'])[i],
            }))}
          />
          <Length
            label={de ? 'Rapport' : 'Pattern repeat'}
            min={32}
            max={96}
            step={2}
            unit="mm"
            value={l.repeat}
            onChange={(repeat) => update({ repeat })}
          />
        </>
      )}
      <button type="button" className="chip" aria-pressed={l.scallops} onClick={() => update({ scallops: !l.scallops })}>
        {de ? 'Bogenkante' : 'Scalloped edging'}
      </button>
      {l.scallops && (
        <p className="hint">
          {de ? 'Kantenlänge für Spitzenborte' : 'Lace trim edge length'} · {Math.ceil(trimRun(draft) / 10)} cm{' '}
          {de
            ? 'vor Gummiabzug. Zugabe für Rapport und Enden einplanen.'
            : 'before elastic reduction. Allow extra for repeats and joins.'}
        </p>
      )}
      <Choice
        label={de ? 'Vordere Mitte' : 'Centre front'}
        value={l.accent}
        onChange={(accent) => update({ accent })}
        options={accents.map((id, i) => ({
          id,
          name: (de ? ['Ohne', 'Schleife', 'Mit Perle'] : ['None', 'Bow', 'Bow + pearl'])[i],
        }))}
      />
      {(l.motif !== 'plain' || l.scallops) && (
        <Colour
          label={de ? 'Spitzenfarbe' : 'Lace colour'}
          value={l.thread}
          presets={['#fffdf4', '#ffe1cb', '#ffc5ca', '#ce9bec', '#e5b978', '#84223c', '#181624']}
          onChange={(thread) => update({ thread })}
        />
      )}
      <p className="hint">
        {de
          ? 'Entwurf auf Futterstoff. Für einen Spitzenüberzug die Schnittteile spiegeln, die Motive an den Nähten ausrichten und die Dehnung beider Lagen gemeinsam prüfen. Zwickelfutter frei lassen. Verzierungen sind nicht im Schnitt enthalten.'
          : 'Preview over lining. Mirror lace pieces, match motifs at seams and test the stretch of both layers together. Keep the gusset lining clear. Embellishments are not included in the pattern.'}
      </p>
    </Group>
  )
}
