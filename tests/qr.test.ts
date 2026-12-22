import jsQR from 'jsqr'
import { expect, test } from 'vitest'
import { qrSvg } from '../src/qr'

// pinta o SVG em pixels e lê com um leitor de QR independente
function scan(svg: string) {
  const size = Number(svg.match(/viewBox="0 0 (\d+)/)![1])
  const px = new Uint8ClampedArray(size * size * 4).fill(255)
  for (const [, x, y] of svg.matchAll(/M(\d+),(\d+)l4,0/g))
    for (let i = 0; i < 16; i++) px.fill(0, ((+y + (i >> 2)) * size + +x + (i & 3)) * 4, ((+y + (i >> 2)) * size + +x + (i & 3)) * 4 + 3)
  return jsQR(px, size, size)?.data
}

test('cada QR Code lê o endereço da própria mesa', () => {
  for (const code of ['0123456789abcdef0123', 'fedcba98765432100fed']) {
    const url = `https://meucardapio.netlify.app/m/${code}`
    expect(scan(qrSvg(url))).toBe(url)
  }
})
