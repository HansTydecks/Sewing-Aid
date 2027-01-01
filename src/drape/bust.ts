import type { Draped } from './drape'

/** Front panel samples within 4 cm of the specified tape line. Exclude side seams and the back. */
export function bustFit(d: Draped, level: number, circumference: number) {
  const panel = d.panels.find((p) => p.name === 'front')
  if (!panel) return null
  const gap: number[] = [],
    stretch: number[] = []
  for (let i = panel.start; i < panel.start + panel.count; i++) {
    const x = d.positions[3 * i] * 1000,
      y = d.positions[3 * i + 1] * 1000,
      z = d.positions[3 * i + 2]
    if (Math.abs(y - level) > 40 || z <= 0 || Math.abs(x) > circumference * 0.14) continue
    gap.push(Math.max(0, d.gap[i] * 1000))
    stretch.push(Math.max(0, d.strain[i] * 100))
  }
  if (gap.length < 6) return null
  const percentile = (a: number[], p: number) => a.sort((x, y) => x - y)[Math.floor((a.length - 1) * p)]
  return { gap: percentile(gap, 0.5), stretch: percentile(stretch, 0.9) }
}

// Comparison cues for knit fabrics. They do not predict comfort or a commercial size.
export function fitCue(bust: { stretch: number; gap: number }, waist: { gap: number } | null, fabricStretch: number) {
  if (bust.stretch >= Math.max(4, fabricStretch * 0.25)) {
    if (waist && waist.gap > 20) return 'local'
    return 'pull'
  }
  return bust.gap > 20 ? 'room' : 'check'
}
