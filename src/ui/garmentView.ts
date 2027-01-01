import * as THREE from 'three'
import type { Draped } from '../drape/drape'
import type { Drapable } from '../garments'
import type { SkirtDraft } from '../garments/skirt/draft'
import { isKnit } from '../garments/skirt/options'
import type { TshirtDraft } from '../garments/tshirt/draft'
import type { KitDraft, Tint } from '../garments/kit/build'
import { CLOTHS } from '../garments/kit/options'
import type { BodyShape } from './bodyShape'
import { dress, isRib, trimmed } from './kitView'

export type ViewMode = 'fabric' | 'fit'
export interface GarmentColors { fabric: string; trim: string; button: string; thread: string }

/** Fit map scale: stretch counts as tight, distance from the skin as loose. */
export const FIT_STOPS = [
  { at: -1, color: '#3f6fb5' }, { at: -0.4, color: '#8fb3d9' }, { at: 0, color: '#ece7dc' }, { at: 0.5, color: '#f0a35e' }, { at: 1, color: '#c8372d' },
]
export function fitValue(strain: number, gap: number, stretch: number): number {
  const tight = Math.max(0, strain - 0.005) / Math.max(0.04, (stretch / 100) * 0.5)
  if (tight > 0.06) return Math.min(1, tight)
  return -Math.min(1, Math.max(0, gap - 0.008) / 0.055)
}

type Point = (x: number, y: number, lift: number) => { p: THREE.Vector3; n: THREE.Vector3 }

/** Edges that are sewn to something; the others are hems and openings. */
const SEWN = { tshirt: /^(shoulder|side|armhole|cap|under|front|back|neckline|rib|join)/, skirt: /^(waist|side|centre|dart|low|top|end|f\d|b\d)/, kit: /^(shoulder|side|armhole|cap|under|neckline|rib|join|waist|inner|crotch|centre|low|top|end|front|back|fR|fL|bR|bL)/ }

/** The cloth is drawn a little in front of the body; what is sewn onto it has to come before the cloth, or it vanishes from afar. */
const nearer = (units: number) => ({ polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -units })

/** Draws the draped garment with its seams, stitching, buttons and zip. */
export class GarmentView {
  readonly group = new THREE.Group()
  private mat = new THREE.MeshStandardMaterial({ roughness: 0.92, side: THREE.DoubleSide, vertexColors: true, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -400 })
  /** The same cloth for sheets that are cut out of a larger shape. */
  private cutMat = this.mat.clone()
  private uniforms = { uFit: { value: 0 }, uThread: { value: new THREE.Color() }, uHem: { value: 25 }, uWeave: { value: 0 } }

  constructor() {
    const u = this.uniforms
    for (const mat of [this.mat, this.cutMat]) mat.onBeforeCompile = (s) => {
      const cut = mat === this.cutMat
      Object.assign(s.uniforms, u)
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 aLine; attribute vec2 aCloth; attribute float aRib; varying vec4 vLine; varying vec2 vCloth; varying float vRib;${cut ? ' attribute float aCut; varying float vCut;' : ''}`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLine = aLine; vCloth = aCloth; vRib = aRib;' + (cut ? ' vCut = aCut;' : ''))
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform float uFit; uniform vec3 uThread; uniform float uHem; uniform float uWeave; varying vec4 vLine; varying vec2 vCloth; varying float vRib;${cut ? ' varying float vCut;' : ''}
        float stitch(float d, float at, float run) {
          float w = max(0.45, fwidth(d) * 0.6), line = 1.0 - smoothstep(w, w * 1.9, abs(d - at));
          float dash = smoothstep(0.18, 0.3, abs(fract(run / 3.2) - 0.5) * 2.0), fine = clamp(1.6 - fwidth(run) * 0.9, 0.0, 1.0);
          return line * mix(0.62, dash, fine);
        }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        ${cut ? 'if (vCut < 0.0) discard;' : ''}
        {
          float px = max(fwidth(vCloth.x), fwidth(vCloth.y));
          // Knit rows, only where the screen is fine enough to show them.
          float knit = clamp(1.4 - px * 1.6, 0.0, 1.0) * (1.0 - vRib) * (1.0 - step(0.5, uWeave));
          diffuseColor.rgb *= 1.0 - knit * 0.10 * (0.5 + 0.5 * sin(vCloth.x * 4.2 + 1.4 * abs(sin(vCloth.y * 2.6))));
          // Denim shows its diagonal weave.
          diffuseColor.rgb *= 1.0 - step(1.5, uWeave) * (1.0 - step(2.5, uWeave)) * clamp(1.5 - px * 1.3, 0.0, 1.0) * 0.16 * (0.5 + 0.5 * sin((vCloth.x + vCloth.y) * 3.4));
          // Quilting in diamonds, and the soft surface of towelling and fleece.
          vec2 q = vec2(vCloth.x + vCloth.y, vCloth.x - vCloth.y) / 78.0, e = abs(fract(q) - 0.5);
          diffuseColor.rgb *= 1.0 - step(2.5, uWeave) * (1.0 - step(3.5, uWeave)) * 0.34 * (1.0 - smoothstep(0.0, 0.09, 0.5 - max(e.x, e.y)));
          diffuseColor.rgb *= 1.0 - step(3.5, uWeave) * clamp(1.5 - px * 0.9, 0.0, 1.0) * 0.16 * (0.5 + 0.5 * sin(vCloth.x * 2.7 + sin(vCloth.y * 1.9) * 2.0) * sin(vCloth.y * 2.3 + sin(vCloth.x * 1.3)));
          float rib = vRib * clamp(2.2 - fwidth(vCloth.x) * 1.1, 0.0, 1.0);
          diffuseColor.rgb *= 1.0 - rib * 0.22 * smoothstep(-0.2, 0.9, sin(vCloth.x * 2.1));
          float seam = 1.0 - smoothstep(0.3, 1.5 + px, min(vLine.x, vLine.w));
          diffuseColor.rgb *= 1.0 - 0.38 * seam;
          float run = vCloth.x + vCloth.y * 0.35;
          float st = max(stitch(vLine.y, uHem - 2.0, vCloth.x), stitch(vLine.y, uHem - 7.0, vCloth.x + 1.1) * (1.0 - step(0.5, uWeave)));
          st = max(st, stitch(vLine.z, 4.0, run));
          diffuseColor.rgb = mix(diffuseColor.rgb, uThread, st * 0.55 * (1.0 - uFit * 0.7));
        }`)
    }
    this.mat.customProgramCacheKey = () => 'garment'
    this.cutMat.customProgramCacheKey = () => 'garment-cut'
  }

  private drawn = new WeakMap<Draped, Float32Array>()

  update(d: Draped, draft: Drapable, look: GarmentColors, mode: ViewMode, body?: BodyShape) {
    // Collar and placket are built onto the shirt, so the map has nothing to say about them: plain grey.
    const colors = mode === 'fit' ? { ...look, trim: '#9aa5a0', button: '#dfe4e1', thread: '#4c5652' } : look
    this.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose() })
    this.group.clear()
    const n = d.positions.length / 3, color = new Float32Array(n * 3), rib = new Float32Array(n), known = this.drawn.get(d), line = known ?? new Float32Array(n * 4).fill(99)
    const main = new THREE.Color(colors.fabric), trim = new THREE.Color(colors.trim), c = new THREE.Color()
    const stops = FIT_STOPS.map((s) => ({ at: s.at, c: new THREE.Color(s.color) }))
    for (const p of d.panels) {
      const band = /^(neckband|waistband|cuff|armband|roll)/.test(p.name), added = p.name === 'collar' || p.name === 'roll'
      const isTrim = draft.base === 'kit' ? trimmed(draft, p.name) : draft.base === 'tshirt' && ((band && draft.options.bandCloth === 'rib') || p.name === 'collar')
      const ribbed = draft.base === 'kit' && isRib(draft, p.name)
      for (let i = p.start; i < p.start + p.count; i++) {
        if (mode === 'fit' && !added) {
          const v = fitValue(d.strain[i], d.gap[i], band ? 120 : draft.options.stretch)
          const k = Math.max(1, stops.findIndex((s) => s.at >= v)), a = stops[k - 1], b = stops[k]
          c.copy(a.c).lerp(b.c, (v - a.at) / (b.at - a.at))
        } else c.copy(isTrim || (added && mode === 'fit') ? trim : main)
        color.set([c.r, c.g, c.b], i * 3)
        rib[i] = draft.base === 'kit' ? (ribbed ? 1 : 0) : isTrim && band ? 1 : 0
      }
      if (!known) this.lines(d, p, line, draft)
    }
    this.drawn.set(d, line)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(d.positions, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(d.normals, 3))
    g.setAttribute('color', new THREE.BufferAttribute(color, 3))
    g.setAttribute('clearance', new THREE.BufferAttribute(d.gap, 1))
    g.setAttribute('aCloth', new THREE.BufferAttribute(d.uv, 2))
    g.setAttribute('aRib', new THREE.BufferAttribute(rib, 1))
    g.setAttribute('aLine', new THREE.BufferAttribute(line, 4))
    g.setIndex(new THREE.BufferAttribute(d.triangles, 1))
    this.uniforms.uFit.value = mode === 'fit' ? 1 : 0
    this.uniforms.uThread.value.set(colors.thread)
    this.uniforms.uHem.value = draft.options.hemDepth
    const mesh = new THREE.Mesh(g, this.mat)
    mesh.castShadow = mesh.receiveShadow = true
    if (d.triangles.length) this.group.add(mesh)
    if (draft.base === 'kit') {
      const c = CLOTHS[draft.options.cloth]
      this.uniforms.uWeave.value = c.look
      for (const m of [this.mat, this.cutMat]) { m.roughness = c.rough; m.opacity = draft.options.cloth === 'tulle' ? 0.45 : 1; m.transparent = m.opacity < 1; m.depthWrite = !m.transparent }
      if (body) this.kit(d, draft, colors, body, mode)
      return
    }
    for (const m of [this.mat, this.cutMat]) { m.roughness = 0.92; m.opacity = 1; m.transparent = false; m.depthWrite = true }
    this.uniforms.uWeave.value = draft.base === 'tshirt' || isKnit(draft.options.cloth) ? 0 : draft.options.cloth === 'denim' ? 2 : 1
    if (draft.base === 'skirt') this.skirt(d, draft, colors)
    else if (draft.options.placket) this.placket(d, draft, colors)
  }

  /** Distance of every vertex from the sewn edges, the hem and the neckline, for drawing seams and stitching. */
  private lines(d: Draped, p: Draped['panels'][number], out: Float32Array, draft: Drapable) {
    const near = (ids: number[], i: number) => {
      let best = 99
      for (let k = 1; k < ids.length; k++) {
        const ax = d.uv[ids[k - 1] * 2], ay = d.uv[ids[k - 1] * 2 + 1], bx = d.uv[ids[k] * 2], by = d.uv[ids[k] * 2 + 1], x = d.uv[i * 2], y = d.uv[i * 2 + 1]
        const l = (bx - ax) ** 2 + (by - ay) ** 2, t = l ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l)) : 0
        best = Math.min(best, Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)))
      }
      return best
    }
    const E = Object.entries(d.edges).filter(([k]) => k.startsWith(p.name + '.')).map(([k, v]) => [k.slice(p.name.length + 1), v] as const)
    const sewn = E.filter(([k]) => SEWN[draft.base].test(k)), down = sewn.filter(([k]) => /^(side|under|centre|dart|end|inner|crotch)/.test(k)), across = sewn.filter((e) => !down.includes(e))
    const hem = E.filter(([k]) => /^hem/.test(k)), neck = E.filter(([k]) => /^neckline/.test(k)), slit = E.filter(([k]) => /^slit/.test(k))
    // The zip lies under the upper part of the centre back.
    const zip = draft.base === 'skirt' && draft.zip ? E.filter(([k]) => /^centre/.test(k)).map(([, v]) => v.filter((i) => d.uv[i * 2 + 1] < draft.zip - draft.options.bandHeight)) : []
    for (let i = p.start; i < p.start + p.count; i++) {
      // Seams that run down and seams that run across are kept apart: where both meet, a shared distance would fill the whole corner.
      if (p.name !== 'collar') { out[i * 4] = Math.min(99, ...across.map(([, v]) => near(v, i))); out[i * 4 + 3] = Math.min(99, ...down.map(([, v]) => near(v, i))) }
      if (hem.length) out[i * 4 + 1] = Math.min(...hem.map(([, v]) => near(v, i)))
      if (neck.length) out[i * 4 + 2] = Math.min(...neck.map(([, v]) => near(v, i)))
      if (slit.length) out[i * 4 + 2] = Math.min(out[i * 4 + 2], ...slit.map(([, v]) => near(v, i) - 6))
      if (zip.length) out[i * 4 + 2] = Math.min(out[i * 4 + 2], ...zip.map((v) => near(v, i) - 3))
      if (p.name === 'collar') out[i * 4 + 2] = Math.min(...E.filter(([k]) => /^(outer|point)/.test(k)).map(([, v]) => near(v, i)))
    }
  }

  private kit(d: Draped, draft: KitDraft, colors: GarmentColors, body: BodyShape, mode: ViewMode) {
    const main = new THREE.Color(mode === 'fit' ? '#dcd8cf' : colors.fabric), trim = new THREE.Color(colors.trim), dark = main.clone().multiplyScalar(0.45)
    // Trimmings in the colour of the cloth are drawn a shade deeper, otherwise nobody could see them.
    if (trim.equals(main)) trim.multiplyScalar(0.86)
    const light = main.clone().lerp(new THREE.Color('#ffffff'), 0.35), tints: Record<Tint, THREE.Color> = { main, trim, dark, lining: light }
    dress(this.group, {
      cloth: this.cutMat, metal: new THREE.MeshStandardMaterial({ color: '#b4b9bc', roughness: 0.35, metalness: 0.5, ...nearer(700) }), tint: (t) => tints[t], surface: (n) => this.surface(d, n),
      buttons: (list, size, slot, lift) => this.buttons(list, size, slot, lift, colors),
    }, d, draft, body)
  }

  /** The buttoned placket lies on the front, with the buttons on centre front. */
  private placket(d: Draped, draft: TshirtDraft, colors: GarmentColors) {
    const o = draft.options, pw = o.placketWidth, L = o.placketLength
    const top = draft.finished.neckDepth, neck = [...d.edges['front.necklineL'], ...d.edges['front.necklineR']]
    const neckY = (x: number) => {
      for (let k = 1; k < neck.length; k++) {
        const a = d.uv[neck[k - 1] * 2], b = d.uv[neck[k] * 2]
        if ((a - x) * (b - x) <= 0 && a !== b) return d.uv[neck[k - 1] * 2 + 1] + ((x - a) / (b - a)) * (d.uv[neck[k] * 2 + 1] - d.uv[neck[k - 1] * 2 + 1])
      }
      return top
    }
    const at = this.surface(d, 'front')
    this.strip(at, pw, 2, Math.ceil(L / 8), (x, r) => { const y0 = neckY(x); return y0 + (top + L - y0) * r }, (x, y) => Math.min(pw / 2 - Math.abs(x), top + L - y) + 1, colors.trim)
    this.buttons(draft.buttons.filter((y) => y <= L).map((y) => ({ at, x: 0, y: top + y, across: false })), o.buttonSize, draft.buttonhole, 2.6, colors)
  }

  /** Waistband and front edge with buttons, or the pull of the zip at centre back. */
  private skirt(d: Draped, draft: SkirtDraft, colors: GarmentColors) {
    const o = draft.options, bh = o.bandHeight, band = this.surface(d, 'band')
    if (o.closing === 'buttons') {
      const front = this.surface(d, 'front'), w = 2 * draft.overlap, L = draft.finished.length
      this.strip(front, w, 1.3, Math.ceil(L / 12), (_, r) => L * r, (x) => w / 2 - Math.abs(x) + 1, colors.fabric)
      this.strip(band, w, 1.3, 6, (_, r) => -bh + bh * r, (x, y) => Math.min(w / 2 - Math.abs(x), y + bh) + 1, colors.fabric)
      this.buttons([{ at: band, x: 0, y: -bh / 2, across: true }, ...draft.buttons.map((y) => ({ at: front, x: 0, y, across: false }))], Math.min(o.buttonSize, bh), draft.buttonhole, 1.9, colors)
    }
    if (o.closing === 'zip') {
      const end = d.edges['band.endR'].reduce((m, i) => Math.max(m, d.uv[i * 2]), 0), { p, n } = band(end - 0.5, -bh + 9, 0.0015), low = band(end - 0.5, -2, 0.0015).p
      const metal = new THREE.MeshStandardMaterial({ color: '#b4b9bc', roughness: 0.35, metalness: 0.5, ...nearer(700) }), up = p.clone().sub(low).normalize(), side = new THREE.Vector3().crossVectors(up, n).normalize()
      const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, up, new THREE.Vector3().crossVectors(side, up)))
      for (const [w, h, t, down, out] of [[6, 9, 2, 0, 0], [4, 17, 0.9, 9, 1.5]]) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w / 1000, h / 1000, t / 1000), metal)
        m.quaternion.copy(turn); m.position.copy(p).addScaledVector(up, -down / 1000).addScaledVector(n, out / 1000); m.castShadow = true
        this.group.add(m)
      }
    }
  }

  /** Finds the point of the draped cloth that belongs to a point of the pattern, lifted off it by some metres. */
  private surface(d: Draped, name: string): Point {
    const panel = d.panels.find((p) => p.name === name)!
    return (x, y, lift) => {
      let best = -Infinity, P = new THREE.Vector3(), N = new THREE.Vector3(0, 0, 1)
      for (let t = panel.triStart; t < panel.triStart + panel.triCount; t += 3) {
        const [a, b, c] = [d.triangles[t], d.triangles[t + 1], d.triangles[t + 2]], ax = d.uv[a * 2], ay = d.uv[a * 2 + 1]
        if (Math.abs(ax - x) > 40 || Math.abs(ay - y) > 40) continue
        const bx = d.uv[b * 2], by = d.uv[b * 2 + 1], cx = d.uv[c * 2], cy = d.uv[c * 2 + 1]
        const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if (Math.abs(det) < 1e-9) continue
        const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / det, v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / det, w = 1 - u - v
        const m = Math.min(u, v, w)
        if (m > best) {
          best = m
          const mix = (arr: Float32Array) => new THREE.Vector3(...[0, 1, 2].map((k) => u * arr[a * 3 + k] + v * arr[b * 3 + k] + w * arr[c * 3 + k]) as [number, number, number])
          P = mix(d.positions); N = mix(d.normals).normalize()
          if (m >= 0) break
        }
      }
      // Far beyond the cloth there is no such place: Sheets leaves these points out.
      if (best < -2) return { p: new THREE.Vector3(), n: N }
      return { p: P.addScaledVector(N, lift), n: N }
    }
  }

  /** A thin raised strip along a panel: flat on top with its long sides turned down. */
  private strip(at: Point, pw: number, high: number, rows: number, along: (x: number, r: number) => number, stitch: (x: number, y: number) => number, colour: string) {
    const k9 = high * 0.9, cols = [[-pw / 2, 0], [-pw / 2, k9], [-pw / 4, high], [0, high], [pw / 4, high], [pw / 2, k9], [pw / 2, 0]]
    const pos: number[] = [], uv: number[] = [], col: number[] = [], lines: number[] = [], idx: number[] = [], c = new THREE.Color(colour)
    for (let r = 0; r <= rows; r++) cols.forEach(([x, h]) => {
      const y = along(x, r / rows), q = at(x, y, (r === rows ? h * 0.4 : h) / 1000 + 0.0004)
      pos.push(q.p.x, q.p.y, q.p.z); uv.push(x, y); col.push(c.r, c.g, c.b)
      lines.push(99, 99, stitch(x, y), 99)
    })
    const w = cols.length
    for (let r = 0; r < rows; r++) for (let k = 0; k < w - 1; k++) { const a = r * w + k; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1) }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    g.setAttribute('aCloth', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aLine', new THREE.Float32BufferAttribute(lines, 4))
    g.setAttribute('aRib', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3), 1))
    g.setIndex(idx); g.computeVertexNormals()
    const strip = new THREE.Mesh(g, this.mat)
    strip.castShadow = strip.receiveShadow = true
    this.group.add(strip)
  }

  private buttons(list: { at: Point; x: number; y: number; across: boolean }[], size: number, slot: number, lift: number, colors: GarmentColors) {
    const R = size / 2000, button = buttonGeometry(R)
    const mat = new THREE.MeshStandardMaterial({ color: colors.button, roughness: 0.32, ...nearer(700) }), dark = new THREE.MeshStandardMaterial({ color: colors.thread, roughness: 1, ...nearer(900) })
    for (const { at, x, y, across } of list) {
      const { p, n } = at(x, y, lift / 1000)
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n)
      const b = new THREE.Mesh(button, mat)
      b.position.copy(p); b.quaternion.copy(q); b.castShadow = true
      const thread = new THREE.Mesh(new THREE.BoxGeometry(R * 0.5, R * 0.1, R * 0.06), dark)
      const hole = new THREE.Mesh(new THREE.PlaneGeometry(0.0011, slot / 1000), dark)
      hole.position.copy(p).addScaledVector(n, -0.0002); hole.quaternion.copy(q)
      if (across) hole.rotateZ(Math.PI / 2)
      for (const k of [-1, 1]) { const t = thread.clone(); t.position.set(0, k * R * 0.22, R * 0.32); b.add(t) }
      this.group.add(b, hole)
    }
  }
}

function buttonGeometry(r: number) {
  const s = [[0, 0.2], [0.55, 0.2], [0.66, 0.34], [0.9, 0.34], [1, 0.22], [1, 0]].map(([x, y]) => new THREE.Vector2(x * r, y * r))
  return new THREE.LatheGeometry(s.reverse(), 40).rotateX(Math.PI / 2)
}
