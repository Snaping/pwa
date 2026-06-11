// 生成 PWA 占位图标（纯 Node，无第三方依赖）：蓝底 + 白色记事本图形。
// 运行：node scripts/generate-icons.mjs
import { writeFileSync, mkdirSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = join(root, 'public')
mkdirSync(outDir, { recursive: true })

const crcTable = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  }
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

function makeIcon(size) {
  const px = Buffer.alloc(size * size * 4)
  const set = (x, y, r, g, b, a = 255) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return
    const i = (y * size + x) * 4
    px[i] = r
    px[i + 1] = g
    px[i + 2] = b
    px[i + 3] = a
  }
  // 背景
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) set(x, y, 0x25, 0x63, 0xeb)
  }
  // 白色记事本
  const m = Math.round(size * 0.24)
  for (let y = m; y < size - m; y++) {
    for (let x = m; x < size - m; x++) set(x, y, 255, 255, 255)
  }
  // 蓝色横线（模拟文字）
  const lx0 = m + Math.round(size * 0.06)
  const lx1 = size - m - Math.round(size * 0.06)
  const lineWidths = [1, 1, 0.62]
  for (let k = 0; k < 3; k++) {
    const ly = m + Math.round(size * 0.11) + k * Math.round(size * 0.13)
    const h = Math.max(2, Math.round(size * 0.035))
    const end = lx0 + Math.round((lx1 - lx0) * lineWidths[k])
    for (let y = ly; y < ly + h; y++) {
      for (let x = lx0; x < end; x++) set(x, y, 0x25, 0x63, 0xeb)
    }
  }

  // 组装 scanlines（每行前置 filter 字节 0）
  const stride = size * 4 + 1
  const raw = Buffer.alloc(stride * size)
  for (let y = 0; y < size; y++) {
    raw[y * stride] = 0
    px.copy(raw, y * stride + 1, y * size * 4, y * size * 4 + size * 4)
  }

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // color type RGBA
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ])
}

const targets = [
  ['pwa-192x192.png', 192],
  ['pwa-512x512.png', 512],
  ['apple-touch-icon.png', 180]
]
for (const [name, size] of targets) {
  writeFileSync(join(outDir, name), makeIcon(size))
  console.log('generated', name, `${size}x${size}`)
}
