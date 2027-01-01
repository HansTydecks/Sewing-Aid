import * as THREE from 'three'
import type { BodyData } from '../body/mesh'
import type { Rig } from '../body/rig'
import type { Draped } from '../drape/drape'
import type { Picture } from '../drape/shown'
import { Riders, type Ground } from './riders'
import type { Drapable } from '../garments'
import type { SkirtDraft } from '../garments/skirt/draft'
import { isKnit } from '../garments/skirt/options'
import type { TshirtDraft } from '../garments/tshirt/draft'
import type { KitDraft, Tint } from '../garments/kit/build'
import { CLOTHS } from '../garments/kit/options'
import type { BodyShape } from './bodyShape'
import { dress, isRib, trimmed, type Hung } from './kitView'

export type ViewMode = 'fabric' | 'fit'
export interface GarmentColors { fabric: string; trim: string; button: string; thread: string }

/** Fit map scale: stretch counts as tight, distance from the skin as loose. */
export const FIT_STOPS = [
  { at: -1, color: '#3f6fb5' }, { at: -0.4, color: '#8fb3d9' }, { at: 0, color: '#ece7dc' }, { at: 0.5, color: '#f0a35e' }, { at: 1, color: '#c8372d' },
]
export function fitValue(strain: number, gap: number, stretch: number): number {
  const tight = Math.max(0, strain - 0.005) / Math.max(0.04, (stretch / 100) * 0.5)
  // Where both are small, one colour runs into the other.
  const t = Math.max(0, Math.min(1, (tight - 0.02) / 0.1)), loose = Math.min(1, Math.max(0, gap - 0.008) / 0.055)
  return Math.min(1, tight) * t - loose * (1 - t)
}

const STOPS = FIT_STOPS.map((s) => ({ at: s.at, c: new THREE.Color(s.color) }))
function shade(v: number, out: Float32Array, o: number) {
  const k = Math.max(1, STOPS.findIndex((s) => s.at >= v)), a = STOPS[k - 1], b = STOPS[k], t = (v - a.at) / (b.at - a.at)
  out[o] = a.c.r + (b.c.r - a.c.r) * t; out[o + 1] = a.c.g + (b.c.g - a.c.g) * t; out[o + 2] = a.c.b + (b.c.b - a.c.b) * t
}
/** How deep every point lies in a fold: positive in valleys, negative on crests. */
function folds(P: ArrayLike<number>, N: ArrayLike<number>, T: ArrayLike<number>, out = new Float32Array(P.length / 3)) {
  const n = out.length, sum = new Float32Array(n), count = new Float32Array(n)
  for (let t = 0; t < T.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = T[t + k], b = T[t + (k + 1) % 3], i = a * 3, j = b * 3, x = P[j] - P[i], y = P[j + 1] - P[i + 1], z = P[j + 2] - P[i + 2], l = Math.sqrt(x * x + y * y + z * z) || 1e-6
    sum[a] += (x * N[i] + y * N[i + 1] + z * N[i + 2]) / l; sum[b] -= (x * N[j] + y * N[j + 1] + z * N[j + 2]) / l; count[a]++; count[b]++
  }
  for (let i = 0; i < n; i++) sum[i] = count[i] ? sum[i] / count[i] : 0
  // Once round the neighbours, so that single threads do not show.
  out.fill(0)
  for (let t = 0; t < T.length; t += 3) { const s = (sum[T[t]] + sum[T[t + 1]] + sum[T[t + 2]]) / 3; for (let k = 0; k < 3; k++) out[T[t + k]] += s }
  count.fill(0); for (let t = 0; t < T.length; t++) count[T[t]]++
  for (let i = 0; i < n; i++) { const v = count[i] ? out[i] / count[i] : 0; out[i] = v > 0 ? v * 3.2 : v * 0.9 }
  return out
}
const BAND = /^(neckband|waistband|cuff|armband|roll)/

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
        attribute vec4 aLine; attribute vec2 aCloth; attribute float aRib; attribute float aFold; varying float vFold; varying vec4 vLine; varying vec2 vCloth; varying float vRib;${cut ? ' attribute float aCut; varying float vCut;' : ''}`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLine = aLine; vCloth = aCloth; vRib = aRib; vFold = aFold;' + (cut ? ' vCut = aCut;' : ''))
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform float uFit; uniform vec3 uThread; uniform float uHem; uniform float uWeave; varying float vFold; varying vec4 vLine; varying vec2 vCloth; varying float vRib;${cut ? ' varying float vCut;' : ''}
        float stitch(float d, float at, float run) {
          float w = max(0.45, fwidth(d) * 0.6), line = 1.0 - smoothstep(w, w * 1.9, abs(d - at));
          float dash = smoothstep(0.18, 0.3, abs(fract(run / 3.2) - 0.5) * 2.0), fine = clamp(1.6 - fwidth(run) * 0.9, 0.0, 1.0);
          return line * mix(0.62, dash, fine);
        }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        ${cut ? 'if (vCut < 0.0) discard;' : ''}
        {
          // Less light reaches the bottom of a fold, more its crest.
          diffuseColor.rgb *= clamp(1.0 - vFold, 0.45, 1.16);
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

  private riders: Riders | null = null
  /** All cloth that can move, for the live calculation; null when nothing is draped. */
  wear: Draped | null = null
  private main: { d: Draped; mesh: THREE.Mesh; hung: Hung[]; ground: Ground; paint: ((strain: Float32Array, gap: Float32Array, color: Float32Array) => Float32Array) | null } | null = null
  private joined = new WeakMap<Draped, { key: string; all: Draped }>()
  /** Adds cloths that hang freely to the draped ones. */
  private hang(d: Draped, hung: Hung[], draft: KitDraft) {
    if (!hung.length || draft.scene.alone) return
    const n = d.positions.length / 3, P = [d.positions], N = [d.normals], T = [d.triangles], sim = [...(d.sim ?? [])], key = JSON.stringify([draft.scene.hulls, draft.options.cloth, draft.wearer])
    let at = n
    for (const h of hung) {
      const g = h.mesh.geometry, p = g.getAttribute('position').array as Float32Array
      P.push(p.slice()); N.push((g.getAttribute('normal').array as Float32Array).slice()); T.push(Uint32Array.from(g.index!.array, (v) => v + at)); sim.push({ ...h.sim, start: at }); at += p.length / 3
    }
    const long = (a: Float32Array) => { const o = new Float32Array(at); o.set(a); return o }, flat = <A extends Float32Array | Uint32Array>(l: A[], o: A) => { let i = 0; for (const a of l) { o.set(a, i); i += a.length } return o }
    const known = this.joined.get(d), all = known?.key === key ? known.all : { ...d, positions: flat(P, new Float32Array(at * 3)), normals: flat(N, new Float32Array(at * 3)), triangles: flat(T, new Uint32Array(T.reduce((s, t) => s + t.length, 0))), strain: long(d.strain), gap: long(d.gap), sim }
    // Recolouring must not start the movement anew.
    this.joined.set(d, { key, all })
    this.main!.hung = hung; this.main!.ground = all; this.wear = all
  }

  /** Shows one moment of a movement; cloth is null for garments that lie directly on the body. */
  move(cloth: Picture | null, M: Float32Array, data: BodyData, body: Float32Array, rig: Rig) {
    const m = this.main
    if (!m) return
    const g = m.mesh.geometry
    if (!this.riders) {
      this.riders = new Riders(this.group, [m.mesh, ...m.hung.map((h) => h.mesh)], m.ground.triangles.length ? m.ground : null, data, body, rig)
      // The finished drape itself has to stay as it is.
      for (const k of ['position', 'normal']) g.setAttribute(k, (g.getAttribute(k) as THREE.BufferAttribute).clone())
      for (const o of [m.mesh, ...m.hung.map((h) => h.mesh)]) o.frustumCulled = false
    }
    if (cloth && cloth.strain.length * 3 === m.ground.positions.length) {
      let at = 0
      for (const q of [g, ...m.hung.map((h) => h.mesh.geometry)]) {
        const n = q.getAttribute('position').array.length
        for (const [k, v] of [['position', cloth.positions], ['normal', cloth.normals]] as const) { const a = q.getAttribute(k) as THREE.BufferAttribute; (a.array as Float32Array).set(v.subarray(at, at + n)); a.needsUpdate = true }
        at += n
        const f = q.getAttribute('aFold') as THREE.BufferAttribute
        if (f) { folds(q.getAttribute('position').array, q.getAttribute('normal').array, q.index!.array, f.array as Float32Array<ArrayBuffer>); f.needsUpdate = true }
      }
      if (m.paint) { const a = g.getAttribute('color') as THREE.BufferAttribute; m.paint(cloth.strain, cloth.gap, a.array as Float32Array); a.needsUpdate = true }
      this.riders.move({ positions: cloth.positions, normals: cloth.normals, triangles: m.ground.triangles }, M)
    } else this.riders.move(null, M)
  }

  private drawn = new WeakMap<Draped, Float32Array>()

  update(d: Draped, draft: Drapable, look: GarmentColors, mode: ViewMode, body?: BodyShape) {
    // Collar and placket are built onto the shirt, so the map has nothing to say about them: plain grey.
    const colors = mode === 'fit' ? { ...look, trim: '#9aa5a0', button: '#dfe4e1', thread: '#4c5652' } : look
    this.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose() })
    this.riders = null; this.main = null
    this.group.clear()
    const n = d.positions.length / 3, rib = new Float32Array(n), known = this.drawn.get(d), line = known ?? new Float32Array(n * 4).fill(99)
    const trims = new Set<string>()
    for (const p of d.panels) {
      const band = BAND.test(p.name)
      const isTrim = draft.base === 'kit' ? trimmed(draft, p.name) : draft.base === 'tshirt' && ((band && draft.options.bandCloth === 'rib') || p.name === 'collar')
      const ribbed = draft.base === 'kit' && isRib(draft, p.name)
      if (isTrim) trims.add(p.name)
      for (let i = p.start; i < p.start + p.count; i++) rib[i] = draft.base === 'kit' ? (ribbed ? 1 : 0) : isTrim && band ? 1 : 0
      if (!known) this.lines(d, p, line, draft)
    }
    this.drawn.set(d, line)
    const main = new THREE.Color(colors.fabric), trim = new THREE.Color(colors.trim), stretch = draft.options.stretch
    const paint = (strain: Float32Array, gap: Float32Array, color: Float32Array) => {
      for (const p of d.panels) {
        const added = p.name === 'collar' || p.name === 'roll', c = trims.has(p.name) || (added && mode === 'fit') ? trim : main, give = BAND.test(p.name) ? 120 : stretch
        for (let i = p.start, o = i * 3; i < p.start + p.count; i++, o += 3) if (mode === 'fit' && !added) shade(fitValue(strain[i], gap[i], give), color, o); else { color[o] = c.r; color[o + 1] = c.g; color[o + 2] = c.b }
      }
      return color
    }
    const color = paint(d.strain, d.gap, new Float32Array(n * 3))
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(d.positions, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(d.normals, 3))
    g.setAttribute('color', new THREE.BufferAttribute(color, 3))
    g.setAttribute('aCloth', new THREE.BufferAttribute(d.uv, 2))
    g.setAttribute('aRib', new THREE.BufferAttribute(rib, 1))
    g.setAttribute('aLine', new THREE.BufferAttribute(line, 4))
    g.setIndex(new THREE.BufferAttribute(d.triangles, 1))
    g.setAttribute('aFold', new THREE.BufferAttribute(folds(d.positions, d.normals, d.triangles), 1))
    this.uniforms.uFit.value = mode === 'fit' ? 1 : 0
    this.uniforms.uThread.value.set(colors.thread)
    this.uniforms.uHem.value = draft.options.hemDepth
    const mesh = new THREE.Mesh(g, this.mat)
    mesh.castShadow = mesh.receiveShadow = true
    if (d.triangles.length) this.group.add(mesh)
    this.main = { d, mesh, paint: mode === 'fit' ? paint : null, hung: [], ground: d }
    this.wear = d.sim ? d : null
    if (draft.base === 'kit') {
      const c = CLOTHS[draft.options.cloth]
      this.uniforms.uWeave.value = c.look
      for (const m of [this.mat, this.cutMat]) { m.roughness = c.rough; m.opacity = draft.options.cloth === 'tulle' ? 0.45 : 1; m.transparent = m.opacity < 1; m.depthWrite = !m.transparent }
      if (body) this.hang(d, this.kit(d, draft, colors, body, mode), draft)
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
    return dress(this.group, {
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
    g.setAttribute('aFold', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3), 1))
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
