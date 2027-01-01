import * as THREE from 'three'
import type { Draped } from '../drape/drape'
import type { TshirtDraft } from '../garments/tshirt/draft'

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

/** Draws the draped shirt with its seams, stitching, placket and buttons. */
export class GarmentView {
  readonly group = new THREE.Group()
  private mat = new THREE.MeshStandardMaterial({ roughness: 0.92, side: THREE.DoubleSide, vertexColors: true, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -400 })
  private uniforms = { uFit: { value: 0 }, uThread: { value: new THREE.Color() }, uHem: { value: 25 } }

  constructor() {
    const u = this.uniforms
    this.mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u)
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec3 aLine; attribute vec2 aCloth; attribute float aRib; varying vec3 vLine; varying vec2 vCloth; varying float vRib;`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLine = aLine; vCloth = aCloth; vRib = aRib;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform float uFit; uniform vec3 uThread; uniform float uHem; varying vec3 vLine; varying vec2 vCloth; varying float vRib;
        float stitch(float d, float at, float run) {
          float w = max(0.45, fwidth(d) * 0.6), line = 1.0 - smoothstep(w, w * 1.9, abs(d - at));
          float dash = smoothstep(0.18, 0.3, abs(fract(run / 3.2) - 0.5) * 2.0), fine = clamp(1.6 - fwidth(run) * 0.9, 0.0, 1.0);
          return line * mix(0.62, dash, fine);
        }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float px = max(fwidth(vCloth.x), fwidth(vCloth.y));
          // Knit rows, only where the screen is fine enough to show them.
          float knit = clamp(1.4 - px * 1.6, 0.0, 1.0) * (1.0 - vRib);
          diffuseColor.rgb *= 1.0 - knit * 0.10 * (0.5 + 0.5 * sin(vCloth.x * 4.2 + 1.4 * abs(sin(vCloth.y * 2.6))));
          float rib = vRib * clamp(2.2 - fwidth(vCloth.x) * 1.1, 0.0, 1.0);
          diffuseColor.rgb *= 1.0 - rib * 0.22 * smoothstep(-0.2, 0.9, sin(vCloth.x * 2.1));
          float seam = 1.0 - smoothstep(0.3, 1.5 + px, vLine.x);
          diffuseColor.rgb *= 1.0 - 0.38 * seam;
          float run = vCloth.x + vCloth.y * 0.35;
          float st = max(stitch(vLine.y, uHem - 2.0, vCloth.x), stitch(vLine.y, uHem - 7.0, vCloth.x + 1.1));
          st = max(st, stitch(vLine.z, 4.0, run));
          diffuseColor.rgb = mix(diffuseColor.rgb, uThread, st * 0.55 * (1.0 - uFit * 0.7));
        }`)
    }
    this.mat.customProgramCacheKey = () => 'shirt'
  }

  private drawn = new WeakMap<Draped, Float32Array>()

  update(d: Draped, draft: TshirtDraft, look: GarmentColors, mode: ViewMode) {
    // Collar and placket are built onto the shirt, so the map has nothing to say about them: plain grey.
    const colors = mode === 'fit' ? { ...look, trim: '#9aa5a0', button: '#dfe4e1', thread: '#4c5652' } : look
    this.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose() })
    this.group.clear()
    const n = d.positions.length / 3, color = new Float32Array(n * 3), rib = new Float32Array(n), known = this.drawn.get(d), line = known ?? new Float32Array(n * 3).fill(99)
    const main = new THREE.Color(colors.fabric), trim = new THREE.Color(colors.trim), c = new THREE.Color()
    const stops = FIT_STOPS.map((s) => ({ at: s.at, c: new THREE.Color(s.color) }))
    for (const p of d.panels) {
      const band = /^(neckband|waistband|cuff|armband|roll)/.test(p.name), added = p.name === 'collar' || p.name === 'roll'
      const isTrim = (band && draft.options.bandCloth === 'rib') || p.name === 'collar'
      for (let i = p.start; i < p.start + p.count; i++) {
        if (mode === 'fit' && !added) {
          const v = fitValue(d.strain[i], d.gap[i], band ? 120 : draft.options.stretch)
          const k = Math.max(1, stops.findIndex((s) => s.at >= v)), a = stops[k - 1], b = stops[k]
          c.copy(a.c).lerp(b.c, (v - a.at) / (b.at - a.at))
        } else c.copy(isTrim || (added && mode === 'fit') ? trim : main)
        color.set([c.r, c.g, c.b], i * 3)
        rib[i] = isTrim && band ? 1 : 0
      }
      if (!known) this.lines(d, p, line)
    }
    this.drawn.set(d, line)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(d.positions, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(d.normals, 3))
    g.setAttribute('color', new THREE.BufferAttribute(color, 3))
    g.setAttribute('aCloth', new THREE.BufferAttribute(d.uv, 2))
    g.setAttribute('aRib', new THREE.BufferAttribute(rib, 1))
    g.setAttribute('aLine', new THREE.BufferAttribute(line, 3))
    g.setIndex(new THREE.BufferAttribute(d.triangles, 1))
    this.uniforms.uFit.value = mode === 'fit' ? 1 : 0
    this.uniforms.uThread.value.set(colors.thread)
    this.uniforms.uHem.value = draft.options.hemDepth
    const mesh = new THREE.Mesh(g, this.mat)
    mesh.castShadow = mesh.receiveShadow = true
    this.group.add(mesh)
    if (draft.options.placket) this.placket(d, draft, colors)
  }

  /** Distance of every vertex from the sewn edges, the hem and the neckline, for drawing seams and stitching. */
  private lines(d: Draped, p: Draped['panels'][number], out: Float32Array) {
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
    const sewn = E.filter(([k]) => /^(shoulder|side|armhole|cap|under|front|back|neckline|rib|join)/.test(k))
    const hem = E.filter(([k]) => /^hem/.test(k)), neck = E.filter(([k]) => /^neckline/.test(k))
    for (let i = p.start; i < p.start + p.count; i++) {
      if (p.name !== 'collar') out[i * 3] = Math.min(99, ...sewn.map(([, v]) => near(v, i)))
      if (hem.length) out[i * 3 + 1] = Math.min(...hem.map(([, v]) => near(v, i)))
      if (neck.length) out[i * 3 + 2] = Math.min(...neck.map(([, v]) => near(v, i)))
      if (p.name === 'collar') out[i * 3 + 2] = Math.min(...E.filter(([k]) => /^(outer|point)/.test(k)).map(([, v]) => near(v, i)))
    }
  }

  /** The buttoned placket lies on the front, with the buttons on centre front. */
  private placket(d: Draped, draft: TshirtDraft, colors: GarmentColors) {
    const o = draft.options, front = d.panels.find((p) => p.name === 'front')!, pw = o.placketWidth, L = o.placketLength
    const top = draft.finished.neckDepth, neck = [...d.edges['front.necklineL'], ...d.edges['front.necklineR']]
    const neckY = (x: number) => {
      for (let k = 1; k < neck.length; k++) {
        const a = d.uv[neck[k - 1] * 2], b = d.uv[neck[k] * 2]
        if ((a - x) * (b - x) <= 0 && a !== b) return d.uv[neck[k - 1] * 2 + 1] + ((x - a) / (b - a)) * (d.uv[neck[k] * 2 + 1] - d.uv[neck[k - 1] * 2 + 1])
      }
      return top
    }
    const at = (x: number, y: number, lift: number) => {
      let best = -Infinity, P = new THREE.Vector3(), N = new THREE.Vector3(0, 0, 1)
      for (let t = front.triStart; t < front.triStart + front.triCount; t += 3) {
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
      return { p: P.addScaledVector(N, lift), n: N }
    }
    // A thin raised strip: flat on top with its long sides turned down to the shirt.
    const cols = [[-pw / 2, 0], [-pw / 2, 1.8], [-pw / 4, 2], [0, 2], [pw / 4, 2], [pw / 2, 1.8], [pw / 2, 0]], rows = Math.ceil(L / 8)
    const pos: number[] = [], uv: number[] = [], col: number[] = [], lines: number[] = [], idx: number[] = [], c = new THREE.Color(colors.trim)
    for (let r = 0; r <= rows; r++) cols.forEach(([x, h]) => {
      const y0 = neckY(x), y = y0 + ((top + L - y0) * r) / rows, q = at(x, y, (r === rows ? h * 0.4 : h) / 1000 + 0.0004)
      pos.push(q.p.x, q.p.y, q.p.z); uv.push(x, y); col.push(c.r, c.g, c.b)
      lines.push(99, 99, Math.min(pw / 2 - Math.abs(x), top + L - y) + 1)
    })
    const w = cols.length
    for (let r = 0; r < rows; r++) for (let k = 0; k < w - 1; k++) { const a = r * w + k; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1) }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    g.setAttribute('aCloth', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aLine', new THREE.Float32BufferAttribute(lines, 3))
    g.setAttribute('aRib', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3), 1))
    g.setIndex(idx); g.computeVertexNormals()
    const strip = new THREE.Mesh(g, this.mat)
    strip.castShadow = strip.receiveShadow = true
    this.group.add(strip)

    const R = o.buttonSize / 2000, button = buttonGeometry(R)
    const mat = new THREE.MeshStandardMaterial({ color: colors.button, roughness: 0.32 }), dark = new THREE.MeshStandardMaterial({ color: colors.thread, roughness: 1 })
    for (const y of draft.buttons) {
      if (y > L) continue
      const { p, n } = at(0, top + y, 3.1)
      p.addScaledVector(n, -3.1).addScaledVector(n, 0.0026)
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n)
      const b = new THREE.Mesh(button, mat)
      b.position.copy(p); b.quaternion.copy(q); b.castShadow = true
      const thread = new THREE.Mesh(new THREE.BoxGeometry(R * 0.5, R * 0.1, R * 0.06), dark)
      const hole = new THREE.Mesh(new THREE.PlaneGeometry(0.0011, draft.buttonhole / 1000), dark)
      hole.position.copy(p).addScaledVector(n, -0.0002); hole.quaternion.copy(q)
      for (const k of [-1, 1]) { const t = thread.clone(); t.position.set(0, k * R * 0.22, R * 0.32); b.add(t) }
      this.group.add(b, hole)
    }
  }
}

function buttonGeometry(r: number) {
  const s = [[0, 0.2], [0.55, 0.2], [0.66, 0.34], [0.9, 0.34], [1, 0.22], [1, 0]].map(([x, y]) => new THREE.Vector2(x * r, y * r))
  return new THREE.LatheGeometry(s.reverse(), 40).rotateX(Math.PI / 2)
}
