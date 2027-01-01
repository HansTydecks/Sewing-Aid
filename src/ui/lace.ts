import * as T from 'three'
import { accents, initialLace, placements, type Lace } from '../garments/lingerie/lace'

// Original, seamless embroidery repeats. Use the same alpha mask for the
// fabric sample, fitted lining and detached garment. Units are 1/100 repeat.
export function embroidery(c: CanvasRenderingContext2D, m: Lace['motif'], thread: string) {
  if (m === 'plain') return
  c.strokeStyle = c.fillStyle = thread
  c.lineJoin = c.lineCap = 'round'
  const line = (d: string, w = 1, a = 1, fill = false) => {
    c.globalAlpha = a
    const p = new Path2D(d)
    c.lineWidth = w
    if (fill) c.fill(p)
    else c.stroke(p)
  }
  const dot = (x: number, y: number, r: number) => {
    c.globalAlpha = 1
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fill()
  }
  const rotate = (x: number, y: number, a: number, fn: () => void) => {
    c.save()
    c.translate(x, y)
    c.rotate(a)
    fn()
    c.restore()
  }
  // Diamond net under the raised cord.
  for (let i = -100; i <= 200; i += 10) line('M' + i + ' 0l100 100M' + i + ' 0l-100 100', 0.63, 0.43)
  const leaf = 'M0 0Q-10 -9 0 -21Q10 -11 0 0Z'
  for (let i = -1; i <= 2; i++)
    for (let j = -1; j <= 2; j++) {
      const x = i * 50,
        y = j * 50
      if ((i + j) % 2 !== 0) continue
      rotate(x, y, 0, () => {
        if (m === 'deco') {
          for (let k = 0; k < 4; k++)
            rotate(0, 0, (k * Math.PI) / 2, () => {
              line('M-25 -25Q0 -18 0 0Q0 -18 25 -25L0 -47Z', 2)
              for (let r = 1; r <= 4; r++) line('M-' + r * 4 + ' -25L0 -' + (r * 5 + 19) + 'L' + r * 4 + ' -25', 1.25)
              dot(0, -13, 2.1)
            })
          dot(0, 0, 4)
        } else if (m === 'vine') {
          line('M-50 50C-4 49 -24 0 0 0S4 -49 50 -50', 2.4)
          for (const s of [0, Math.PI])
            rotate(0, 0, s, () => {
              for (let k = 0; k < 3; k++)
                rotate(12 + k * 4, -10 - k * 11, k % 2 ? -1.42 : 1.04, () => {
                  line(leaf, 1, 0.46, true)
                  line(leaf, 1.8)
                  line('M0 0V-18M0 -7L4 -13M0 -11L-3 -15', 0.95)
                })
              line('M0 0C-22 0 -21 19 -12 17Q-5 15 -10 10', 1.5)
              dot(-10, 10, 2.5)
            })
        } else {
          for (let k = 0; k < 4; k++)
            rotate(0, 0, (k * Math.PI) / 2, () => {
              line('M13 13C40 0 36 32 50 50', 1.75)
              rotate(27, 14, 1.32, () => {
                line(leaf, 1, 0.58, true)
                line(leaf, 1.3)
                line('M0 0V-18', 1)
              })
              dot(25, 25, 2.2)
            })
          for (let k = 0; k < 8; k++)
            rotate(0, 0, (k * Math.PI) / 4, () => {
              const petal = 'M0 -4C-19 -22 0 -30 0 -23C2 -29 18 -21 0 -4Z'
              line(petal, 1, 0.45, true)
              line(petal, 1.65)
              line('M0 -5L-3 -18M0 -6L3 -18', 1.15)
            })
          dot(0, 0, 4)
          for (let k = 0; k < 8; k++) dot(7 * Math.cos((k * Math.PI) / 4), 7 * Math.sin((k * Math.PI) / 4), 1.25)
        }
      })
    }
  c.globalAlpha = 1
}

const tiles = new Map<string, T.Texture>()
export function laceUniforms() {
  return {
    embroideryMap: { value: null as T.Texture | null },
    silk: { value: new T.Color() },
    detail: { value: new T.Vector4() },
  }
}
export function setLace(u: ReturnType<typeof laceUniforms>, l: Lace = initialLace) {
  if (typeof document !== 'undefined' && !tiles.has(l.motif)) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 512
    const c = canvas.getContext('2d')!
    c.scale(5.12, 5.12)
    embroidery(c, l.motif, 'white')
    const map = new T.CanvasTexture(canvas)
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.anisotropy = 4
    tiles.set(l.motif, map)
  }
  u.embroideryMap.value = tiles.get(l.motif) ?? null
  u.silk.value.set(l.thread)
  u.detail.value.set(l.repeat, placements.indexOf(l.placement), +l.scallops, accents.indexOf(l.accent))
}

export const laceShader = `
uniform sampler2D embroideryMap;
uniform vec3 silk;
uniform vec4 detail;
vec3 lacePanel(vec3 base,vec2 mm,float edgeMM,float sideMM){
 float period=max(detail.x,1.);
 vec2 uv=mm/period;
 float alpha=texture2D(embroideryMap,uv).a;
 float raised=texture2D(embroideryMap,uv+vec2(.012,-.015)).a;
 float phase=6.2831853*(mm.x+.44*mm.y)/19.;
 float wave=13.+3.4*cos(phase);
 float trimLine=detail.z*(1.-smoothstep(.95,2.1,abs(edgeMM-wave)));
 float zone=detail.y<.5?1.:detail.y<1.5?1.-smoothstep(wave+22.,wave+24.,edgeMM):smoothstep(-1.,1.,sideMM);
 float thread=max(trimLine,zone*alpha);
 vec3 cord=silk*(1.+.32*(alpha-raised))+.044*max(0.,alpha-raised);
 return mix(base*(1.-.24*raised*zone),cord,thread);
}
// A folded satin bow with a pearl catch, in local centre-front coordinates.
vec3 ribbon(vec3 base,vec2 xy,vec3 satin){
 float x=abs(xy.x),y=xy.y;
 float t=x/21.;
 float loopD=length(vec2((x-11.)/10.8,(y-t*3.)/(3.+6.*t)));
 float tailD=max(abs(x+y*.68)-3.4,max(-y-20.+2.*sin(x),y));
 float knot=length(vec2(x,y*.78));
 float bow=max(1.-smoothstep(.91,1.06,loopD),1.-smoothstep(-.4,.6,tailD));
 vec3 col=satin*(.65+.35*cos((y-t*3.)/(.3+t)*.74))+.15*pow(max(0.,1.-abs(loopD-.78)*5.),2.);
 if(detail.w>1.5)col=mix(col,vec3(.82,.71,.58)+.4*exp(-length(xy-vec2(-1.,1.))),1.-smoothstep(3.,4.,length(xy)));
 return mix(base,col,max(bow,1.-smoothstep(3.,4.,knot))*step(.5,detail.w));
}
`
