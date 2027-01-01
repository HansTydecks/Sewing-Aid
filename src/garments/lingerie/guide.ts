import type { Lang, Machine } from '../../app/store'
import type { Cutting } from '../../draw/layout'
import type { Picture, Prim } from '../../draw/prims'
import { cm, type Dict } from '../../i18n'
import { pt, type Pt } from '../../pattern/geom'
import { edge } from '../../pattern/piece'
import type { Guide } from '../types'
import type { LingerieDraft } from './draft'

export function flat(d: LingerieDraft): Picture {
  const o = d.options,
    prims: Prim[] = []
  const line = (pts: Pt[], fill?: 'right' | 'rib') => prims.push({ k: 'line', pts, fill, close: !!fill, stroke: 'ink', w: 2 })
  if (d.cups) {
    const w = Math.max(d.finished.band / 2, 2 * o.base + o.gap) + 24,
      h = o.height + 76
    line([pt(8, h - 31), pt(w - 8, h - 31), pt(w - 8, h - 6), pt(8, h - 6)], 'rib')
    for (const sign of [-1, 1]) {
      const x = w / 2 + sign * (o.gap / 2 + o.base * 0.46)
      const rim = (i: number) => edge(d.pieces[i], 'rim').pts.map((p) => pt(x + sign * p.x, 45 + p.y))
      line([pt(x - 6, 45), pt(x - 6, 5), pt(x + 6, 5), pt(x + 6, 45)], 'rib')
      line([...rim(0), ...rim(1).reverse()], 'right')
      line([pt(x, 45), pt(x, h - 31)])
    }
    return { prims, w, h }
  }
  const [front, back] = d.pieces
  const w = edge(back, 'side').pts[1].x * 2 + 30,
    h = edge(back, 'join').pts[0].y + 24
  for (const p of [back, front]) {
    const side = [...edge(p, 'side').pts, ...edge(p, 'leg').pts]
    line([...side.map((q) => pt(w / 2 + q.x, 8 + q.y)), ...side.reverse().map((q) => pt(w / 2 - q.x, 8 + q.y))], 'right')
  }
  const x = edge(front, 'top').pts[1].x
  line([pt(w / 2 - x, 8), pt(w / 2 + x, 8), pt(w / 2 + x, 16), pt(w / 2 - x, 16)], 'rib')
  return { prims, w, h }
}

export function lingerieGuide(
  d: LingerieDraft,
  t: Dict,
  lang: Lang,
  machine: Machine,
  plan: Cutting,
  picture: Picture,
  mm: number,
): Guide {
  const o = d.options,
    tr = (en: string, de: string) => (lang === 'en' ? en : de),
    len = (v: number) => cm(lang, v) + ' cm'
  const [a, b] = d.bindingLengths.map(len)
  const materials: Guide['materials'] = [
    {
      text:
        len(mm) +
        tr(' of four-way stretch jersey, ', ' Vierwege-Stretchjersey, ') +
        len(plan.width * 2) +
        tr(' wide. Prewash and check recovery.', ' breit. Vorwaschen und Rücksprung prüfen.'),
    },
    {
      text: tr('16 mm fold-over elastic, finished lengths before joining', '16 mm Falzgummi, fertige Längen ohne Überlappung'),
      more: d.cups
        ? tr(`Two neck edges of ${a} and two outer edges of ${b}.`, `Zwei Ausschnitte à ${a}, zwei Außenkanten à ${b}.`)
        : tr(`Waist ${a}, each leg ${b}. Add 1 cm per loop.`, `Bund ${a}, je Bein ${b}. Je Ring 1 cm zugeben.`),
    },
    { text: tr('Stretch needle 75/11 and polyester thread', 'Stretchnadel 75 und Polyestergarn') },
  ]
  const steps: Guide['steps'] = []
  const add = (id: string, title: string, text: string) => steps.push({ id, title, text: [text] })
  if (d.cups) {
    const band = len(d.finished.band - o.closure),
      gap = len(o.gap)
    materials.push({
      text: tr(
        `25 mm plush band elastic, cut ${band}. Matching hook and eye with net extension ${len(o.closure)}. Two adjustable 14 mm straps.`,
        `25 mm Unterbrustgummi, Zuschnitt ${band}. Passender Hakenverschluss mit ${len(o.closure)} effektiver Länge. Zwei verstellbare Träger, 14 mm breit.`,
      ),
    })
    add(
      'cups',
      tr('Shape the cups', 'Körbchen formen'),
      tr(
        'Pair inner and outer panels right sides together. Match the curved seams at the notch and both ends. Sew without stretching. Press toward the outside and topstitch.',
        'Innen- und Außenteil rechts auf rechts legen. Gebogene Nähte an Knips und Enden stecken. Ohne Dehnen nähen, nach außen bügeln und absteppen.',
      ),
    )
    add(
      'rim',
      tr('Bind the edges', 'Kanten einfassen'),
      tr(
        'Fold elastic around each raw edge from base to strap. Match midpoints and zigzag through both lips. Leave tails to trim after attaching straps.',
        'Falzgummi von der Basis zum Träger um die Schnittkante legen. Mitten markieren und beide Lagen mit Zickzack fassen. Enden erst nach dem Trägeransatz kürzen.',
      ),
    )
    add(
      'band',
      tr('Set the band', 'Band annähen'),
      tr(
        `Mark the band midpoint. Leave ${gap} between cups, centred on this mark. Slip the bottom 6 mm of each cup behind the band. Zigzag along both edges of the overlap without pulling.`,
        `Bandmitte markieren. Körbchen mit ${gap} Abstand symmetrisch anlegen. Untere 6 mm hinter das Band schieben. Beide Kanten der Überlappung ohne Zug mit Zickzack nähen.`,
      ),
    )
    add(
      'straps',
      tr('Fasten and fit', 'Verschluss und Träger'),
      tr(
        'Enclose band ends in the closure pockets. Baste on the loosest setting and check for a level band. Stitch clear of metal. Lap straps 15 mm behind cup tips and onto the back band. Pin in line with shoulder blades, adjust and secure with two rows of zigzag.',
        'Bandenden in den Verschluss schieben. Heften und in der weitesten Stufe waagerechten Sitz prüfen. Neben dem Metall nähen. Träger hinten an den Spitzen und am Rückenband je 15 mm überlappen lassen. Auf Höhe der Schulterblätter stecken, einstellen und zweimal mit Zickzack sichern.',
      ),
    )
  } else {
    materials.push({ text: tr('Cotton jersey scrap for the gusset lining', 'Baumwolljersey für das Zwickelfutter') })
    add(
      'gusset',
      tr('Enclose the back seam', 'Hintere Naht verstürzen'),
      tr(
        'Stack lining face up, back face up and outer gusset face down. Align the wide ends at the double marks and sew all three layers.',
        'Futter und Rückenteil mit rechter Seite oben, Außenzwickel mit rechter Seite unten stapeln. Breite Enden an Doppelknipsen ausrichten und alle Lagen nähen.',
      ),
    )
    add(
      'front',
      tr('Roll and turn', 'Einrollen und wenden'),
      tr(
        'Pin front to outer gusset right sides together at single marks. Roll both body panels toward the join. Wrap the lining around the roll and align its free end with the pinned seam. Sew just these three layers. Pull through a leg opening and baste gusset sides.',
        'Vorderteil rechts auf rechts an den einfachen Knipsen feststecken. Beide Teile zur Naht rollen. Futter um die Rolle legen und mit der gesteckten Naht bündig abschließen. Nur diese drei Lagen nähen. Seitlich wenden und Zwickelkanten heften.',
      ),
    )
    add(
      'side',
      tr('Close the sides', 'Seiten schließen'),
      tr(
        'Join sides right sides together. Try on and check that the gusset sits centrally before binding.',
        'Seiten rechts auf rechts schließen. Vor dem Einfassen anprobieren und mittigen Sitz des Zwickels prüfen.',
      ),
    )
    add(
      'bind',
      tr('Bind waist and legs', 'Bund und Beine einfassen'),
      tr(
        'Test each elastic loop for comfort and hip clearance. Overlap ends 1 cm and zigzag. Quarter each opening and loop separately. Match marks, fold around raw edges and zigzag through both lips, stretching only the elastic.',
        'Gummiringe auf Komfort und Hüftweite prüfen. Enden 1 cm überlappen und mit Zickzack schließen. Kanten und Gummi separat vierteln. Markierungen treffen, Kanten einfassen und beide Lagen mit Zickzack nähen. Nur das Gummi dehnen.',
      ),
    )
  }
  add(
    'test',
    tr('Check the sample', 'Probeteil prüfen'),
    d.cups
      ? tr(
          'Raise your arms. If the band rides up, refit it before tightening straps. For excess volume, flatten both cup curves equally.',
          'Arme heben. Rutscht das Band hoch, zuerst das Band anpassen. Bei zu viel Volumen beide Körbchenkurven gleichmäßig abflachen.',
        )
      : tr(
          'Sit and walk. If the legs cut in, release binding tension. If the back pulls down, lengthen the rise.',
          'Sitzen und gehen. Bei einschneidenden Kanten Gummizug lockern. Zieht der Rücken nach unten, Schrittlänge erhöhen.',
        ),
  )
  steps[steps.length - 1].picture = flat(d)
  return {
    materials,
    steps,
    cutting: {
      plan,
      picture,
      text: d.cups
        ? tr(
            'Fold lengthwise right sides together. Cut mirrored pairs.',
            'Längs rechts auf rechts falten. Gegengleich zuschneiden.',
          )
        : (plan.single ? t.sew.layoutOne : t.sew.layout) +
          tr(' Cut gusset once through one layer, then once in lining.', ' Zwickel einlagig und einmal aus Futter schneiden.'),
    },
    list: d.pieces.map((p) => ({
      no: p.no,
      name: t.piece[p.id as 'front'],
      cuts: p.cut.map((c) => t.cut(c.count, t.cloth[c.cloth], !!p.fold, !!c.pair)),
    })),
    stitch: [
      machine === 'sewing'
        ? t.sew.stitch.sewing
        : tr(
            'Four-thread overlock at 6 mm. Use a sewing machine for elastic.',
            'Vierfaden-Overlock mit 6 mm. Gummi mit der Nähmaschine nähen.',
          ),
      tr(
        'Make a sample first. Greatest stretch across the body. Allow 6 mm only at joins, none at bound edges or strap tips.',
        'Zuerst Probeteil nähen. Größte Dehnung quer. Nur an Nähten 6 mm zugeben, nichts an Einfassungen oder Trägerspitzen.',
      ),
    ],
  }
}
