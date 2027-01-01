import { laceShader,laceUniforms,setLace } from './lace'
import * as T from 'three'
import type { Person } from '../body/measurements'
import { landmark, type BodyData } from '../body/mesh'
import type { Body } from '../body/solve'
import type { Look } from '../app/store'
import type { LingerieDraft } from '../garments/lingerie/draft'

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

export const tones = ['#e6b397', '#ffddbf', '#c78962', '#985736', '#613625', '#ad795e']
export const hairColours = ['#281e20', '#58372b', '#905037', '#ce9e60', '#c4bcb4']

/** A fitted, opaque base layer. Lingerie is a style projection on the surface, never a strain calculation. */
const cover = `
${laceShader}
varying vec3 vBody;
varying float vTorso;
uniform vec4 levels;
uniform float crotchY;
uniform vec4 cup;
uniform vec4 brief;
uniform vec3 fabric;
uniform vec3 trim;
float fillEdge(float d){
  float w=max(0.45,fwidth(d)*0.55);
  return smoothstep(-w,w,d);
}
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
    fabric: { value: new T.Color() },
    trim: { value: new T.Color() },
  }
  private skin = new T.MeshStandardMaterial({ roughness: 0.65 })

  constructor(private redraw: () => void) {
    this.skin.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uniforms)
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float torso; varying float vTorso; varying vec3 vBody;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTorso=torso; vBody=position*1000.;')
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\n' + cover)
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=dressed(diffuseColor.rgb);')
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
  tone(index = 0) {
    this.skin.color.set(tones[index] ?? tones[0])
    const ref = new T.Color('#e6b397')
    this.skin.color.multiply(new T.Color(1 / ref.r, 1 / ref.g, 1 / ref.b))
    this.redraw()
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
    this.skin.dispose()
  }
  async update(d: BodyData, b: Body, person: Person) {
    const token = ++this.generation,
      p = b.positions,
      f = person.figure
    // Never draw the old mesh with the next figure's base layer while assets load.
    this.group.visible = f === this.activeFigure
    const hair = person.hair ?? (f === 'female' ? 'long01' : 'short02')
    const pieces = ['high-poly', 'eyebrow001', 'eyelashes01', ...(hair === 'none' ? [] : [hair])]
    const [uv, skin, extras] = await Promise.all([
      binary('skin'),
      texture(f),
      Promise.all(pieces.map(async (id) => ({ id, buf: await binary(id), map: await texture(id) }))),
    ])
    if (token !== this.generation) return
    this.clear()

    this.activeFigure = f
    this.group.visible = true
    const { chest, waist, hip } = b.levels
    this.uniforms.levels.value.set(chest, waist, hip, b.measured.height / 1700)
    this.skin.map = skin
    this.skin.bumpMap=skin
    this.skin.bumpScale=.00045
    this.skin.needsUpdate = true
    const geo = new T.BufferGeometry(),
      base = d.figures[f].base
    const pos = Float32Array.from(p.subarray(0, d.vertices * 3), (v) => v / 1000)
    const shoulder = landmark(d, base, 'l-shoulder'),
      leg = landmark(d, base, 'l-upper-leg')
    // The bottom of the centre seam stays above the inner thigh, even
    // when the hip landmark moves with build and hip circumference.
    let crotch=hip
    for(let i=0;i<d.vertices*3;i+=3){
      if(Math.abs(base[i])<1.5 && p[i+1]>hip-205)crotch=Math.min(crotch,p[i+1])
    }
    this.uniforms.crotchY.value=crotch
    const torso = new Float32Array(d.vertices)
    for (let i = 0; i < d.vertices; i++) {
      const x = Math.abs(base[3 * i]),
        y = base[3 * i + 1]
      torso[i] = Math.min(shoulder[1] + 104 - y, shoulder[0] + (y < leg[1] + 160 ? 65 : 12) - x)
    }
    geo.setIndex(new T.BufferAttribute(d.triangles.subarray(0, uv.byteLength / 4), 1))
    geo.setAttribute('position', new T.BufferAttribute(pos, 3))
    geo.setAttribute('torso', new T.BufferAttribute(torso, 1))
    geo.computeVertexNormals()
    const surface = geo.toNonIndexed()
    surface.setAttribute('uv', new T.BufferAttribute(new Uint16Array(uv), 2, true))
    const body = new T.Mesh(surface, this.skin)
    body.castShadow = body.receiveShadow = true
    this.group.add(body)
    for (const { id, buf, map } of extras) {
      const eye = id === 'high-poly',
        hairPiece = id === hair
      const color = hairPiece ? new T.Color(person.hairColour ?? hairColours[1]).multiplyScalar(2.2) : new T.Color(0xffffff)
      const mat = new T.MeshStandardMaterial({
        map,
        color,
        transparent: !eye && !hairPiece,
        opacity: hairPiece || eye ? 1 : 0.78,
        alphaTest: eye ? 0.45 : hairPiece ? 0.12 : 0.05,
        side: T.DoubleSide,
        roughness: eye ? 0.29 : hairPiece ? 0.48 : 0.68,
      })
      const mesh = new T.Mesh(attachment(buf, p), mat)
      mesh.castShadow = hairPiece
      mesh.receiveShadow = hairPiece
      if (hairPiece) { this.hair = mesh; mesh.visible = !this.covered }
      this.group.add(mesh)
    }
    this.redraw()
  }
}
