import { laceShader, laceUniforms, setLace } from './lace'
import { initialLace } from '../garments/lingerie/lace'
import * as T from 'three'
import { ParametricGeometry } from 'three/examples/jsm/geometries/ParametricGeometry.js'
import type { Look } from '../app/store'
import type { LingerieDraft } from '../garments/lingerie/draft'
import { edge } from '../pattern/piece'
import { along, length } from '../pattern/geom'

type Surface = (u: number, v: number) => T.Vector3
const point = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
const pi = Math.PI,
  sin = Math.sin,
  cos = Math.cos

/** A design form, independent of the shirt solver. Dimensions in millimetres. */
export function lingerieModel(d: LingerieDraft, look: Look) {
  const group = new T.Group(),
    o = d.options
  const cloth = new T.MeshStandardMaterial({ color: look.fabric, side: T.DoubleSide, roughness: 0.83 })
  const trim = new T.MeshStandardMaterial({ color: look.trim, side: T.DoubleSide, roughness: 0.62 })
  const thread = trim.clone()
  thread.color.multiplyScalar(0.45)
  const lace = look.lace ?? initialLace
  const decorated = cloth.clone()
  const uLace = laceUniforms()
  setLace(uLace, lace)
  decorated.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uLace)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 stitchMM; varying vec4 vStitch;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStitch=stitchMM;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vStitch;\n' + laceShader)
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.rgb=lacePanel(diffuseColor.rgb,vStitch.xy,vStitch.z,vStitch.w);',
      )
  }
  function panel(surface: Surface, material = cloth, side = 1) {
    const geometry = new ParametricGeometry((u, v, p) => p.copy(surface(u, v)), 64, 32)
    if (material === decorated) {
      const attrs: number[] = []
      const uv = geometry.attributes.uv
      let across = 0,
        up = 0
      // Walk the actual cup arcs instead of projecting a flat image onto
      // the curved panels. Anchor the repeat at the common princess seam.
      const cols = geometry.parameters.slices + 1
      for (let i = 0; i < uv.count; i++) {
        const u = uv.getX(i),
          v = uv.getY(i),
          p = surface(u, v)
        const x = Math.abs(p.x)
        const edgeMM = d.cups ? p.distanceTo(surface(1, v)) : Math.min(-p.y, p.distanceTo(surface(u, 1)))
        const radius = d.cups ? d.finished.band / (2 * pi) : d.finished.topEdge / (2 * pi)
        if (d.cups) {
          if (i % cols === 0) {
            across = 0
            if (i > 0) up += p.distanceTo(surface(0, uv.getY(i - cols)))
          } else across += p.distanceTo(surface(uv.getX(i - 1), v))
          attrs.push(side * across, up, edgeMM, side * across)
        } else attrs.push(Math.atan2(x, side * p.z) * radius, p.y, edgeMM, x - 0.57 * radius)
      }
      geometry.setAttribute('stitchMM', new T.Float32BufferAttribute(attrs, 4))
    }
    group.add(new T.Mesh(geometry, material))
  }
  function piping(path: (u: number) => T.Vector3, r = 1.6, material = trim) {
    const curve = new T.CatmullRomCurve3(Array.from({ length: 65 }, (_, i) => path(i / 64)))
    group.add(new T.Mesh(new T.TubeGeometry(curve, 96, r, 8), material))
  }
  if (d.cups) {
    const r = d.finished.band / (2 * pi)
    const ring = (a: number, y: number) => point(1.1 * r * sin(a), y, 0.88 * r * cos(a))
    panel((u, v) => ring(2 * pi * u, -25 * v), trim)
    for (const y of [0, -24]) piping((u) => ring(2 * pi * u, y), 1, thread)
    panel((u, v) => ring(pi + ((u - 0.5) * o.closure) / r, -25 * v).multiplyScalar(1.012), thread)
    for (const s of [-1, 1]) {
      const centre = o.gap / 2 + 0.46 * o.base
      const tip = ring((s * centre) / r, o.height)
      const strap = new T.CubicBezierCurve3(
        tip,
        point(tip.x, o.height + 124, tip.z),
        point(tip.x, o.height + 124, -r),
        ring(s * (pi - 0.7), 0),
      )
      panel((u, v) => strap.getPoint(v).add(point((u - 0.5) * 14, 0, 0)), trim)
      for (const k of [-1, 1]) {
        const rim = edge(d.pieces[k === -1 ? 0 : 1], 'rim').pts
        const surface: Surface = (u, v) => {
          const p = rim[Math.round(v * (rim.length - 1))],
            a = (centre + u * p.x) / r
          const q = ring(s * a, (1 - u) * v * o.height + u * (o.height - p.y))
          q.z += o.shaping * 2.7 * sin(pi * v) * (1 - u * u)
          return q
        }
        panel(surface, decorated, k)
        piping((v) => surface(1, v), 2.6)
        if (k === 1) piping((v) => surface(0, v), 1, thread)
      }
    }
  } else {
    const w = d.finished.topEdge / (2 * pi),
      side = edge(d.pieces[0], 'side').pts,
      r = w + ((side[1].x - side[0].x) * 2) / pi
    const depth = side[1].y
    const ends = d.pieces.slice(0, 2).map((p) => edge(p, 'join').pts[0])
    const zJoin = r * 0.81 * 0.36
    const cutout = 1 / 8
    for (const s of [-1, 1]) {
      const leg = edge(d.pieces[s === 1 ? 0 : 1], 'leg').pts,
        L = length(leg)
      const surface: Surface = (u, v) => {
        const t = 2 * u - 1,
          a = (t * pi) / 2
        const q = along(leg, Math.min(1, (1 - Math.abs(t)) / (1 - cutout)) * L).p
        const g = leg.at(-1)!.x
        const x = g + ((q.x - leg.at(-1)!.x) / (leg[0].x - leg.at(-1)!.x)) * (r * 1.14 - g)
        const z = r * 0.81 * Math.sqrt(Math.max(0, 1 - (x / (1.14 * r)) ** 2))
        const b = point(r * 1.14 * sin(a), -depth, s * r * 0.81 * cos(a))
        if (v <= 0.5) return point(w * 1.14 * sin(a), 0, s * w * 0.81 * cos(a)).lerp(b, 2 * v)
        const centre = Math.min(1, Math.abs(t) / cutout)
        return b.lerp(
          point(
            Math.sign(t) * x * centre,
            -q.y,
            s * (zJoin + (z - zJoin) * Math.min(1, Math.max(0, (Math.abs(t) - cutout) * 3))),
          ),
          2 * v - 1,
        )
      }
      panel(surface, decorated, s)
      piping((u) => surface(u, 0), 3)
      for (const k of [-1, 1]) piping((u) => surface(0.5 + k * 0.5 * (cutout + u * (1 - cutout)), 1), 2)
      piping((u) => surface(0.5 + (u - 0.5) * cutout, 1), 1, thread)
      if (s === 1) for (const u of [0, 1]) piping((v) => surface(u, v * 0.5), 1, thread)
    }
    const gusset: Surface = (u, v) => {
      const width = edge(d.pieces[2], 'leg').pts[Math.round(v * 32)].x
      return point((2 * u - 1) * width, -ends[0].y * (1 - v) - ends[1].y * v - 32 * sin(pi * v), zJoin * (1 - 2 * v))
    }
    panel(gusset)
    for (const u of [0, 1]) piping((v) => gusset(u, v), 2)
  }
  if (lace.accent !== 'none') {
    const z = (d.cups ? 0.88 * d.finished.band : 0.81 * d.finished.topEdge) / (2 * pi) + 4
    const satin = new T.MeshStandardMaterial({ color: look.trim, side: T.DoubleSide, roughness: 0.31 })
    for (const sign of [-1, 1]) {
      panel(
        (u, v) =>
          point(
            sign * (1 + 21 * sin(u * pi)),
            -7 + (v - 0.5) * (6 + 10 * sin(u * pi)) + 3 * sin(u * pi),
            z + 4 * sin(2 * pi * u) + 2 * cos(2 * pi * v),
          ),
        satin,
      )
      panel(
        (u, v) => point(sign * (2 + v * 12 + 7 * (u - 0.5)), -7 - 20 * v + 4 * Math.abs(u - 0.5) * v, z + 2 * sin(4 * v + u)),
        satin,
      )
    }
    const bead = new T.Mesh(
      new T.SphereGeometry(4.5, 24, 16),
      lace.accent === 'pearl' ? new T.MeshStandardMaterial({ color: 0xffe6c6, roughness: 0.19 }) : satin,
    )
    bead.position.set(0, -7, z + 3)
    group.add(bead)
  }
  return group
}
