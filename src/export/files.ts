import type { jsPDF } from 'jspdf'
import type { Lang, Machine, Paper } from '../app/store'
import { REQUIRED, type Measurements } from '../body/measurements'
import { sheets, tile, type Item, type Placed, type Tiled } from '../draw/layout'
import { drawPiece } from '../draw/piece'
import { PALETTE, toSvg, type Prim, type Tone } from '../draw/prims'
import type { TshirtDraft } from '../garments/tshirt'
import { buildGuide } from '../garments/tshirt/guide'
import { cm, type Dict } from '../i18n'
import { pt } from '../pattern/geom'

export interface Job { /** What the garment is called, in the reader's language. */ name: string; t: Dict; lang: Lang; draft: TshirtDraft | import('../garments/lingerie/draft').LingerieDraft; m: Measurements; owner: string; date: string; paper: Paper; machine: Machine; fabricWidth: number; allowance: boolean }

const PAPER: Record<Paper, [number, number]> = { a4: [210, 297], letter: [215.9, 279.4] }
const MARGIN = 10
const PT = 72 / 25.4

/** The built-in PDF fonts know Western European letters only. */
const WESTERN = /[^\x20-\x7e\xa0-\xff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/g
export function plain(s: string): string {
  return s.replace(/−/g, '-').replace(/ł/g, 'l').replace(/Ł/g, 'L').replace(/đ/g, 'd').replace(/ı/g, 'i')
    .replace(WESTERN, (c) => c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(WESTERN, '')).replace(/\s+/g, ' ').trim()
}
const rgb = (t: Tone): [number, number, number] => [1, 3, 5].map((i) => parseInt(PALETTE[t].slice(i, i + 2), 16)) as [number, number, number]

/** Draws shapes at true size; coordinates are mm. */
function draw(doc: jsPDF, prims: Prim[], dx = 0, dy = 0, scale = 1, grey = false) {
  const X = (v: number) => v * scale + dx, Y = (v: number) => v * scale + dy
  const col = (t: Tone) => (grey && t === 'soft' ? rgb('ink') : rgb(t))
  for (const p of prims) {
    if (p.k === 'text') {
      const s = plain(p.s)
      if (!s) continue
      doc.setFont('helvetica', p.bold ? 'bold' : 'normal').setFontSize(p.size * scale * PT).setTextColor(...rgb(p.tone ?? 'ink'))
      // jsPDF turns text about its start, so anchored text is placed by hand.
      const w = doc.getTextWidth(s) * (p.anchor === 'middle' ? 0.5 : p.anchor === 'end' ? 1 : 0), a = ((p.angle ?? 0) * Math.PI) / 180
      doc.text(s, X(p.at.x) - w * Math.cos(a), Y(p.at.y) - w * Math.sin(a), { angle: -(p.angle ?? 0) })
      continue
    }
    if (p.fill) doc.setFillColor(...rgb(p.fill))
    if (p.stroke) {
      doc.setDrawColor(...col(p.stroke)).setLineWidth((p.w ?? 0.3) * scale).setLineJoin('round')
      const dash = p.k === 'line' && p.dash ? p.dash.map((v) => v * scale) : []
      doc.setLineCap(dash.length ? 'butt' : 'round').setLineDashPattern(dash, 0)
    }
    const how = p.fill && p.stroke ? 'FD' : p.fill ? 'F' : 'S'
    if (p.k === 'dot') { doc.circle(X(p.at.x), Y(p.at.y), p.r * scale, how); continue }
    p.pts.forEach((q, i) => (i ? doc.lineTo(X(q.x), Y(q.y)) : doc.moveTo(X(q.x), Y(q.y))))
    if (p.close) doc.close()
    if (how === 'FD') doc.fillStroke(); else if (how === 'F') doc.fill(); else doc.stroke()
  }
  doc.setLineDashPattern([], 0)
}

function clipped(doc: jsPDF, x: number, y: number, w: number, h: number, f: () => void) {
  doc.saveGraphicsState()
  doc.rect(x, y, w, h, null).clip().discardPath()
  f()
  doc.restoreGraphicsState()
}

/** Extent of a shape, generous for text. */
function reach(p: Prim): [number, number, number, number] {
  if (p.k === 'line') return [Math.min(...p.pts.map((q) => q.x)), Math.min(...p.pts.map((q) => q.y)), Math.max(...p.pts.map((q) => q.x)), Math.max(...p.pts.map((q) => q.y))]
  const r = p.k === 'dot' ? p.r : p.s.length * p.size * 0.7
  return [p.at.x - r, p.at.y - r, p.at.x + r, p.at.y + r]
}

const items = (j: Job): Item[] => j.draft.pieces.map((p) => ({
  id: p.id, turn: p.id !== 'front' && p.id !== 'back',
  ...drawPiece(p, { t: j.t, lang: j.lang, allowance: j.allowance, owner: j.owner, date: j.date }),
}))

function testSquare(t: Dict): Prim[] {
  const S = 101.6
  return [
    { k: 'line', pts: [pt(0, 0), pt(100, 0), pt(100, 100), pt(0, 100)], close: true, stroke: 'ink', w: 0.3 },
    { k: 'text', at: pt(50, 50), s: t.pdf.square, size: 4.4, anchor: 'middle', bold: true },
    { k: 'line', pts: [pt(0, 108), pt(S, 108)], stroke: 'ink', w: 0.3 },
    ...[0, 1, 2, 3, 4].map((i): Prim => ({ k: 'line', pts: [pt(i * 25.4, 105.5), pt(i * 25.4, 110.5)], stroke: 'ink', w: 0.3 })),
    { k: 'text', at: pt(S / 2, 114.5), s: t.pdf.inch, size: 3.4, anchor: 'middle' },
  ]
}

const letter = (r: number) => String.fromCharCode(65 + (r % 26))
export const tileSize = (p: Paper): [number, number] => [PAPER[p][0] - 2 * MARGIN, PAPER[p][1] - 2 * MARGIN]
export const tiledPattern = (j: Job): Tiled => tile(items(j), ...tileSize(j.paper))
export const a0Pattern = (j: Job): Placed[][] => sheets([...items(j), { id: 'test', prims: testSquare(j.t), box: { x0: 0, y0: 0, x1: 102, y1: 116 } }])

export async function makeTiled(j: Job, plan = tiledPattern(j)): Promise<jsPDF> {
  const { jsPDF } = await import('jspdf'), { t } = j, [pw, ph] = PAPER[j.paper]
  const doc = new jsPDF({ unit: 'mm', format: [pw, ph], compress: true }), pages = plan.tiles.length + 1
  const txt = (s: string, x: number, y: number, size: number, bold = false, tone: Tone = 'ink') => draw(doc, [{ k: 'text', at: pt(x, y), s, size, bold, tone }])
  doc.setProperties({ title: j.name })

  // ---- First page: test square, what goes where
  txt(j.name, MARGIN, 22, 9, true)
  txt([j.owner, t.pdf.made(j.date)].filter(Boolean).join('. '), MARGIN, 30, 4)
  draw(doc, testSquare(t), MARGIN, 38)
  let y = 42
  const x = 122, colW = pw - MARGIN - x
  txt(t.pdf.assembly, x, y, 3.9, true)
  y += 7
  t.pdf.assemblyText.forEach((s, i) => { doc.setFont('helvetica', 'normal').setFontSize(3.5 * PT); for (const l of doc.splitTextToSize(plain(`${i + 1}. ${s}`), colW) as string[]) { txt(l, x, y, 3.5); y += 4.9 } y += 1 })
  y += 4
  txt(t.pdf.body, x, y, 3.5, true)
  for (const k of REQUIRED) { y += 5; txt(`${t.measure[k]}: ${cm(j.lang, j.m[k])}`, x, y, 3.5) }

  const mapTop = 168, s = Math.min((pw - 2 * MARGIN) / (plan.cols * plan.tw), (ph - mapTop - 18) / (plan.rows * plan.th))
  draw(doc, plan.placed.flatMap((p) => p.prims.filter((q) => q.k === 'line' && q.close && q.stroke === 'ink').map((q): Prim => ({ ...q, k: 'line', fill: 'wrong', stroke: 'ink', w: 0.25 / s } as Prim))), MARGIN, mapTop, s)
  const has = new Set(plan.tiles.map((q) => q.row * 100 + q.col))
  for (let r = 0; r < plan.rows; r++) for (let c = 0; c < plan.cols; c++) {
    if (!has.has(r * 100 + c)) continue
    const X = MARGIN + c * plan.tw * s, Y = mapTop + r * plan.th * s, w = plan.tw * s, h = plan.th * s
    draw(doc, [{ k: 'line', pts: [pt(X, Y), pt(X + w, Y), pt(X + w, Y + h), pt(X, Y + h)], close: true, stroke: 'soft', w: 0.2 }, { k: 'text', at: pt(X + 1.5, Y + 4.6), s: `${letter(r)}${c + 1}`, size: 3.6, bold: true, tone: 'sew' }])
  }
  txt(`${t.pdf.page(1, pages)}. ${t.pdf.blank}`, MARGIN, ph - 6, 3, false, 'soft')

  // ---- Pattern pages
  const boxes = plan.placed.flatMap((p) => p.prims).map((q) => ({ q, b: reach(q) }))
  plan.tiles.forEach((q, i) => {
    doc.addPage([pw, ph])
    const x0 = q.col * plan.tw, y0 = q.row * plan.th, { tw, th } = plan
    clipped(doc, MARGIN, MARGIN, tw, th, () => draw(doc, boxes.filter(({ b }) => b[0] < x0 + tw + 1 && b[2] > x0 - 1 && b[1] < y0 + th + 1 && b[3] > y0 - 1).map((o) => o.q), MARGIN - x0, MARGIN - y0, 1, true))
    const F: Prim[] = [{ k: 'line', pts: [pt(0, 0), pt(tw, 0), pt(tw, th), pt(0, th)], close: true, stroke: 'soft', w: 0.15 }]
    // Half diamonds complete each other across neighbouring pages.
    const near = (r: number, c: number) => has.has(r * 100 + c), D = 4
    const half = (a: number, b: number, dx: number, dy: number, s: string) => {
      F.push({ k: 'line', pts: [pt(a - dy * D, b - dx * D), pt(a + dx * D, b + dy * D), pt(a + dy * D, b + dx * D)], close: true, fill: 'soft' }, { k: 'text', at: pt(a + dx * (D + 3.4), b + dy * (D + 2.6) + 1), s, size: 2.6, anchor: 'middle', tone: 'soft' })
    }
    const row = letter(q.row), below = letter(q.row + 1), above = letter(q.row - 1), n = q.col + 1
    if (near(q.row, q.col - 1)) half(0, th / 2, 1, 0, `${row}${n - 1}|${row}${n}`)
    if (near(q.row, q.col + 1)) half(tw, th / 2, -1, 0, `${row}${n}|${row}${n + 1}`)
    if (near(q.row - 1, q.col)) half(tw / 2, 0, 0, 1, `${above}${n}|${row}${n}`)
    if (near(q.row + 1, q.col)) half(tw / 2, th, 0, -1, `${row}${n}|${below}${n}`)
    F.push({ k: 'text', at: pt(3, 9), s: row + n, size: 8, bold: true, tone: 'faint' })
    draw(doc, F, MARGIN, MARGIN)
    txt(`${t.pdf.sheet(row + n)}, ${t.pdf.page(i + 2, pages)}. ${j.name}${j.owner ? ', ' + j.owner : ''}`, MARGIN, ph - 4.5, 2.8, false, 'soft')
  })
  return doc
}

export async function makeA0(j: Job, plan = a0Pattern(j)): Promise<jsPDF> {
  const { jsPDF } = await import('jspdf'), { t } = j, size: [number, number] = [841, 1189]
  const doc = new jsPDF({ unit: 'mm', format: size, compress: true })
  doc.setProperties({ title: j.name })
  plan.forEach((sheet, i) => {
    if (i) doc.addPage(size)
    draw(doc, sheet.flatMap((p) => p.prims), 20, 20, 1, true)
    draw(doc, [{ k: 'text', at: pt(20, size[1] - 18), s: [j.name, j.owner, j.date, t.pdf.page(i + 1, plan.length)].filter(Boolean).join(', '), size: 7, bold: true }])
  })
  return doc
}

export function makeSvg(j: Job): string {
  const placed = sheets(items(j), 801, Infinity)[0], w = Math.max(...placed.map((p) => p.x + p.w)) + 20, h = Math.max(...placed.map((p) => p.y + p.h)) + 20
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${w.toFixed(1)}mm" height="${h.toFixed(1)}mm" viewBox="-10 -10 ${w.toFixed(1)} ${h.toFixed(1)}">`
    + placed.map((p) => `<g id="${p.id}">${toSvg(p.prims)}</g>`).join('\n') + '</svg>\n'
}

export async function makeGuide(j: Job): Promise<jsPDF> {
  const { jsPDF } = await import('jspdf'), { t } = j, [pw, ph] = PAPER[j.paper], L = 16, R = pw - 16, bottom = ph - 18
  const doc = new jsPDF({ unit: 'mm', format: [pw, ph], compress: true }), g = buildGuide(j.draft, t, j.lang, j.machine, j.fabricWidth)
  doc.setProperties({ title: `${plain(j.name)}: ${plain(t.pdf.guideTitle)}` })
  let y = 24
  const split = (s: string, w: number, size: number, bold = false) => { doc.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size * PT); return doc.splitTextToSize(plain(s), w) as string[] }
  const put = (lines: string[], x: number, size: number, bold = false, tone: Tone = 'ink') => { for (const s of lines) { draw(doc, [{ k: 'text', at: pt(x, y), s, size, bold, tone }]); y += size * 1.42 } }
  const room = (h: number) => { if (y + h > bottom) { doc.addPage([pw, ph]); y = 22 } }
  const picture = (p: { prims: Prim[]; w: number; h: number }, x: number, top: number, w: number) => { const s = w / p.w; clipped(doc, x, top, w, p.h * s, () => draw(doc, p.prims, x, top, s)) }

  const done = g.steps[g.steps.length - 1].picture!, dw = 62
  picture(done, R - dw, 14, dw)
  put([j.name], L, 10, true)
  put(split([t.pdf.guideTitle, j.owner, j.date].filter(Boolean).join(', '), R - dw - L - 6, 4.2), L, 4.2)
  y += 6
  put([t.sew.need], L, 5.4, true)
  y += 1
  for (const m of g.materials) { const w = y < 14 + dw * (done.h / done.w) + 4 ? R - dw - L - 10 : R - L - 6; put(split('•  ' + m.text, w, 4), L, 4); if (m.more) put(split(m.more, w - 5, 3.5), L + 5, 3.5, false, 'soft') }
  y = Math.max(y, 14 + dw * (done.h / done.w)) + 6
  put([t.sew.cutting], L, 5.4, true)
  y += 1
  const planW = Math.min(92, (150 * g.cutting.picture.w) / g.cutting.picture.h), planH = (planW * g.cutting.picture.h) / g.cutting.picture.w
  room(planH + 4)
  const top = y - 3
  picture(g.cutting.picture, L, top, planW)
  const tx = L + planW + 8, tw = R - tx
  put(split(g.cutting.text, tw, 3.8), tx, 3.8)
  y += 3
  for (const p of g.list) { put(split(`${p.no}  ${p.name}`, tw, 3.8, true), tx, 3.8, true); for (const c of p.cuts) put(split(c, tw - 5, 3.6), tx + 5, 3.6) }
  y = Math.max(y, top + planH) + 9

  room(40)
  put([t.sew.steps], L, 5.4, true)
  y += 1
  for (const s of g.stitch) put(split(s, R - L, 3.8), L, 3.8, false, 'soft')
  y += 4
  const picW = 62
  g.steps.forEach((s, i) => {
    const w = s.picture ? R - L - picW - 8 : R - L, lines = s.text.map((x) => split('•  ' + x, w, 4)), tip = s.tip ? split(s.tip, w, 3.7) : []
    const textH = 8 + lines.flat().length * 5.68 + lines.length + tip.length * 5.3 + 2, picH = s.picture ? (picW * s.picture.h) / s.picture.w : 0
    room(Math.max(textH, picH) + 4)
    const at = y
    if (s.picture) picture(s.picture, R - picW, at - 4, picW)
    put(split(`${i + 1}. ${s.title}`, w, 4.8, true), L, 4.8, true)
    y += 0.8
    for (const l of lines) { put(l, L, 4); y += 1 }
    if (tip.length) put(tip, L, 3.7, false, 'pin')
    y = Math.max(y, at - 4 + picH) + 7
  })
  const n = doc.getNumberOfPages()
  for (let i = 1; i <= n; i++) { doc.setPage(i); draw(doc, [{ k: 'text', at: pt(R, ph - 9), s: t.pdf.page(i, n), size: 3.2, anchor: 'end', tone: 'soft' }]) }
  return doc
}
