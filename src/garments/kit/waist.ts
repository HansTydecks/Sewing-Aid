import type { Edge } from '../../pattern/piece'
import type { Seam } from '../types'
import { Build, line, mirrorPanel, mm, pt, sewer } from './build'
import type { Upper } from './upper'

/** What a skirt or a pair of legs tells the rest of the kit. y runs down from the upper edge of the pieces. */
export interface Lower {
  shell: Record<string, Edge[]>; seams: Seam[]
  top: { front: number; back: number }
  /** Distance of the pieces' upper edge from the waist, and where the waistband is held. */
  from: number; lowered: number
  hipY: number; endY: number
  panels: { front: string[]; back: string[] }
  /** Half width of front or back at a height, and the lie of the middle line. */
  halfAt: (y: number, front: boolean) => number
  centreAt: (y: number) => number
  legs: boolean
  waist: number; hip: number; crotch: number
  wrap?: Record<string, { kind: 'panel'; from: number } | { kind: 'round'; r: number; angle: number }>
}

/** Waistband, closing and their steps, or the seam that joins the lower part to the bodice. */
export function waistEnd(b: Build, low: Lower, up?: Upper) {
  const { o, w } = b, s = w.child ? w.height / 1700 : 1, S = mm(o.sa), knit = b.cloth.knit, half = low.top.front + low.top.back, first = low.panels.front[0], back = low.panels.back[0], wrapped = o.skirt === 'wrap' || o.skirt === 'kilt'
  const pieceIds = [...new Set([...low.panels.front, ...low.panels.back].map((p) => p.replace(/[RL0-9]+$/, '')))].filter((id) => b.pieces.some((p) => p.id === id))
  if (up && !o.apart) {
    b.step(170, 'join', ['Join top and lower part', 'Oberteil und Unterteil verbinden'], [
      ['Turn the top inside out and slip the lower part into it, right sides together. Match the side seams and the middle of front and back.', 'Das Oberteil auf links wenden und das Unterteil rechts auf rechts hineinschieben. Seitennähte und vordere und hintere Mitte treffen aufeinander.'],
      ['Gather any extra width evenly onto the top: two rows of the longest stitch, then pull the lower threads.', 'Mehrweite gleichmäßig auf das Oberteil einkräuseln: zwei Reihen mit dem längsten Stich nähen, dann an den Unterfäden ziehen.'],
      [`Sew all round with ${S} allowance and press the seam upwards.`, `Rundherum mit ${S} Zugabe nähen und die Naht nach oben bügeln.`],
      up.split && ['If the front opens all the way down, match the front edges and finish them only after this seam.', 'Ist die Front durchgehend offen, die vorderen Kanten aufeinanderlegen und erst nach dieser Naht fertigstellen.'],
    ], { pieces: ['front', ...pieceIds.slice(0, 1)], edges: ['waist'] })
    return
  }
  // ---- The band in 3D: once round, from centre front
  const bh = o.bandH, soft = ['elastic', 'drawstring', 'tie'].includes(o.waistEnd), target = soft ? w.waist * 1.0 + (w.hip - w.waist) * Math.min(1, Math.max(0, low.lowered - bh) / w.hipDepth) : 2 * half, worn = Math.min(1, target / (2 * half)), F = low.top.front * worn, H = half * worn
  const R: Edge[] = [line('fR', pt(0, 0), pt(F, 0), 0), line('bR', pt(F, 0), pt(H, 0), 0), line('endR', pt(H, 0), pt(H, -bh), 0), line('openR', pt(H, -bh), pt(0, -bh), 0)]
  low.shell.band = [...R, ...mirrorPanel(R, (n) => n.replace(/R$/, 'L'))]
  const sew = sewer(low.seams)
  for (const k of ['R', 'L']) {
    if (low.legs) { sew('legFront' + k, 'waist', 'band', 'f' + k); sew('legBack' + k, 'waist', 'band', 'b' + k, true) }
    else { sew(first, 'waist' + k, 'band', 'f' + k); sew(back, 'waist' + k, 'band', 'b' + k, true) }
  }
  sew('band', 'endR', 'band', 'endL', true)

  const name: [string, string] = ['Waistband', 'Bund']
  if (soft) {
    b.strip('band', name, half, 2 * bh, { fold: 'fold', crease: true, notches: [{ edge: 'top', at: low.top.front }] })
    const el = Math.round((w.waist * 0.93) / 5) * 5
    if (o.waistEnd !== 'tie') b.need([`Elastic for the waist, ${Math.max(10, Math.round((bh - 5) / 5) * 5)} mm wide, ${mm(el + 20)}`, `Gummiband für den Bund, ${Math.max(10, Math.round((bh - 5) / 5) * 5)} mm breit, ${mm(el + 20)}`])
    if (o.waistEnd !== 'elastic') b.need([`Cord or ribbon, ${mm(w.waist + 700 * s)}`, `Kordel oder Band, ${mm(w.waist + 700 * s)}`])
    if (o.waistEnd !== 'elastic') b.extra({ k: 'bow', panel: 'band', at: pt(0, -bh / 2), w: 90 * s, tint: 'trim' })
    b.step(140, 'band', ['Sew on the waistband', 'Bund annähen'], [
      o.waistEnd !== 'elastic' && ['Sew two small buttonholes at the middle of the front half of the band, 3 cm apart: the cord comes out here.', 'In der Mitte der vorderen Bundhälfte zwei kleine Knopflöcher im Abstand von 3 cm nähen: Hier kommt die Kordel heraus.'],
      ['Sew the short ends of the band into a ring, fold it lengthwise and press the crease.', 'Die kurzen Enden des Bundes zum Ring nähen, ihn längs falten und den Bruch einbügeln.'],
      [`Sew the outer edge to the garment, right sides together, with ${S} allowance. Turn the inner edge under and sew it down, leaving a gap of 4 cm.`, `Die äußere Kante rechts auf rechts mit ${S} Zugabe annähen. Die innere Kante einschlagen und feststeppen, dabei 4 cm offen lassen.`],
      o.waistEnd === 'tie' ? ['Draw in the cord and knot its ends.', 'Die Kordel einziehen und die Enden verknoten.'] : [`Draw in the elastic (${mm(el)}), try it on, sew its ends together and close the gap.`, `Gummiband (${mm(el)}) einziehen, anprobieren, die Enden zusammennähen und die Lücke schließen.`],
      o.waistEnd === 'drawstring' && ['Draw in the cord in front of the elastic.', 'Die Kordel vor dem Gummiband einziehen.'],
    ], { pieces: ['band', ...pieceIds.slice(0, 2)], edges: ['top', 'waist'] })
    return
  }
  const over = o.waistEnd === 'fly' ? 45 * s : wrapped ? 0 : 25 * s, size = Math.min(17, bh - 12), ties = wrapped && o.skirt === 'wrap', full = 2 * half + over
  if (ties) {
    const ov = low.top.front * 0.9
    b.strip('band', ['Waistband with ties', 'Bund mit Bindebändern'], half + ov + 450 * s, 2 * bh, { fold: 'fold', crease: true })
    b.step(140, 'band', ['Sew on the waistband with its ties', 'Bund mit Bindebändern annähen'], [['Lay the middle of the band on the middle of the back, right sides together, and sew it along the whole upper edge. Equal ends stand out on both sides: these are the ties.', 'Die Mitte des Bundes rechts auf rechts auf die hintere Mitte legen und an der ganzen Oberkante annähen. Auf beiden Seiten stehen gleich lange Enden über: Das sind die Bindebänder.'], ['Fold the ties right sides together, sew them along the edge and across the end, and turn them.', 'Die Bänder rechts auf rechts falten, an der Kante und am Ende zunähen und wenden.'], ['Turn the inner edge of the band under and sew it down.', 'Die innere Bundkante einschlagen und feststeppen.'], [`Leave an opening of ${mm(bh + 10)} in the right side seam just below the band, so that the inner tie can pass through.`, `In der rechten Seitennaht direkt unter dem Bund ${mm(bh + 10)} offen lassen, damit das innere Band hindurchpasst.`]], { pieces: ['band', ...pieceIds.slice(0, 2)], edges: ['top', 'waist'] })
    b.extra({ k: 'bow', panel: 'band', at: pt(H * 0.55, -bh / 2), w: 110 * s, tint: 'main' })
    return
  }
  const bandLen = wrapped ? 2 * half + low.top.front * 1.7 : full
  b.strip('band', name, bandLen, 2 * bh, { crease: true, cut: [{ cloth: 'main', count: 1 }, { cloth: 'interfacing', count: 1 }], marks: wrapped ? [] : [{ kind: 'buttonhole', at: pt(bandLen - 14 * s, bh * 0.5), len: size + 3, vertical: false }, { kind: 'button', at: pt(over - 14 * s > 8 ? over - 14 * s : 12, bh * 0.5), d: size }] })
  const where: [string, string] = o.waistEnd === 'fly' ? ['at the front', 'vorn'] : ['at the back', 'hinten']
  if (wrapped) {
    b.need(['2 straps with buckles, or 2 sew-on hooks', '2 Riemen mit Schnallen oder 2 Annähhaken'])
    b.extra({ k: 'patch', panel: 'band', poly: [pt(H * 0.28, -bh * 0.8), pt(H * 0.5, -bh * 0.8), pt(H * 0.5, -bh * 0.2), pt(H * 0.28, -bh * 0.2)], tint: 'dark', lift: 3 })
  } else {
    b.need([`1 flat button or hook for the waistband, ${Math.round(size)} mm`, `1 flacher Knopf oder Haken für den Bund, ${Math.round(size)} mm`])
    if (o.waistEnd === 'fly') b.extra({ k: 'buttons', panel: 'band', at: [pt(0, -bh / 2)], size, slot: size + 3, across: true })
  }
  const zipL = Math.ceil((Math.min(low.hipY * 0.95, 200 * s) + 10) / 20) * 20
  if (o.waistEnd === 'fly') {
    const fh = Math.max(70 * s, Math.min(low.crotch - 50 * s, zipL)), fw = 38 * s
    b.piece('flyFacing', [line('front', pt(0, 0), pt(0, fh + 15), o.sa), { name: 'curve', pts: [pt(0, fh + 15), pt(fw * 0.7, fh - 10 * s), pt(fw, fh - 45 * s), pt(fw, 0)], sa: 0 }, line('top', pt(fw, 0), pt(0, 0), o.sa)], { name: ['Fly facing', 'Schlitzbeleg'], cut: [{ cloth: 'main', count: 1 }, { cloth: 'interfacing', count: 1 }], labelAt: pt(fw * 0.45, fh * 0.4), grain: [pt(fw * 0.75, 12), pt(fw * 0.75, fh * 0.5)] })
    b.strip('flyShield', ['Fly shield', 'Untertritt'], 2 * fw, fh + 15, { grain: [pt(fw * 1.5, 15), pt(fw * 1.5, fh * 0.8)], marks: [{ kind: 'line', from: pt(fw, 0), to: pt(fw, fh + 15), label: 'foldLine' }] })
    b.need([`Trouser zip, ${mm(Math.floor(fh / 10) * 10)} long`, `Hosenreißverschluss, ${mm(Math.floor(fh / 10) * 10)} lang`]); b.need(['Zip foot for the machine', 'Reißverschlussfuß für die Maschine'])
    b.extra({ k: 'line', panel: 'legFrontR', pts: [pt(fw, 2), pt(fw, fh - 45 * s), pt(fw * 0.7, fh - 12 * s), pt(3, fh + 8)] })
    b.step(118, 'fly', ['Sew the fly', 'Hosenschlitz nähen'], [
      ['Sew the front crotch seam from the inner leg up to the notch where the fly ends.', 'Die vordere Schrittnaht von der Innennaht bis zum Ende des Schlitzes nähen.'],
      ['Sew the interfaced fly facing to the centre edge of the left front, right sides together, turn it inwards and press.', 'Den verstärkten Schlitzbeleg rechts auf rechts an die Mitte des linken Vorderteils nähen, nach innen klappen und bügeln.'],
      ['Fold the shield lengthwise. Lay one side of the zip on it and sew both under the right front edge.', 'Den Untertritt längs falten. Eine Seite des Reißverschlusses darauflegen und beides unter die rechte vordere Kante nähen.'],
      ['Close the front centre on centre and sew the other side of the zip to the facing only.', 'Die Front Mitte auf Mitte schließen und die andere Seite des Reißverschlusses nur an den Beleg nähen.'],
      ['Mark the curve and topstitch it from the right side. Keep the shield out of the way.', 'Die Rundung markieren und von rechts absteppen. Den Untertritt dabei zur Seite legen.'],
    ], { pieces: ['legFront', 'flyFacing', 'flyShield'], edges: ['crotch', 'front'] })
  } else if (o.waistEnd === 'zip') {
    b.need([`Concealed zip, ${mm(zipL)} long`, `Nahtverdeckter Reißverschluss, ${mm(zipL)} lang`]); b.need(['Foot for concealed zips', 'Fuß für nahtverdeckte Reißverschlüsse'])
    if (!low.legs) { b.extra({ k: 'line', panel: back, pts: [pt(0, 2), pt(0, low.endY - 2)], seam: true }) }
    b.step(120, 'zip', ['Sew in the zip', 'Reißverschluss einnähen'], [low.legs ? [`Leave the left side seam open for ${mm(zipL)} from the top.`, `Die linke Seitennaht oben ${mm(zipL)} offen lassen.`] : [`The back is cut with a seam in the middle. Leave its upper ${mm(zipL)} open.`, `Das Rückenteil hat eine Mittelnaht. Die oberen ${mm(zipL)} offen lassen.`], ['Lay the open zip on the allowance, right sides together and teeth on the seam line, and sew close to the teeth from the top down.', 'Den geöffneten Reißverschluss rechts auf rechts auf die Zugabe legen, Zähnchen auf der Nahtlinie, und von oben dicht an den Zähnchen nähen.'], ['Sew the second side, close the zip, then sew the rest of the seam.', 'Die zweite Seite nähen, den Reißverschluss schließen und dann die restliche Naht nähen.']], { pieces: pieceIds.slice(0, 2), edges: [low.legs ? 'side' : 'centre'] })
  } else if (o.waistEnd === 'flap') {
    const fw = low.top.front * 0.62, fh = Math.min(low.hipY, 150 * s), n = 3
    b.extra({ k: 'line', panel: 'legFrontR', pts: [pt(fw, 2), pt(fw, fh)] }); b.extra({ k: 'line', panel: 'legFrontL', pts: [pt(-fw, 2), pt(-fw, fh)] })
    for (const k of [1, -1]) b.extra({ k: 'buttons', panel: k > 0 ? 'legFrontR' : 'legFrontL', at: Array.from({ length: n }, (_, i) => pt(k * (fw - 12 * s), 18 * s + (i * (fh - 35 * s)) / (n - 1))), size: 18 * s, slot: 20 * s })
    b.strip('flapFacing', ['Flap facing', 'Beleg für den Hosenlatz'], fw, fh, { count: 4, pair: true, grain: [pt(fw * 0.3, 20), pt(fw * 0.3, fh - 15)] })
    b.need([`${2 * n} buttons, 18 mm, for the front flap`, `${2 * n} Knöpfe, 18 mm, für den vorderen Latz`])
    b.step(118, 'flap', ['Sew the buttoned front flap', 'Geknöpften Hosenlatz nähen'], [[`Mark a slit ${mm(fh)} deep on each front, ${mm(fw)} from the middle.`, `Auf jedem Vorderteil einen ${mm(fh)} tiefen Schlitz markieren, ${mm(fw)} von der Mitte.`], ['Face both sides of each slit: lay the facings on right sides together, sew round the slit, cut it open, turn and press.', 'Beide Seiten der Schlitze belegen: Belege rechts auf rechts auflegen, um den Schlitz nähen, aufschneiden, wenden und bügeln.'], ['Sew the buttonholes along the flap and the buttons onto the side parts.', 'Die Knopflöcher in den Latz und die Knöpfe an die Seitenteile nähen.']], { pieces: ['legFront', 'flapFacing'] })
  }
  b.step(140, 'band', ['Sew on the waistband', 'Bund annähen'], [
    ['Iron interfacing to the wrong side of the band.', 'Vlieseline auf die linke Seite des Bundes bügeln.'],
    wrapped ? [`Sew the outer edge to the garment, right sides together, with ${S} allowance. The ends finish level with the front edges.`, `Die äußere Kante rechts auf rechts mit ${S} Zugabe annähen. Die Enden schließen bündig mit den vorderen Kanten ab.`] : [`Sew the outer edge to the garment, right sides together, with ${S} allowance. One end stands out ${mm(over)} ${where[0]} as an underlap.`, `Die äußere Kante rechts auf rechts mit ${S} Zugabe annähen. Ein Ende steht ${where[1]} ${mm(over)} als Untertritt über.`],
    ['Fold the band lengthwise right sides together, close the short ends, turn it, tuck the inner edge under and topstitch.', 'Den Bund längs rechts auf rechts falten, die kurzen Enden schließen, wenden, die innere Kante einschlagen und absteppen.'],
    wrapped ? ['Sew on the straps or hooks so that the apron lies flat.', 'Riemen oder Haken so annähen, dass die Vorderbahn glatt liegt.'] : ['Sew the buttonhole and the button.', 'Knopfloch und Knopf nähen.'],
    knit && ['With knitted fabric, sew a strip of woven tape into the band seam so that it keeps its length.', 'Bei Strickstoff ein gewebtes Band in die Bundnaht mitfassen, damit sie ihre Länge behält.'],
  ], { pieces: ['band', ...pieceIds.slice(0, 2)], edges: ['top', 'waist'] })
}
