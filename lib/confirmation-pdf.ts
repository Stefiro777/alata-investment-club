/** The letter as a one-page A4 PDF, with the site's fonts embedded. */
import fs from 'node:fs'
import path from 'node:path'
import { PDFDocument, rgb, type PDFFont, type PDFPage } from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'
import { orgInfo } from './org-info.ts'
import type { letterText } from './confirmation-letter.ts'

const W = 595.28, H = 841.89, MARGIN = 68
const WIDTH = W - MARGIN * 2
const GREEN = rgb(0x1a / 255, 0x4a / 255, 0x3a / 255)
const INK = rgb(0.1, 0.1, 0.1)
const MUTED = rgb(0.38, 0.38, 0.36)
const FOOTER_TOP = 92
const SLOGAN = 'You give the ambition, we give the wings'

// Read at run time; next.config.ts lists these files for the route (outputFileTracingIncludes).
const asset = (...p: string[]) => fs.readFileSync(path.join(/*turbopackIgnore: true*/ process.cwd(), ...p))

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = []
  let line = ''
  for (let word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word
    if (font.widthOfTextAtSize(next, size) <= width) { line = next; continue }
    if (line) lines.push(line)
    // A single word wider than the line is cut into pieces.
    while (font.widthOfTextAtSize(word, size) > width) {
      let n = word.length - 1
      while (font.widthOfTextAtSize(word.slice(0, n), size) > width) n--
      lines.push(word.slice(0, n))
      word = word.slice(n)
    }
    line = word
  }
  if (line) lines.push(line)
  return lines
}

type Fonts = { title: PDFFont; regular: PDFFont; bold: PDFFont }

/** Draws the body from the top; returns the lowest point reached. */
function drawBody(page: PDFPage | null, f: Fonts, t: ReturnType<typeof letterText>, size: number): number {
  const lead = size * 1.55
  let y = H - 168
  const block = (text: string, font: PDFFont, s: number, leading: number, color = INK) => {
    for (const line of wrap(text, font, s, WIDTH)) {
      page?.drawText(line, { x: MARGIN, y, size: s, font, color })
      y -= leading
    }
  }
  block(t.date, f.regular, size, lead)
  y -= lead
  block(t.addressee[0], f.bold, size, lead)
  block(t.addressee[1], f.regular, size, lead)
  y -= lead * 1.3
  block(t.subject, f.title, 19, 23, GREEN)
  y -= lead * 0.6
  block(t.salutation, f.regular, size, lead)
  for (const p of t.paragraphs) { y -= lead * 0.55; block(p, f.regular, size, lead) }
  y -= lead * 0.9
  block(t.closing, f.regular, size, lead)
  y -= lead * 1.8 // room for a signature
  block(t.signature[0], f.bold, size, lead)
  block(t.signature[1], f.regular, size, lead)
  block(t.signature[2], f.regular, size, lead, GREEN)
  return y
}

export async function buildConfirmationPdf(text: ReturnType<typeof letterText>): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.registerFontkit(fontkit)
  // Whole fonts, not subsets: fontkit's subsetting can drop glyphs. No ligatures or
  // contextual forms: pdf-lib gives those glyphs the wrong width ("Conf irmation").
  const embed = (file: string) => doc.embedFont(asset('assets', 'fonts', file), { features: { liga: false, dlig: false, clig: false, calt: false } })
  const fonts: Fonts = {
    title: await embed('CormorantGaramond-SemiBold.ttf'),
    regular: await embed('Inter-Regular.ttf'),
    bold: await embed('Inter-SemiBold.ttf'),
  }
  doc.setTitle(text.subject.replace('Subject: ', ''))
  doc.setAuthor(orgInfo.legalName)
  const page = doc.addPage([W, H])

  const logo = await doc.embedPng(asset('public', 'redesign', 'logo-dark.png'))
  const logoWidth = 108
  const logoHeight = (logo.height / logo.width) * logoWidth
  page.drawImage(logo, { x: MARGIN, y: H - 56 - logoHeight, width: logoWidth, height: logoHeight })

  const head = [orgInfo.legalName, `C.F. ${orgInfo.taxCode}`, orgInfo.registeredOffice, orgInfo.website, orgInfo.pec]
  head.forEach((line, i) => {
    const font = i === 0 ? fonts.bold : fonts.regular
    page.drawText(line, { x: W - MARGIN - font.widthOfTextAtSize(line, 8), y: H - 63 - i * 12, size: 8, font, color: i === 0 ? GREEN : MUTED })
  })
  page.drawLine({ start: { x: MARGIN, y: H - 134 }, end: { x: W - MARGIN, y: H - 134 }, thickness: 0.7, color: GREEN })

  // Long names and programmes: smaller text rather than a second page.
  const size = [10.5, 10, 9.5, 9, 8.5].find(s => drawBody(null, fonts, text, s) >= FOOTER_TOP)
  if (!size) throw new Error('The letter does not fit on one page')
  drawBody(page, fonts, text, size)

  page.drawLine({ start: { x: MARGIN, y: 74 }, end: { x: W - MARGIN, y: 74 }, thickness: 0.7, color: GREEN })
  page.drawText(SLOGAN, { x: (W - fonts.title.widthOfTextAtSize(SLOGAN, 14)) / 2, y: 52, size: 14, font: fonts.title, color: GREEN })

  return doc.save()
}
