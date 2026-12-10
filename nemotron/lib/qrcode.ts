// QR codes for stickers, generated with the `qrcode` package (a project
// dependency). This replaces the hand-written encoder in `lib/qrcode.ts`,
// which raised `RangeError: offset is out of bounds` for some inputs
// (e.g. order CB-1001) and crashed the sticker print page.
import QRCode from 'qrcode'

export async function qrSVG(data: string, sizePx = 160): Promise<string> {
  return QRCode.toString(data, { type: 'svg', margin: 1, width: sizePx })
}

export async function qrDataUri(data: string): Promise<string> {
  const svg = await qrSVG(data, 200)
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
}
