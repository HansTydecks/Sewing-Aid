import { readFileSync } from 'node:fs'
import { decodeBody } from '../src/body/mesh'

export function bodyData() {
  const b = readFileSync('public/body.bin')
  return decodeBody(JSON.parse(readFileSync('public/body.json', 'utf8')), b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer)
}
