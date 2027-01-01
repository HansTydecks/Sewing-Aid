/**
 * Builds public/rig.bin: joints, skin weights and a friendlier face for the figure in public/body.bin.
 * Source: MakeHuman's CC0 "game engine" rig, its weights and its face targets, from the same pinned archive as the body.
 * Run `npm run assets` first, then `node tools/build-rig.mjs`.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { gunzipSync, unzipSync } from 'fflate'

const raw = readFileSync('.cache/mpfb-2.0.18.zip')
assert.equal(createHash('sha256').update(raw).digest('hex'), 'c075b3e9b94b8e5556a5f03f4653602d02ea306de08126e8f55ed6dee28a2dad')
const zip = unzipSync(raw, { filter: (f) => /^data\/(3dobjs\/base\.obj|rigs\/standard\/(rig|weights)\.game_engine\.json|targets\/.*\.gz)$/.test(f.name) })
const text = (b) => new TextDecoder().decode(b), json = (n) => JSON.parse(text(zip['data/rigs/standard/' + n + '.game_engine.json']))

const V = [], used = new Set(), cubes = {}
let group = ''
for (const l of text(zip['data/3dobjs/base.obj']).split('\n')) {
  if (l.startsWith('v ')) V.push(l.trim().split(/\s+/).slice(1, 4).map(Number))
  else if (l.startsWith('g ')) group = l.slice(2).trim()
  else if (l.startsWith('f ')) {
    const q = l.trim().split(/\s+/).slice(1).map((t) => parseInt(t) - 1)
    if (['body', 'helper-l-eye', 'helper-r-eye'].includes(group)) q.forEach((i) => used.add(i))
    else if (group.startsWith('joint-')) (cubes[group] ??= new Set()), q.forEach((i) => cubes[group].add(i))
  }
}
const keep = [...used].sort((a, b) => a - b), remap = new Map(keep.map((v, i) => [v, i]))
assert.equal(keep.length, JSON.parse(readFileSync('public/body.json')).vertices)

// ---- Bones, parents first
const rig = json('rig'), bones = rig.bones ?? rig, weights = json('weights').weights
const names = []
const add = (n) => { if (!n || n === 'Root' || names.includes(n)) return; add(bones[n].parent); names.push(n) }
Object.keys(bones).filter((n) => bones[n].head).forEach(add)
const parent = names.map((n) => names.indexOf(bones[n].parent))

// ---- Joint centres as a fixed mix of skin points round them, so that they follow every body shape
const middle = (s) => [0, 1, 2].map((k) => [...s].reduce((a, v) => a + V[v][k], 0) / s.size)
function solve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]])
  for (let i = 0; i < n; i++) {
    let p = i
    for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r
    ;[M[i], M[p]] = [M[p], M[i]]
    for (let r = 0; r < n; r++) if (r !== i) { const f = M[r][i] / M[i][i]; for (let c = i; c <= n; c++) M[r][c] -= f * M[i][c] }
  }
  return M.map((r, i) => r[n] / r[i])
}
const PER = 24
function mix(name) {
  const c = middle(cubes[bones[name].head.cube_name]), own = new Map(weights[name]), up = new Map(weights[bones[name].parent] ?? [])
  // Skin that both bones share lies round the joint.
  let ring = keep.filter((v) => (own.get(v) ?? 0) > 0.12 && (up.get(v) ?? 0) > 0.12)
  const d = (v) => Math.hypot(...V[v].map((x, k) => x - c[k]))
  if (ring.length < PER) ring = keep.filter((v) => (own.get(v) ?? 0) > 0.2)
  ring.sort((a, b) => d(a) - d(b))
  // Spread the choice over the ring instead of taking one side of it.
  const pool = ring.slice(0, 160), pick = [pool[0]]
  while (pick.length < PER) { let best = pool[0], far = -1; for (const v of pool) { const m = Math.min(...pick.map((p) => Math.hypot(...V[v].map((x, k) => x - V[p][k])))); if (m > far) { far = m; best = v } } pick.push(best) }
  // Smallest change of equal weights that hits the joint exactly.
  const rows = pick.map((v) => [1, ...V[v].map((x, k) => x - c[k])]), goal = [1, 0, 0, 0]
  const G = goal.map((_, i) => goal.map((_, j) => rows.reduce((s, r) => s + r[i] * r[j], 0) + (i === j ? 1e-9 : 0)))
  const rest = goal.map((g, i) => g - rows.reduce((s, r) => s + r[i] / PER, 0)), l = solve(G, rest)
  const w = rows.map((r) => 1 / PER + r.reduce((s, x, i) => s + x * l[i], 0))
  const at = [0, 1, 2].map((k) => pick.reduce((s, v, i) => s + w[i] * V[v][k], 0))
  const err = Math.hypot(...at.map((x, k) => x - c[k]))
  assert(err < 1e-4 && Math.max(...w.map(Math.abs)) < 1.2, name + ' ' + err + ' ' + Math.max(...w.map(Math.abs)))
  return { ids: pick.map((v) => remap.get(v)), w }
}
const centres = names.map(mix)

// ---- Four strongest weights per point
const all = keep.map(() => [])
names.forEach((n, b) => weights[n].forEach(([v, w]) => { const i = remap.get(v); if (i !== undefined && w > 0) all[i].push([b, w]) }))
const index = new Uint8Array(keep.length * 4), weight = new Uint8Array(keep.length * 4)
all.forEach((l, i) => {
  if (!l.length) l.push([names.indexOf('pelvis'), 1])
  l.sort((a, b) => b[1] - a[1]); l.length = Math.min(4, l.length)
  const s = l.reduce((a, [, w]) => a + w, 0), q = l.map(([, w]) => Math.round((w / s) * 255))
  q[0] += 255 - q.reduce((a, b) => a + b, 0)
  l.forEach(([b], k) => { index[i * 4 + k] = b; weight[i * 4 + k] = q[k] })
})

// ---- Face: shape targets that only change what is drawn, never what is measured
function target(path) {
  const d = new Map(), file = zip[`data/targets/${path}.target.gz`]
  assert(file, path)
  for (const l of text(gunzipSync(file)).split('\n')) {
    if (!l || l[0] === '#') continue
    const [i, x, y, z] = l.trim().split(/\s+/).map(Number)
    if (remap.has(i)) d.set(remap.get(i), [x, y, z])
  }
  return d
}
const FACES = JSON.parse(readFileSync(new URL('./faces.json', import.meta.url)))
const face = ['female', 'male'].map((f) => {
  const sum = new Map()
  for (const [path, k] of Object.entries(FACES[f])) for (const p of path.includes('/@-') ? [path.replace('@-', 'l-'), path.replace('@-', 'r-')] : [path])
    for (const [i, d] of target(p)) { const s = sum.get(i) ?? [0, 0, 0]; d.forEach((x, c) => (s[c] += x * k * 100)); sum.set(i, s) }
  return [...sum].filter(([, d]) => Math.hypot(...d) > 0.03)
})

const meta = { bones: names, parent, per: PER, faces: face.map((f) => f.length) }
const head = Buffer.from(JSON.stringify(meta).padEnd(Math.ceil((JSON.stringify(meta).length + 1) / 4) * 4))
const pad = (b) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)])
const buf = (a) => pad(Buffer.from(a.buffer, a.byteOffset, a.byteLength))
writeFileSync('public/rig.bin', Buffer.concat([
  buf(Uint32Array.of(head.length)), head,
  buf(Uint16Array.from(centres.flatMap((c) => c.ids))), buf(Float32Array.from(centres.flatMap((c) => c.w))),
  buf(index), buf(weight),
  ...face.flatMap((f) => [buf(Uint16Array.from(f.map(([i]) => i))), buf(Int16Array.from(f.flatMap(([, d]) => d.map((x) => Math.round(x * 100)))))]),
]))
console.log({ bones: names.length, faces: meta.faces })
