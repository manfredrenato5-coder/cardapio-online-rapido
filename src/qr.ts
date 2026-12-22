import qrcode from 'qrcode-generator'

/** SVG do QR Code, com a margem branca de 4 quadrados que a norma pede para a câmera ler bem. */
export function qrSvg(text: string): string {
  const q = qrcode(0, 'M')
  q.addData(text); q.make()
  return q.createSvgTag({ cellSize: 4, margin: 16, scalable: true })
}
