import * as T from 'three'
import { landmark, type BodyData } from '../body/mesh'
import type { Body } from '../body/solve'

export type Pose = 'measure' | 'relax' | 'left' | 'right' | 'flow' | 'pause'
// All surfaces use the same rest-space joint field, including trims, hair,
// measuring tape and shadow casters. Fit calculations stay in the rest pose.
const deform = `
uniform vec3 shoulderPivot, elbowPivot, neckPivot;
uniform vec4 stance, swing;
#ifdef HANGING
attribute float clearance;
#endif
mat2 turn(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
vec3 posePoint(vec3 local){
  if(stance.x==0.)return local;
  vec3 p=(modelMatrix*vec4(local,1.)).xyz;
  float side=sign(p.x), x=abs(p.x), h=neckPivot.y;
  float y=p.y/h, shift=stance.y, amount=stance.x;
  vec3 a=shoulderPivot,b=elbowPivot;
  a.x*=side;b.x*=side;
  float arm=smoothstep(shoulderPivot.x-.044,shoulderPivot.x+.066,x)
    *(1.-smoothstep(a.y-.015,a.y+.072,p.y))*smoothstep(.46,.61,y);
  float elbow=smoothstep(elbowPivot.x-.055,elbowPivot.x+.062,x);
  p.yz=b.yz+turn((.22*amount+.24*shift*side)*elbow*arm)*(p.yz-b.yz);
  p.xy=a.xy+turn(-side*(.46*amount-.085*shift*side)*arm)*(p.xy-a.xy);
  float torso=smoothstep(.57,.98,y);
  float head=smoothstep(neckPivot.y-.045,neckPivot.y+.055,p.y);
  p.xz=neckPivot.xz+turn(stance.z*head)*(p.xz-neckPivot.xz);
  p.xz=turn(shift*(.20*torso-.074*smoothstep(.2,.6,y)))*p.xz;
  p.y+=shift*p.x*(.10*smoothstep(.32,.6,y)-.17*torso);
  p.x+=h*shift*(.041*smoothstep(.08,.63,y)-.038*torso);
  p.z+=stance.w*smoothstep(.72,.91,y)*(1.-head)*smoothstep(.01,.12,p.z);
  #ifdef HANGING
  // The measured distance to the body limits cloth travel. Free hems
  // trail the pelvis and loose panels ripple as the wearer changes side.
  float freeCloth=smoothstep(.003,.092,clearance);
  float hang=(1.-smoothstep(.38,.84,y))*freeCloth;
  float phase=atan(p.x,p.z)*9.+y*4.;
  float wave=sin(phase+swing.z)*swing.y+sin(phase-y*9.)*swing.x;
  p.x+=hang*swing.x;
  p.y+=hang*abs(wave)*.32;
  p.xz+=normalize(p.xz+vec2(.0001))*hang*wave*.42;
  #endif
  return (inverse(modelMatrix)*vec4(p,1.)).xyz;
}`

export class Motion {
  private u = {
    shoulderPivot: { value: new T.Vector3(0.18, 1.4, 0) },
    elbowPivot: { value: new T.Vector3(0.4, 1.2, 0) },
    neckPivot: { value: new T.Vector3(0, 1.45, 0) },
    stance: { value: new T.Vector4(0, 0, 0, 0) },
    swing: { value: new T.Vector4(0, 0, 0, 0) },
  }
  private patched = new WeakSet<T.Material>()
  private depth = [false, true].map(() => new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }))
  private time = 0
  private last = 0
  private lag = 0
  private speed = 0
  pose: Pose = 'measure'
  softness = 1
  bind(data: BodyData, b: Body) {
    const joint = (key: string) => new T.Vector3(...landmark(data, b.positions, key)).multiplyScalar(0.001)
    this.u.shoulderPivot.value.copy(joint('l-shoulder'))
    this.u.elbowPivot.value.copy(joint('l-elbow'))
    this.u.neckPivot.value.copy(joint('neck'))
  }
  private patch(mat: T.Material, hanging: boolean) {
    if (this.patched.has(mat)) return
    this.patched.add(mat)
    const previous = mat.onBeforeCompile,
      key = mat.customProgramCacheKey()
    mat.customProgramCacheKey = () => key + 'pose' + hanging
    mat.onBeforeCompile = (s, r) => {
      previous.call(mat, s, r)
      Object.assign(s.uniforms, this.u)
      s.vertexShader =
        (hanging ? '#define HANGING\n' : '') +
        s.vertexShader
          .replace('#include <common>', '#include <common>\n' + deform)
          .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed=posePoint(transformed);')
          .replace(
            '#include <beginnormal_vertex>',
            `#include <beginnormal_vertex>
        if(stance.x>0.){
          vec3 n=normalize(objectNormal);
          vec3 t=normalize(cross(n,abs(n.y)<.9?vec3(0,1,0):vec3(1,0,0)));
          vec3 base=posePoint(position);
          objectNormal=normalize(cross(posePoint(position+.001*t)-base,posePoint(position+.001*cross(n,t))-base));
        }`,
          )
    }
    mat.needsUpdate = true
  }
  attach(root: T.Object3D) {
    root.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      const hanging = !!o.geometry.attributes.clearance
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) this.patch(m, hanging)
      if (o.castShadow) {
        const depth = this.depth[Number(hanging)]
        this.patch(depth, hanging)
        o.customDepthMaterial = depth
      }
    })
  }
  dispose() {
    this.depth.forEach((m) => m.dispose())
  }
  advance(now: number) {
    const dt = Math.min(0.06, (now - this.last) / 1000)
    this.last = now
    const pose = this.pose,
      p = this.u.stance.value,
      f = this.u.swing.value
    if (pose === 'pause') return false
    const moving = pose === 'flow'
    if (moving) this.time += dt
    const t = this.time
    const shift = moving ? Math.sin(t * 1.12) * 0.87 : pose === 'left' ? 1 : pose === 'right' ? -1 : 0
    const goal = new T.Vector4(
      pose === 'measure' ? 0 : 1,
      shift,
      moving ? 0.32 * Math.sin(t * 1.12 + 0.85) : shift * 0.29,
      moving ? 0.004 * Math.sin(1.8 * t) : 0,
    )
    const still =
      !moving &&
      (matchMedia('(prefers-reduced-motion: reduce)').matches ||
        (p.clone().sub(goal).length() < 0.0004 && Math.abs(this.speed) + Math.abs(this.lag - shift) < 0.003))
    if (still) {
      p.copy(goal)
      this.lag = shift
      this.speed = 0
      f.set(0, 0, 0, 0)
      return false
    }
    p.lerp(goal, 1 - Math.exp(-dt * 4.4))
    // Substep the damped hem following the moving hips independently of FPS.
    const steps = Math.ceil(dt * 120)
    for (let i = 0; i < steps; i++) {
      this.speed += (((p.y - this.lag) * 38 - this.speed * 6) * dt) / steps
      this.lag += (this.speed * dt) / steps
    }
    f.set((this.lag - p.y) * 0.105 * this.softness, this.speed * 0.014 * this.softness, t * 1.8, 0)
    return true
  }
}
