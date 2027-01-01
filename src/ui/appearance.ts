import { laceShader,laceUniforms,setLace } from './lace'
import * as T from 'three'
import type { Person } from '../body/measurements'
import { landmark, type BodyData } from '../body/mesh'
import type { Body } from '../body/solve'
import { worn } from '../body/worn'
import type { Look } from '../app/store'
import type { LingerieDraft } from '../garments/lingerie/draft'
import type { Rig } from '../body/rig'
import { vertexNormals } from '../drape/sdf'
import { Bones, skinned, strongest } from './bones'

const root = import.meta.env.BASE_URL + 'appearance/'
const meshes = new Map<string, Promise<ArrayBuffer>>()
const maps = new Map<string, Promise<T.Texture>>()
function binary(id: string) {
  if (!meshes.has(id))
    meshes.set(
      id,
      fetch(root + id + '.bin').then((r) => {
        if (!r.ok) throw Error(id)
        return r.arrayBuffer()
      }),
    )
  return meshes.get(id)!
}
function texture(id: string) {
  if (!maps.has(id))
    maps.set(
      id,
      new T.TextureLoader().loadAsync(root + id + '.webp').then((t) => {
        t.colorSpace = T.SRGBColorSpace
        t.anisotropy = 4
        return t
      }),
    )
  return maps.get(id)!
}

// Compact proxy format from tools/build-appearance.mjs. Distances are mm on the solver and metres on screen.
export function attachment(buf: ArrayBuffer, p: Float32Array) {
  const [count, n] = new Float32Array(buf, 0, 2),
    data = new Float32Array(buf, 0, 11 + 9 * count)
  const scale = [0, 1, 2].map((k) => {
    const j = 2 + 3 * k
    return Math.abs(p[3 * data[j] + k] - p[3 * data[j + 1] + k]) / data[j + 2]
  })
  const pos = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const j = 11 + i * 9
    for (let k = 0; k < 3; k++) {
      let v = data[j + 6 + k] * scale[k]
      for (let a = 0; a < 3; a++) v += p[3 * data[j + a] + k] * data[j + 3 + a]
      pos[3 * i + k] = v / 1000
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(pos, 3))
  geo.setIndex(new T.BufferAttribute(new Uint16Array(buf, data.byteLength, n), 1))
  geo.computeVertexNormals()
  const expanded = geo.toNonIndexed()
  expanded.setAttribute('uv', new T.BufferAttribute(new Uint16Array(buf, data.byteLength + 2 * n), 2, true))
  return expanded
}

export const tones = ['#e6b397', '#ffddbf', '#c78962', '#8d5a40', '#613625', '#ad795e']
export const hairColours = ['#281e20', '#58372b', '#905037', '#ce9e60', '#c4bcb4']

/** A fitted, opaque base layer. Lingerie is a style projection on the surface, never a strain calculation. */
const cover = `
${laceShader}
varying vec3 vBody;
varying float vTorso, vHair;
uniform vec3 scalp;
uniform vec4 levels;
uniform float crotchY;
uniform vec4 cup;
uniform vec4 brief;
uniform vec3 fabric;
uniform vec3 mean;
uniform vec3 trim;
float fillEdge(float d){
  float w=max(0.45,fwidth(d)*0.55);
  return smoothstep(-w,w,d);
}
float clothy=0.;
vec3 dressed(vec3 skin){
  float x=abs(vBody.x), y=vBody.y, z=vBody.z;
  float bust=levels.x, waist=levels.y, hips=levels.z, size=levels.w;
  vec3 slate=vec3(.039,.059,.085);
  float lower=hips-125.*size;
  float highCut=clamp(brief.x/100.,0.,1.);
  float leg=crotchY-7.*size+smoothstep(brief.y*.43,180.*size,x)*mix(79.,145.-26.*highCut,smoothstep(-60.,75.,z))*size;
  leg=min(leg,waist-brief.x-28.*size);
  float hem=brief.z>0.?leg:lower+10.*size;
  float top=waist-brief.x;
  float bottom=min(top-y,y-hem);
  float bottomTrim=max(fillEdge(9.-bottom),fillEdge(1.-abs(top-y-13.))*.45);
  vec3 pants=brief.z>0.?mix(fabric,trim*.76,bottomTrim):slate*(1.-.24*bottomTrim);
  float dy=y-bust;
  float front=smoothstep(-12.,65.,z);
  float centre=clamp(cup.x*.46+cup.y*.5,64.*size,108.*size);
  float h=dy+85.*size;
  float t=clamp(h/cup.z,0.,1.);
  float width=mix(cup.x*.59,6.,smoothstep(.22,1.,t));
  float inner=mix(cup.y*.5,centre-6.,pow(t,cup.w<0.?1.1:1.75));
  float panels=min(min(x-inner,centre+width-x),min(h,cup.z-h));
  float band=min(h+25.,-h+1.);
  float straps=min(7.-abs(x-centre),h-mix(0.,cup.z-9.,front));
  float cups=max(max(min(panels,z-10.),band),straps);
  float neckline = mix(36.,68.+32.*smoothstep(0.,95.,x),front)-68.*smoothstep(95.,163.,x);
  float sport=min(h+29.,neckline-dy);
  sport=max(sport,min(16.-abs(x-85.*size),h));
  float upper=cup.w==2.?-1000.:(cup.w==0.?sport:cups);
  // Keep the neutral lining beneath very narrow or displaced cups.
  float lining=1.-length(vec2((x-84.*size)/48.,dy/42.));
  if(cup.w!=2. && z>55. && vTorso>0. && lining>0.) skin=slate;
  float edging=max(max(fillEdge(7.-upper),fillEdge(band)),fillEdge(1.-abs(x-centre))*.45);
  vec3 bra=cup.w==0.?slate:mix(fabric,trim*.72,edging);
  if(abs(cup.w)==1.){
    float edgeDist=min(x-inner,centre+width-x);
    vec3 lace=lacePanel(bra,vec2(atan(x,z)*145.,h),edgeDist,x-centre);
    bra=mix(bra,lace,fillEdge(min(panels,z-10.)-3.));
    if(z>0.)bra=ribbon(bra,vec2(vBody.x,h+10.),trim);
  }
  if(brief.z>0.){
    pants=lacePanel(pants,vec2(atan(x,z)*160.,y-top),bottom,x-86.*size);
    if(z>0.)pants=ribbon(pants,vec2(vBody.x,y-top+11.),trim);
  }
  float area=min(vTorso, max(bottom,upper));
  vec3 cloth=bottom>upper?pants:bra;
  float knit=1.-smoothstep(.35,1.3,fwidth(y));
  clothy=fillEdge(area);
  return mix(skin,cloth*(1.+.045*knit*sin(y*5.)),fillEdge(area));
}`

export class Appearance {
  readonly group = new T.Group()
  private generation = 0
  private activeFigure?: Person['figure']
  private hair?: T.Mesh
  private covered = false
  private uniforms = {
    ...laceUniforms(),
    crotchY:{value:0},
    levels: { value: new T.Vector4() },
    cup: { value: new T.Vector4() },
    brief: { value: new T.Vector4() },
    mean: { value: new T.Color() },
    scalp: { value: new T.Color() },
    fabric: { value: new T.Color() },
    trim: { value: new T.Color() },
  }
  private skin = new T.MeshPhysicalMaterial({ roughness: 0.56, sheen: 0.35, sheenRoughness: 0.55, sheenColor: new T.Color('#ffd9c4'), specularIntensity: 0.55 })
  readonly bones = new Bones()

  constructor(private redraw: () => void) {
    this.skin.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uniforms)
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float torso, hairline; varying float vTorso, vHair; varying vec3 vBody;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTorso=torso; vHair=hairline; vBody=position*1000.;')
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\n' + cover)
        // The pictures have blotches at knees, elbows and hands. Even out large patches of colour, less so in the face.
        .replace('#include <map_fragment>', `
          vec4 near=texture2D(map,vMapUv), wide=texture2D(map,vMapUv,6.);
          float face=smoothstep(levels.w*1700.*.845,levels.w*1700.*.875,vBody.y);
          vec3 tone=near.rgb*mix(vec3(1.),clamp(mean/max(wide.rgb,vec3(.02)),.6,1.7),mix(.78,.22,face));
          float grey=dot(tone,vec3(.3,.6,.1));
          tone=mix(tone,mean*grey/max(dot(mean,vec3(.3,.6,.1)),.02),.62*(1.-face));
          diffuseColor.rgb*=mix(vec3(grey),tone,.94);
          diffuseColor.rgb=mix(diffuseColor.rgb,scalp,vHair*(.8+.5*(near.g-wide.g)));`)
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=dressed(diffuseColor.rgb);')
        // Skin relief must not show through the base layer.
        .replace('#include <normal_fragment_maps>', T.ShaderChunk.normal_fragment_maps.replace('dHdxy_fwd()', 'dHdxy_fwd()*(1.-clothy)'))
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.86,clothy);')
        // Light enters skin and comes out a little further on, mostly red: the edge of a shadow is soft and warm.
        .replace('#include <lights_physical_pars_fragment>', T.ShaderChunk.lights_physical_pars_fragment.replace(
          'vec3 irradiance = dotNL * directLight.color;',
          'vec3 soak=mix(vec3(.24,.09,.05)*smoothstep(.02,.4,material.diffuseColor.r),vec3(0.),clothy); vec3 irradiance = saturate((dot(geometryNormal,directLight.direction)+soak)/(1.+soak)) * directLight.color;'))
    }
  }
  dress(d: LingerieDraft | undefined, look: Look, figure: Person['figure'], partner?:LingerieDraft) {
    const u = this.uniforms
    const top=d?.cups?d:partner, bottom=d?.cups?partner:d
    if(d)setLace(u,look.lace)
    if (top?.cups) u.cup.value.set(top.options.base, top.options.gap, top.options.height, top.options.garment === 'Bra' ? 1 : -1)
    else u.cup.value.set(160, 8, 180, figure === 'male' ? 2 : 0)
    if (bottom && !bottom.cups) u.brief.value.set(Math.max(-25, Math.min(110, (700 - bottom.options.rise) * 0.5)), bottom.options.gusset, 1, 0)
    else u.brief.value.set(52, 70, 0, 0)
    u.fabric.value.set(look?.fabric ?? '#364657')
    u.trim.value.set(look?.trim ?? '#364657')
    this.redraw()
  }
  /** Dark skin has pictures of its own: a tint over light skin looks wrong on palms, lips and in the shade. */
  private index = 0
  private picture(f: Person['figure'], index: number) { return f + (index === 3 || index === 4 ? '-dark' : '') }
  tone(index = 0) {
    this.index = index
    const ref = new T.Color(index === 3 || index === 4 ? tones[4] : '#e6b397')
    this.skin.color.set(tones[index] ?? tones[0])
    this.skin.color.multiply(new T.Color(1 / ref.r, 1 / ref.g, 1 / ref.b))
    const f = this.activeFigure
    if (f) texture(this.picture(f, index)).then((map) => { if (this.index === index && this.activeFigure === f) { this.paint(map); this.redraw() } }).catch(() => {})
    this.redraw()
  }
  private paint(map: T.Texture) {
    this.skin.map = this.skin.bumpMap = map
    this.skin.bumpScale = 0.9
    this.uniforms.mean.value.copy(average(map))
    this.skin.needsUpdate = true
  }
  /** Hats, hoods and veils cover the hair: it is a style of its own and knows nothing about them. */
  cover(on: boolean) {
    this.covered = on
    if (this.hair) this.hair.visible = !on
    this.redraw()
  }
  clear() {
    this.generation++
    this.hair = undefined
    this.group.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.geometry.dispose()
        if (o.material !== this.skin) o.material.dispose()
      }
    })
    this.group.clear()
  }
  dispose() {
    this.clear()
    this.bones.skeleton.dispose()
    this.skin.dispose()
  }
  async update(d: BodyData, b: Body, person: Person, rig: Rig) {
    const token = ++this.generation, f = person.figure
    // Never draw the old mesh with the next figure's base layer while assets load.
    this.group.visible = f === this.activeFigure
    const hair = person.hair ?? (f === 'female' ? 'bob02' : 'short02')
    const pieces = ['high-poly', 'eyebrow001', 'eyelashes01', ...(hair === 'none' ? [] : [hair])]
    const [uv, map, extras] = await Promise.all([
      binary('skin'), texture(this.picture(f, person.tone ?? 0)),
      Promise.all(pieces.map(async (id) => ({ id, buf: await binary(id), map: await texture(id) }))),
    ])
    if (token !== this.generation) return
    this.clear()

    this.activeFigure = f
    this.index = person.tone ?? 0
    this.group.visible = true
    const { chest, waist, hip } = b.levels
    this.uniforms.levels.value.set(chest, waist, hip, b.measured.height / 1700)
    this.paint(map)
    // A friendlier face than the measured average; it changes nothing below the chin.
    const p = worn(d, b).slice(), look = rig.faces[f], k = b.measured.height / 1700
    look.index.forEach((v, i) => { for (let c = 0; c < 3; c++) p[v * 3 + c] += look.delta[i * 3 + c] * k })

    // The bottom of the centre seam stays above the inner thigh, even when the hip landmark moves with build and hip circumference.
    let crotch = hip
    const base = d.figures[f].base, shoulder = landmark(d, base, 'l-shoulder'), leg = landmark(d, base, 'l-upper-leg'), torso = new Float32Array(d.vertices)
    for (let i = 0; i < d.vertices * 3; i += 3) if (Math.abs(base[i]) < 1.5 && p[i + 1] > hip - 205) crotch = Math.min(crotch, p[i + 1])
    this.uniforms.crotchY.value = crotch
    for (let i = 0; i < d.vertices; i++) {
      const x = Math.abs(base[3 * i]), y = base[3 * i + 1]
      torso[i] = Math.min(shoulder[1] + 104 - y, shoulder[0] + (y < leg[1] + 160 ? 65 : 12) - x)
    }
    // The roots show through at the edge of the hair, so that it does not sit on the head like a cap.
    const hairline = new Float32Array(d.vertices), strands = hair === 'none' ? null : attachment(extras[3].buf, p).attributes.position
    if (strands) {
      const crown = vertexNormals(p, d.triangles, d.vertices), headY = landmark(d, p, 'head')[1], cell = 30, grid = new Map<string, number[]>(), at = (x: number, y: number, z: number) => [x, y, z].map((v) => Math.floor(v / cell)).join()
      for (let i = 0; i < strands.count; i += 2) { const q = [strands.getX(i) * 1000, strands.getY(i) * 1000, strands.getZ(i) * 1000], key = at(q[0], q[1], q[2]), l = grid.get(key); if (l) l.push(...q); else grid.set(key, q) }
      for (let i = 0; i < d.vertices; i++) {
        const [x, y, z] = [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]
        if (y < headY + 30 * k) continue
        let best = 1e9
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const l = grid.get(at(x + a * cell, y + b * cell, z + c * cell)); if (l) for (let j = 0; j < l.length; j += 3) best = Math.min(best, Math.hypot(l[j] - x, l[j + 1] - y, l[j + 2] - z)) }
        hairline[i] = Math.max(0, 1 - Math.max(0, best - 4) / 11) * 0.7
        if (crown[i * 3 + 1] > 0.5 || (crown[i * 3 + 2] < -0.2 && y > headY + 70 * k)) hairline[i] = 1
      }
      // Without this the single strands would leave blotches on the temples.
      for (let n = 0; n < 3; n++) {
        const sum = new Float32Array(d.vertices), count = new Float32Array(d.vertices), T3 = d.triangles
        for (let t = 0; t < T3.length; t += 3) for (let c = 0; c < 3; c++) { const a = T3[t + c]; sum[a] += hairline[T3[t + ((c + 1) % 3)]] + hairline[T3[t + ((c + 2) % 3)]]; count[a] += 2 }
        for (let i = 0; i < d.vertices; i++) if (count[i]) hairline[i] = (hairline[i] + sum[i] / count[i]) / 2
      }
    }
    this.uniforms.scalp.value.set(person.hairColour ?? hairColours[1]).multiplyScalar(0.55)
    const body = skinned(surface(d, rig, uv, p, torso, hairline), this.skin, this.bones)
    body.castShadow = body.receiveShadow = true
    this.group.add(body)

    const head = rig.bones.indexOf('head'), neck = rig.bones.indexOf('neck_01'), chest_ = rig.bones.indexOf('spine_03'), chin = (landmark(d, p, 'head')[1] - 25 * k) / 1000
    for (const { id, buf, map } of extras) {
      const eye = id === 'high-poly', hairPiece = id === hair, geo = attachment(buf, p), at = geo.attributes.position, n = at.count
      const si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4)
      for (let i = 0; i < n; i++) {
        // Hair turns with the head; where it lies on the back it goes more and more with the back.
        const low = hairPiece ? Math.min(1, Math.max(0, (chin - at.getY(i)) / 0.2)) : 0
        strongest([[head, 1 - low], [neck, low * (1 - low)], [chest_, low * low]], si, sw, i)
      }
      geo.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new T.BufferAttribute(sw, 4, true))
      const mesh = skinned(geo, hairPiece ? hairMaterial(map, person.hairColour ?? hairColours[1]) : new T.MeshPhysicalMaterial({
        map, transparent: !eye, opacity: eye ? 1 : id === 'eyebrow001' ? 0.7 : 0.9, alphaTest: eye ? 0.45 : 0.03, side: T.DoubleSide,
        roughness: eye ? 0.12 : 0.8, clearcoat: eye ? 1 : 0, clearcoatRoughness: 0.03, envMapIntensity: eye ? 1.6 : 1, depthWrite: eye,
      }), this.bones)
      mesh.castShadow = hairPiece; mesh.receiveShadow = hairPiece
      if (hairPiece) { this.hair = mesh; mesh.visible = !this.covered }
      this.group.add(mesh)
    }
    this.redraw()
  }
}

const averages = new WeakMap<T.Texture, T.Color>()
/** Average skin colour of a picture, read where the trunk lies. */
function average(map: T.Texture) {
  const hit = averages.get(map)
  if (hit) return hit
  const c = document.createElement('canvas'); c.width = c.height = 1
  const g = c.getContext('2d', { willReadFrequently: true })!, im = map.image as HTMLImageElement, w = im.width
  g.drawImage(im, w * 0.15, w * 0.2, w * 0.35, w * 0.25, 0, 0, 1, 1)
  const [r, gr, b] = g.getImageData(0, 0, 1, 1).data, out = new T.Color().setRGB(r / 255, gr / 255, b / 255, T.SRGBColorSpace)
  averages.set(map, out)
  return out
}

function hairMaterial(map: T.Texture, colour: string) {
  // The pictures of the styles differ a lot in brightness; the chosen colour decides, they only add the strands.
  const c = document.createElement('canvas'); c.width = c.height = 32
  const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(map.image as HTMLImageElement, 0, 0, 32, 32)
  const a = g.getImageData(0, 0, 32, 32).data, mean = new T.Color(0, 0, 0), q = new T.Color(); let all = 0
  for (let i = 0; i < a.length; i += 4) { const w = a[i + 3] / 255; q.setRGB(a[i] / 255, a[i + 1] / 255, a[i + 2] / 255, T.SRGBColorSpace); mean.r += q.r * w; mean.g += q.g * w; mean.b += q.b * w; all += w }
  const want = new T.Color(colour), grey = Math.max(0.004, (mean.r * 0.3 + mean.g * 0.6 + mean.b * 0.1) / Math.max(1, all)), by = (k: 'r' | 'g' | 'b') => Math.min(30, (want[k] * 0.72) / Math.max(0.004, (mean[k] / Math.max(1, all)) * 0.7 + grey * 0.3))
  const m = new T.MeshPhysicalMaterial({ map, color: new T.Color(by('r'), by('g'), by('b')), alphaTest: 0.22, alphaToCoverage: true, side: T.DoubleSide, roughness: 0.52, specularIntensity: 0.5, sheen: 0.25, sheenRoughness: 0.4, sheenColor: new T.Color(colour) })
  return m
}

interface Fine { uv: ArrayBuffer; from: Uint32Array; to: Uint32Array; place: Uint32Array; coords: Uint16Array; index: Uint32Array; points: number }
let fine: Fine | null = null
/** Splits every triangle in four once. Only which points belong together is kept; it is the same for every body. */
function refine(tris: Uint16Array, uv: ArrayBuffer, vertices: number): Fine {
  if (fine?.uv === uv) return fine
  const corner = new Uint16Array(uv), n = corner.length / 2, mid = new Map<number, number>(), from: number[] = [], to: number[] = []
  const seen = new Map<number, number[]>(), place: number[] = [], coords: number[] = [], index: number[] = []
  const middle = (a: number, b: number) => { const key = Math.min(a, b) * 65536 + Math.max(a, b); let m = mid.get(key); if (m === undefined) { m = vertices + from.length; mid.set(key, m); from.push(a); to.push(b) } return m }
  const vertex = (v: number, x: number, y: number) => {
    const l = seen.get(v) ?? []
    for (const q of l) if (Math.abs(coords[q * 2] - x) < 3 && Math.abs(coords[q * 2 + 1] - y) < 3) return q
    const q = place.length; place.push(v); coords.push(x, y); l.push(q); seen.set(v, l)
    return q
  }
  for (let t = 0; t < n; t += 3) {
    const v = [tris[t], tris[t + 1], tris[t + 2]], c = [0, 1, 2].map((k) => [corner[(t + k) * 2], corner[(t + k) * 2 + 1]])
    const A = v.map((q, k) => vertex(q, c[k][0], c[k][1])), M = [0, 1, 2].map((k) => { const j = (k + 1) % 3; return vertex(middle(v[k], v[j]), (c[k][0] + c[j][0]) / 2, (c[k][1] + c[j][1]) / 2) })
    index.push(A[0], M[0], M[2], A[1], M[1], M[0], A[2], M[2], M[1], M[0], M[1], M[2])
  }
  return (fine = { uv, from: Uint32Array.from(from), to: Uint32Array.from(to), place: Uint32Array.from(place), coords: Uint16Array.from(coords), index: Uint32Array.from(index), points: vertices + from.length })
}

/** The skin as a smooth surface: new points lie on a curve between the old ones instead of on the straight edge. */
function surface(d: BodyData, rig: Rig, uv: ArrayBuffer, p: Float32Array, torso: Float32Array, hairline: Float32Array) {
  const n = d.vertices, tris = d.triangles.subarray(0, uv.byteLength / 4), F = refine(tris, uv, n), N = vertexNormals(p, tris, n)
  const P = new Float32Array(F.points * 3), tor = new Float32Array(F.points), line = new Float32Array(F.points), si = new Uint8Array(F.points * 4), sw = new Uint8Array(F.points * 4)
  P.set(p.subarray(0, n * 3)); tor.set(torso); line.set(hairline); si.set(rig.index); sw.set(rig.weight)
  for (let i = 0; i < F.from.length; i++) {
    const a = F.from[i] * 3, b = F.to[i] * 3, m = (n + i) * 3
    const bend = [0, 1, 2].reduce((s, k) => s + (p[b + k] - p[a + k]) * (N[b + k] - N[a + k]), 0) / 8, l = Math.hypot(N[a] + N[b], N[a + 1] + N[b + 1], N[a + 2] + N[b + 2]) || 1
    // Folds and lips keep their edge.
    const sharp = Math.max(0, N[a] * N[b] + N[a + 1] * N[b + 1] + N[a + 2] * N[b + 2])
    for (let k = 0; k < 3; k++) P[m + k] = (p[a + k] + p[b + k]) / 2 + ((N[a + k] + N[b + k]) / l) * bend * sharp
    line[n + i] = (hairline[F.from[i]] + hairline[F.to[i]]) / 2
    tor[n + i] = (torso[F.from[i]] + torso[F.to[i]]) / 2
    strongest([0, 1, 2, 3].flatMap((k) => [F.from[i], F.to[i]].map((v) => [rig.index[v * 4 + k], rig.weight[v * 4 + k]] as [number, number])), si, sw, n + i)
  }
  const normal = vertexNormals(P, F.index.map((v) => F.place[v]), F.points), count = F.place.length, g = new T.BufferGeometry()
  const pick = (a: Float32Array, k: number, s = 1) => { const o = new Float32Array(count * k); F.place.forEach((v, i) => { for (let c = 0; c < k; c++) o[i * k + c] = a[v * k + c] * s }); return o }
  const four = (a: Uint8Array) => { const o = new Uint8Array(count * 4); F.place.forEach((v, i) => { for (let c = 0; c < 4; c++) o[i * 4 + c] = a[v * 4 + c] }); return o }
  g.setAttribute('position', new T.BufferAttribute(pick(P, 3, 0.001), 3)); g.setAttribute('normal', new T.BufferAttribute(pick(normal, 3), 3))
  g.setAttribute('hairline', new T.BufferAttribute(pick(line, 1), 1))
  g.setAttribute('torso', new T.BufferAttribute(pick(tor, 1), 1)); g.setAttribute('uv', new T.BufferAttribute(F.coords, 2, true))
  g.setAttribute('skinIndex', new T.BufferAttribute(four(si), 4)); g.setAttribute('skinWeight', new T.BufferAttribute(four(sw), 4, true))
  g.setIndex(new T.BufferAttribute(F.index, 1))
  return g
}
