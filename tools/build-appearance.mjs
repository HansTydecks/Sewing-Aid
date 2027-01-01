// CC0 MakeHuman system assets. Run from repository root with Node, unzip and ImageMagick.
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { strict as assert } from 'node:assert'

const out = 'public/appearance/'
mkdirSync(out, { recursive: true })
mkdirSync('.cache', { recursive: true })
function get(file, url, sha) {
  if (!existsSync(file)) execFileSync('curl', ['-fsSL', url, '-o', file])
  assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'), sha)
}
get(
  '.cache/base.obj',
  'https://raw.githubusercontent.com/makehumancommunity/mpfb2/3527e72fdb70c4f2669ba8456e906bcc01eea982/src/mpfb/data/3dobjs/base.obj',
  '8e761e6624b8f54536409135d1636da63b32486a90d4897f84e121d144f6fb4c',
)
get(
  '.cache/system.zip',
  'https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip',
  'b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107',
)
execFileSync('unzip', [
  '-oq',
  '.cache/system.zip',
  'hair/*',
  'eyes/*',
  'eyebrows/*',
  'eyelashes/*',
  'skins/young_asian_female/*',
  'skins/young_caucasian_male2/*',
  'skins/young_african_*/*',
  '-d',
  '.cache',
])
const read = (file) =>
  readFileSync('.cache/' + file, 'utf8')
    .trim()
    .split(/\r?\n/)
function mesh(path, groups) {
  const pos = [],
    uv = [],
    tri = [],
    coords = []
  let group = ''
  for (const line of read(path + '.obj')) {
    const [cmd, ...args] = line.trim().split(/\s+/)
    if (cmd === 'g') group = args[0]
    if (cmd === 'v') pos.push(args.map(Number))
    if (cmd === 'vt') uv.push(args.slice(0, 2).map(Number))
    if (cmd === 'f' && (!groups || groups.includes(group))) {
      for (let j = 2; j < args.length; j++)
        for (const p of [args[0], args[j - 1], args[j]]) {
          const [i, t] = p.split('/').map(Number)
          tri.push(i - 1)
          coords.push(...uv[t - 1])
        }
    }
  }
  return { pos, tri, coords }
}
const skin = mesh('base', ['body']),
  body = mesh('base', ['body', 'helper-l-eye', 'helper-r-eye'])
const used = [...new Set(body.tri)].sort((a, b) => a - b),
  remap = new Map(used.map((id, i) => [id, i]))
const meta = JSON.parse(readFileSync('public/body.json')),
  bin = readFileSync('public/body.bin')
assert.deepEqual(
  new Uint16Array(bin.buffer, bin.byteOffset + meta.triangles.offset, meta.triangles.count),
  Uint16Array.from(body.tri, (i) => remap.get(i)),
)
const uv16 = (arr) => Buffer.from(Uint16Array.from(arr, (x) => Math.round(x * 65535)).buffer)
writeFileSync(out + 'skin.bin', uv16(skin.coords))
function texture(path, name, size, gray = false) {
  execFileSync('convert', [
    '.cache/' + path,
    '-resize',
    size + 'x' + size,
    '-strip',
    ...(gray ? ['-colorspace', 'Gray', '-auto-level', '-colorspace', 'sRGB'] : []),
    '-quality',
    '90',
    out + name + '.webp',
  ])
}
for (const [name, folder, end] of [
  ['female', 'young_asian_female', 'diffuse3.png'],
  ['male', 'young_caucasian_male2', 'diffuse2.png'],
  ['female-dark', 'young_african_female', 'diffuse.png'],
  ['male-dark', 'young_african_male', 'diffuse.png'],
])
  texture('skins/' + folder + '/' + readdirSync('.cache/skins/' + folder).find((f) => f.endsWith(end)), name, 2048)
// Bind auxiliary geometry to the same three moving body vertices used in MakeHuman.
// For omitted helper vertices, carry their rest offset from the nearest retained vertex.
const nearest = new Map()
function anchor(id) {
  if (remap.has(id)) return id
  if (!nearest.has(id)) {
    let best = -1,
      min = Infinity
    for (const i of used) {
      const dist = body.pos[i].reduce((s, x, k) => s + (x - body.pos[id][k]) ** 2, 0)
      if (dist < min) {
        min = dist
        best = i
      }
    }
    nearest.set(id, best)
  }
  return nearest.get(id)
}
for (const name of ['high-poly', 'eyebrow001', 'eyelashes01', 'bob02', 'short01', 'short04', 'ponytail01', 'afro01', 'braid01', 'long01', 'short02']) {
  const hair = !name.startsWith('eye') && name !== 'high-poly'
  const path =
    (hair ? 'hair' : name === 'high-poly' ? 'eyes' : name.startsWith('eyebrow') ? 'eyebrows' : 'eyelashes') + '/' + name + '/'
  const obj = mesh(path + name),
    lines = read(path + name + '.mhclo')
  const rows = lines.filter((x) => /^\s*\d/.test(x)).map((x) => x.trim().split(/\s+/).map(Number))
  assert.equal(rows.length, obj.pos.length)
  const data = [rows.length, obj.tri.length]
  for (const axis of ['x', 'y', 'z']) {
    const [, a, b, d] = lines.find((l) => l.startsWith(axis + '_scale')).split(/\s+/)
    data.push(remap.get(+a), remap.get(+b), +d)
  }
  for (const row of rows) {
    const ids = row.length === 1 ? [row[0], row[0], row[0]] : row.slice(0, 3)
    const weights = row.length === 1 ? [1, 0, 0] : row.slice(3, 6)
    const delta = row.length === 1 ? [0, 0, 0] : row.slice(6, 9)
    ids.forEach((v, i) => delta.forEach((_, k) => (delta[k] += (body.pos[v][k] - body.pos[anchor(v)][k]) * weights[i])))
    data.push(...ids.map((v) => remap.get(anchor(v))), ...weights, ...delta)
  }
  assert(data.every(Number.isFinite))
  writeFileSync(
    out + name + '.bin',
    Buffer.concat([Buffer.from(new Float32Array(data).buffer), Buffer.from(new Uint16Array(obj.tri).buffer), uv16(obj.coords)]),
  )
  const png =
    name === 'high-poly'
      ? 'eyes/materials/brown_eye.png'
      : path +
        read(path + name + '.mhmat')
          .find((l) => l.startsWith('diffuseTexture'))
          .split(/\s+/)[1]
  texture(png, name, hair ? 2048 : 1024, hair)
}
