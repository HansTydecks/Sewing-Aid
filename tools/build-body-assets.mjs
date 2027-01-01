/**
 * Builds public/body.bin and public/body.json from MakeHuman's CC0 base mesh and shape targets.
 * Run with `npm run assets`. The archive is pinned by checksum and cached in .cache/.
 * Only adult shapes are packed. Each figure is baked to a neutral average first.
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { gunzipSync, unzipSync } from 'fflate'

const SHA = 'c075b3e9b94b8e5556a5f03f4653602d02ea306de08126e8f55ed6dee28a2dad'
const URL_ = `https://extensions.blender.org/download/sha256:${SHA}/add-on-mpfb-v2.0.18.zip`
const file = '.cache/mpfb-2.0.18.zip'
mkdirSync('.cache', { recursive: true })
if (!existsSync(file)) execFileSync('curl', ['-sSLf', '-o', file, URL_], { stdio: 'inherit' })
const raw = readFileSync(file)
if (createHash('sha256').update(raw).digest('hex') !== SHA) throw new Error('Checksum mismatch: ' + file)
const zip = unzipSync(raw, { filter: (f) => f.name === 'data/3dobjs/base.obj' || (f.name.startsWith('data/targets/') && f.name.endsWith('.gz')) })
const text = (b) => new TextDecoder().decode(b)

// ---- Base mesh
const V = [], faces = [], joints = {}
let group = ''
for (const l of text(zip['data/3dobjs/base.obj']).split('\n')) {
  if (l.startsWith('v ')) V.push(l.trim().split(/\s+/).slice(1, 4).map(Number))
  else if (l.startsWith('g ')) group = l.slice(2).trim()
  else if (l.startsWith('f ')) {
    const q = l.trim().split(/\s+/).slice(1).map((t) => parseInt(t) - 1)
    if (['body', 'helper-l-eye', 'helper-r-eye'].includes(group)) faces.push([q, group])
    else if (group.startsWith('joint-')) (joints[group.slice(6)] ??= new Set()), q.forEach((i) => joints[group.slice(6)].add(i))
  }
}
const names = Object.keys(zip)
function target(path) {
  const key = names.find((n) => n === `data/targets/${path}.target.gz`)
  if (!key) throw new Error('No target ' + path)
  const d = new Float64Array(V.length * 3)
  for (const l of text(gunzipSync(zip[key])).split('\n')) {
    if (!l || l[0] === '#') continue
    const [i, x, y, z] = l.trim().split(/\s+/).map(Number)
    d[i * 3] += x; d[i * 3 + 1] += y; d[i * 3 + 2] += z
  }
  return d
}
const mix = (...terms) => {
  const d = new Float64Array(V.length * 3)
  for (const [k, t] of terms) for (let i = 0; i < d.length; i++) d[i] += k * t[i]
  return d
}

// ---- Vertices we keep: body and eyes, then one averaged vertex per landmark joint
const used = [...new Set(faces.flatMap(([q]) => q))].sort((a, b) => a - b)
const remap = new Map(used.map((v, i) => [v, i]))
const LANDMARKS = ['neck', 'head', 'head-2', 'spine-1', 'spine-2', 'spine-3', 'spine-4', 'pelvis', 'l-shoulder', 'r-shoulder', 'l-elbow', 'r-elbow', 'l-hand', 'r-hand', 'l-clavicle', 'r-clavicle', 'l-upper-leg', 'r-upper-leg', 'l-knee', 'l-ankle']
const marks = LANDMARKS.filter((n) => joints[n])
console.log('joints:', Object.keys(joints).filter((j) => !/finger|toe|lid|eye/.test(j)).join(' '))
const sources = [...used.map((v) => [v]), ...marks.map((n) => [...joints[n]])]
const gather = (d) => {
  const out = new Float32Array(sources.length * 3)
  sources.forEach((s, i) => { for (let k = 0; k < 3; k++) out[i * 3 + k] = (s.reduce((a, v) => a + d[v * 3 + k], 0) / s.length) * 100 })
  return out
}
const tris = []
for (const [q] of faces) {
  const r = q.map((v) => remap.get(v))
  tris.push(r[0], r[1], r[2]); if (r.length === 4) tris.push(r[0], r[2], r[3])
}

// ---- Figures and morphs (base file is in decimetres, we store millimetres)
const base = Float64Array.from(V.flat())
const pairs = {
  bust: 'torso/measure-bust-circ', underbust: 'torso/measure-underbust-circ', waist: 'torso/measure-waist-circ', hips: 'torso/measure-hips-circ',
  shoulder: 'torso/measure-shoulder-dist', back: 'torso/measure-napetowaist-dist', frontChest: 'torso/measure-frontchest-dist',
  neck: 'neck/measure-neck-circ', upperArm: 'arms/measure-upperarm-circ', upperArmLength: 'arms/measure-upperarm-length',
  lowerArmLength: 'arms/measure-lowerarm-length', wrist: 'hands/measure-wrist-circ', thigh: 'legs/measure-thigh-circ',
  upperLeg: 'legs/measure-upperleg-height', lowerLeg: 'legs/measure-lowerleg-height',
}
const chunks = [], meta = { vertices: used.length, landmarks: marks, figures: {} }
let offset = 0
const push = (arr) => { const o = offset; const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength); const pad = (4 - (b.length % 4)) % 4; chunks.push(b, Buffer.alloc(pad)); offset += b.length + pad; return o }
function morph(d) {
  const g = gather(d), idx = []
  let max = 0
  for (let i = 0; i < sources.length; i++) {
    const m = Math.max(Math.abs(g[i * 3]), Math.abs(g[i * 3 + 1]), Math.abs(g[i * 3 + 2]))
    if (m > 0.05) { idx.push(i); max = Math.max(max, m) }
  }
  const scale = max / 32767, val = new Int16Array(idx.length * 3)
  idx.forEach((v, i) => { for (let k = 0; k < 3; k++) val[i * 3 + k] = Math.round(g[v * 3 + k] / scale) })
  return { count: idx.length, scale, index: push(Uint16Array.from(idx)), delta: push(val) }
}
meta.triangles = { count: tris.length, offset: push(Uint16Array.from(tris)) }
const shared = {}
for (const [k, p] of Object.entries(pairs)) shared[k] = [morph(target(p + '-decr')), morph(target(p + '-incr'))]
shared.armFat = ['decr', 'incr'].map((s) => morph(mix(
  ...['l', 'r'].flatMap((a) => [[1, target(`arms/${a}-upperarm-fat-${s}`)], [0.6, target(`arms/${a}-lowerarm-fat-${s}`)]]))))
for (const g of ['female', 'male']) {
  const M = 'macrodetails/'
  const avg = target(`${M}universal-${g}-young-averagemuscle-averageweight`)
  const neutral = mix([1, base], ...['african', 'asian', 'caucasian'].map((r) => [1 / 3, target(`${M}${r}-${g}-young`)]), [1, avg])
  const own = {}
  own.weight = ['minweight', 'maxweight'].map((w) => morph(mix([1, target(`${M}universal-${g}-young-averagemuscle-${w}`)], [-1, avg])))
  own.muscle = ['minmuscle', 'maxmuscle'].map((w) => morph(mix([1, target(`${M}universal-${g}-young-${w}-averageweight`)], [-1, avg])))
  own.height = ['minheight', 'maxheight'].map((h) => morph(target(`${M}height/${g}-young-averagemuscle-averageweight-${h}`)))
  if (g === 'female') own.cup = ['mincup', 'maxcup'].map((c) => morph(target(`breast/female-young-averagemuscle-averageweight-${c}-averagefirmness`)))
  meta.figures[g] = { base: push(gather(neutral)), morphs: { ...shared, ...own } }
}
mkdirSync('public', { recursive: true })
writeFileSync('public/body.bin', Buffer.concat(chunks))
writeFileSync('public/body.json', JSON.stringify(meta))
console.log({ vertices: used.length, triangles: tris.length / 3, marks, mb: (offset / 1e6).toFixed(2) })
