import { NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth'
import { parseUploadedFile } from '@/lib/upload'

export async function POST(req: Request) {
  const user = await requireRole(['customer'])
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let buffer: Buffer | null = null
  let fileName = ''
  let text = ''
  const contentType = req.headers.get('content-type') || ''

  if (contentType.includes('multipart/form-data')) {
    const form = await req.formData()
    const file = form.get('file') as File | null
    if (!file) return NextResponse.json({ error: 'No file uploaded' }, { status: 400 })
    fileName = file.name
    buffer = Buffer.from(await file.arrayBuffer())
    if (/\.csv$/i.test(fileName)) {
      text = buffer.toString('utf8')
      buffer = null
    }
  } else {
    text = await req.text()
  }

  const rows = parseUploadedFile(buffer, fileName, text)
  return NextResponse.json({ rows })
}
