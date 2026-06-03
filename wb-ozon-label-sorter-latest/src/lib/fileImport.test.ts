import { PDFDocument } from 'pdf-lib'
import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import { collectSourceFilesFromInput } from './fileImport'

async function createPdfFile(name: string, pages: number): Promise<File> {
  const pdf = await PDFDocument.create()
  for (let index = 0; index < pages; index += 1) {
    pdf.addPage()
  }
  const bytes = await pdf.save()
  const buffer = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(buffer).set(bytes)
  return new File([buffer], name, { type: 'application/pdf' })
}

describe('collectSourceFilesFromInput', () => {
  it('collects direct pdf files and records their page count as label quantity', async () => {
    const pdf = await createPdfFile('1129白色11CM-3.pdf', 4)

    const result = await collectSourceFilesFromInput([pdf])

    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({
      fileName: '1129白色11CM-3.pdf',
      sourceType: 'pdf',
      labelCount: 4,
    })
    expect(result[0].fileRef).toBe(pdf)
  })

  it('collects pdf entries from zip files and skips non-pdf entries', async () => {
    const firstPdf = await createPdfFile('unused-1.pdf', 2)
    const secondPdf = await createPdfFile('unused-2.pdf', 3)
    const zip = new JSZip()
    zip.file('WB本土Mgbb诚实标签-1.22/Z162红色11CM.pdf', await firstPdf.arrayBuffer())
    zip.file('WB本土Mgbb诚实标签-1.22/readme.txt', 'ignore me')
    zip.file('1412-1黑色13CM-16.pdf', await secondPdf.arrayBuffer())
    const zipBlob = await zip.generateAsync({ type: 'blob' })
    const zipFile = new File([zipBlob], 'WB本土Mgbb诚实标签-1.22.zip', {
      type: 'application/zip',
    })

    const result = await collectSourceFilesFromInput([zipFile])

    expect(result).toHaveLength(2)
    expect(result.map((file) => file.fileName)).toEqual([
      'Z162红色11CM.pdf',
      '1412-1黑色13CM-16.pdf',
    ])
    expect(result.map((file) => file.labelCount)).toEqual([2, 3])
    expect(result.every((file) => file.sourceType === 'zip')).toBe(true)
    expect(result.every((file) => file.sourceZipName === zipFile.name)).toBe(true)
  })
})
