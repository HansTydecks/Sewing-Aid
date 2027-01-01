import { mul, skinMatrices, turn, type Quat, type Rig, type V3 } from './rig'

export const MOVES = ['measure', 'stand', 'walk', 'turn', 'twist', 'reach'] as const
export type Move = (typeof MOVES)[number]

/**
 * A pose as plain numbers (radians, metres), so that poses can be mixed. Zero everywhere is the measuring pose.
 * Pairs are left, right. arm: how far the arms have gone from the measuring pose to hanging down (1); up: raised sideways;
 * fore: swung forwards; roll: forearm turned inwards; stance: legs brought together (1).
 */
const KEYS = ['x', 'y', 'z', 'yaw', 'pelvisX', 'pelvisY', 'pelvisZ', 'spineX', 'spineY', 'spineZ', 'neckX', 'neckY', 'neckZ',
  'armL', 'armR', 'upL', 'upR', 'foreL', 'foreR', 'elbowL', 'elbowR', 'rollL', 'rollR', 'curl', 'stance', 'hipL', 'hipR', 'kneeL', 'kneeR', 'footL', 'footR', 'ground'] as const
export type Pose = Record<(typeof KEYS)[number], number>
export const rest = (): Pose => Object.fromEntries(KEYS.map((k) => [k, 0])) as Pose
export const blend = (a: Pose, b: Pose, t: number): Pose => Object.fromEntries(KEYS.map((k) => [k, a[k] + (b[k] - a[k]) * t])) as Pose
export const ease = (t: number) => { const u = Math.min(1, Math.max(0, t)); return u * u * u * (u * (u * 6 - 15) + 10) }
const TAU = Math.PI * 2
const bump = (p: number, at: number, wide: number) => { const d = Math.abs(((p - at + 1.5) % 1) - 0.5) / wide; return d < 1 ? 0.5 + 0.5 * Math.cos(Math.PI * d) : 0 }

/** The pose of a movement after t seconds. */
export function poseAt(move: Move, t: number): Pose {
  const p = rest()
  if (move === 'measure') return p
  Object.assign(p, { armL: 1, armR: 1, elbowL: -0.56, elbowR: -0.6, rollL: -0.15, rollR: -0.15, curl: 0.42, stance: 1, ground: 1, foreL: 0.04, foreR: 0.02 })
  const s = Math.sin(t * 0.9)
  if (move === 'stand') {
    // Breathing, and weight that wanders from one leg to the other.
    Object.assign(p, { x: 0.016 * s, pelvisZ: 0.045 * s, spineZ: -0.06 * s, spineY: 0.05 * Math.sin(t * 0.53), spineX: 0.008 * Math.sin(t * 1.9), neckZ: 0.02 * s, neckY: 0.1 * Math.sin(t * 0.37), kneeL: 0.1 * Math.max(0, -s), kneeR: 0.1 * Math.max(0, s), hipL: 0.05 * Math.max(0, -s), hipR: 0.05 * Math.max(0, s) })
  } else if (move === 'walk') {
    const c = t / 1.16
    for (const [side, ph] of [['L', c % 1], ['R', (c + 0.5) % 1]] as const) {
      const a = Math.cos(ph * TAU)
      p[`hip${side}`] = 0.1 + 0.38 * a
      p[`knee${side}`] = 0.08 + 0.2 * bump(ph, 0.13, 0.16) + 1.02 * bump(ph, 0.72, 0.25)
      p[`foot${side}`] = 0.1 * bump(ph, 0.0, 0.14) - 0.3 * bump(ph, 0.6, 0.16) + 0.06 * bump(ph, 0.4, 0.2)
      p[`fore${side}`] = 0.03 - 0.36 * a
      p[`elbow${side}`] = -0.44 - 0.16 * a
    }
    const a = Math.cos(c * TAU), b = Math.sin(c * TAU)
    Object.assign(p, { x: 0.018 * b, pelvisY: -0.11 * a, pelvisZ: 0.055 * b, spineY: 0.19 * a, spineZ: -0.06 * b, spineX: 0.03, neckY: -0.07 * a, z: 0.006 * Math.cos(2 * c * TAU) })
  } else if (move === 'turn') {
    // Once round, a short rest, and back again.
    const T = 7.4, u = t % T, half = T / 2, go = (v: number) => ease(v / 2.5)
    p.yaw = TAU * (u < half ? go(u) : 1 - go(u - half))
    const w = (u % half) / 2.5, fast = w < 1 ? Math.sin(Math.PI * w) : 0, step = (t * 2.3) % 1
    Object.assign(p, { armL: 1 - 0.35 * fast, armR: 1 - 0.35 * fast, spineY: 0.12 * fast * (u < half ? 1 : -1), neckY: 0.3 * fast * (u < half ? 1 : -1) })
    for (const [side, ph] of [['L', step], ['R', (step + 0.5) % 1]] as const) { const q = fast * bump(ph, 0.5, 0.3); p[`hip${side}`] = 0.22 * q; p[`knee${side}`] = 0.05 + 0.5 * q; p[`foot${side}`] = -0.2 * q }
  } else if (move === 'twist') {
    const a = Math.sin(t * 1.5), b = Math.sin(t * 0.75)
    Object.assign(p, { spineY: 0.6 * a, pelvisY: 0.16 * a, neckY: -0.15 * a, spineZ: 0.26 * b * Math.abs(b), pelvisZ: 0.07 * b, x: -0.03 * b, neckZ: -0.1 * b, spineX: 0.05, foreL: 0.1 - 0.42 * a, foreR: 0.1 + 0.42 * a, elbowL: -0.38, elbowR: -0.38, armL: 0.78, armR: 0.78, kneeL: 0.06, kneeR: 0.06, hipL: 0.05, hipR: 0.05 })
  } else {
    const u = (t % 6.4) / 6.4, side = ease((u < 0.5 ? u : 1 - u) * 4.4 - 0.1), lean = Math.sin(u * TAU * 2)
    Object.assign(p, { upL: 1.95 * side, upR: 1.95 * side, elbowL: -0.56 + 0.2 * side, elbowR: -0.6 + 0.22 * side, spineX: -0.07 * side, spineZ: 0.1 * lean * side, x: -0.01 * lean * side, neckX: -0.1 * side, curl: 0.3 - 0.15 * side })
  }
  return p
}

const X: V3 = [1, 0, 0], Y: V3 = [0, 1, 0], Z: V3 = [0, 0, 1]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const chain = (...q: Quat[]) => q.reduce(mul)
/** Hanging arms keep this angle to the side, so that they clear hips and clothes. */
const HANG = 0.2, STANCE = -0.012

/** Turns poses into skin matrices for one body. */
export class Mover {
  private at: Record<string, number>
  constructor(readonly rig: Rig, readonly J: Float32Array) { this.at = Object.fromEntries(rig.bones.map((b, i) => [b, i])) }
  private joint(n: string): V3 { const i = this.at[n] * 3; return [this.J[i], this.J[i + 1], this.J[i + 2]] }
  private way(a: string, b: string): V3 { const p = this.joint(a), q = this.joint(b); return [q[0] - p[0], q[1] - p[1], q[2] - p[2]] }

  matrices(p: Pose, out?: Float32Array<ArrayBuffer>): Float32Array<ArrayBuffer> {
    const R: (Quat | undefined)[] = [], set = (n: string, ...q: Quat[]) => { R[this.at[n]] = chain(...q) }
    set('pelvis', turn(Y, p.pelvisY), turn(Z, p.pelvisZ), turn(X, p.pelvisX))
    // The back bends most in the waist and turns most in the chest.
    for (const [n, b, t] of [['spine_01', 0.4, 0.2], ['spine_02', 0.34, 0.35], ['spine_03', 0.26, 0.45]] as const) set(n, turn(Y, p.spineY * t), turn(Z, p.spineZ * b), turn(X, p.spineX * b))
    for (const n of ['neck_01', 'head']) set(n, turn(Y, p.neckY / 2), turn(Z, p.neckZ / 2), turn(X, p.neckX / 2))
    for (const [S, s, k] of [['L', 'l', 1], ['R', 'r', -1]] as const) {
      const arm = this.way('upperarm_' + s, 'lowerarm_' + s), fore = this.way('lowerarm_' + s, 'hand_' + s)
      const open = Math.atan2(Math.abs(arm[0]), -arm[1]), up = p[`up${S}`], drop = (open - HANG) * p[`arm${S}`]
      // The shoulder blade takes over part of a raised arm.
      const blade = 0.3 * up, lift = up * 0.7 - drop
      set('clavicle_' + s, turn(Z, k * (blade - 0.05 * p[`arm${S}`] * (1 - Math.min(1, up)))))
      set('upperarm_' + s, turn(X, -p[`fore${S}`]), turn(Z, k * lift), turn(arm, -k * 0.25 * p[`roll${S}`]))
      const flex = cross(fore, Z)
      set('lowerarm_' + s, turn(flex, p[`elbow${S}`]), turn(fore, -k * 0.5 * p[`roll${S}`]))
      set('hand_' + s, turn(fore, -k * 0.5 * p[`roll${S}`]))
      const f = this.way('hand_' + s, 'middle_01_' + s), across = this.way('pinky_01_' + s, 'index_01_' + s), palm = cross(f, across).map((v) => v * k) as V3
      for (const [i, n] of ['index', 'middle', 'ring', 'pinky'].entries()) for (const [j, seg] of ['_01_', '_02_', '_03_'].entries()) {
        const a = this.way(n + '_01_' + s, n + '_03_' + s)
        set(n + seg + s, turn(cross(a, palm), p.curl * [0.7, 1, 0.6][j] * (0.85 + 0.16 * i)))
      }
      const th = this.way('thumb_01_' + s, 'thumb_03_' + s)
      for (const seg of ['_02_', '_03_']) set('thumb' + seg + s, turn(cross(th, palm), p.curl * 0.4))

      const leg = this.way('thigh_' + s, 'foot_' + s), wide = Math.atan2(Math.abs(leg[0]), -leg[1]), close = (wide - STANCE) * p.stance
      set('thigh_' + s, turn(X, -p[`hip${S}`]), turn(Z, -k * close))
      set('calf_' + s, turn(X, p[`knee${S}`]))
      // The sole stays level while the weight is on it; the movement adds its own roll of the foot.
      set('foot_' + s, turn(X, p[`hip${S}`] - p[`knee${S}`] - p[`foot${S}`] - p.pelvisX + (p[`knee${S}`] > 0.35 ? (p[`knee${S}`] - 0.35) * 0.9 : 0)), turn(Z, k * close - p.pelvisZ))
    }
    const M = skinMatrices(this.rig, this.J, R, [p.x, p.y, p.z], p.yaw, out)
    if (p.ground) {
      // Whatever the legs do, the lower foot stands on the floor.
      let low = Infinity
      for (const s of ['l', 'r']) {
        const a = this.joint('foot_' + s), b = this.joint('ball_' + s)
        for (const [n, q] of [['foot_', [a[0], 0, a[2] - 0.045]], ['foot_', [b[0], 0, b[2]]], ['ball_', [b[0], 0, b[2] + 0.05]]] as [string, V3][]) {
          const m = this.at[n + s] * 16
          low = Math.min(low, M[m + 1] * q[0] + M[m + 5] * q[1] + M[m + 9] * q[2] + M[m + 13])
        }
      }
      for (let b = 0; b < this.rig.bones.length; b++) M[b * 16 + 13] -= low * p.ground
    }
    return M
  }
}

/** Plays movements one after the other and glides from each to the next. */
export class Player {
  move: Move = 'measure'
  time = 0
  private from: Pose = rest()
  private mix = 1
  private last: Pose = rest()
  constructor(readonly mover: Mover) {}
  go(m: Move) { if (m === this.move) return; this.from = this.last; this.from.yaw = Math.atan2(Math.sin(this.from.yaw), Math.cos(this.from.yaw)); this.move = m; this.mix = 0; this.time = 0 }
  /** Whether nothing moves any more: the measuring pose is reached. */
  get still() { return this.move === 'measure' && this.mix >= 1 }
  private step = 0
  /** Matrices a moment later; keep() makes that moment the present. */
  peek(dt: number): Float32Array<ArrayBuffer> {
    this.step = dt
    const mix = Math.min(1, this.mix + dt / 1.3), goal = poseAt(this.move, this.time + dt)
    this.next = mix < 1 ? blend(this.from, goal, ease(mix)) : goal
    return this.mover.matrices(this.next)
  }
  /** The pose that is shown. */
  get pose() { return this.last }
  /** Straight back to the measuring pose. */
  reset() { this.move = 'measure'; this.mix = 1; this.time = 0; this.last = this.from = this.next = rest() }
  private next: Pose = rest()
  keep() { this.mix = Math.min(1, this.mix + this.step / 1.3); this.time += this.step; this.last = this.next }
}
