import { PDFDocument } from 'pdf-lib'
import JSZip from 'jszip'
import type { SourceLabelFile } from './labelInventory'

const pdfExtensionPattern = /\.pdf$/i
const zipExtensionPattern = /\.zip$/i

function getBaseFileName(path: string): string {
  return path.split('/').filter(Boolean).at(-1) ?? path
}

async function countPdfPages(bytes: ArrayBuffer): Promise<number> {
  try {
    const pdf = await PDFDocument.load(bytes, {
      ignoreEncryption: true,
      updateMetadata: false,
    })
    return Math.max(pdf.getPageCount(), 1)
  } catch {
    return 1
  }
}

async function collectPdfEntriesFromZip(file: File): Promise<SourceLabelFile[]> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer())
  const entries = Object.values(zip.files).filter(
    (entry) => !entry.dir && pdfExtensionPattern.test(entry.name),
  )

  return Promise.all(
    entries.map(async (entry) => {
      const blob = await entry.async('blob')
      const bytes = await blob.arrayBuffer()

      return {
        fileName: getBaseFileName(entry.name),
        sourceType: 'zip',
        sourceZipName: file.name,
        size: blob.size,
        labelCount: await countPdfPages(bytes),
        fileRef: blob,
      }
    }),
  )
}

export async function collectSourceFilesFromInput(files: File[]): Promise<SourceLabelFile[]> {
  const collected: SourceLabelFile[] = []

  for (const file of files) {
    if (pdfExtensionPattern.test(file.name)) {
      collected.push({
        fileName: file.name,
        sourceType: 'pdf',
        size: file.size,
        labelCount: await countPdfPages(await file.arrayBuffer()),
        fileRef: file,
      })
      continue
    }

    if (zipExtensionPattern.test(file.name)) {
      collected.push(...(await collectPdfEntriesFromZip(file)))
    }
  }

  return collected
}
