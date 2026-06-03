import { PDFDocument } from 'pdf-lib'
import type { BoxAllocation } from './boxAllocation'
import { createPageSlicesForAllocations, type LabelPageSlice } from './labelDistribution'
import type { ModelStock } from './labelInventory'

export type ExportProgress = {
  done: number
  total: number
  currentFileName: string
  currentModelName: string
}

export type DirectoryHandleLike = FileSystemDirectoryHandle & {
  name: string
}

function sanitizeFileName(value: string): string {
  return value.replace(/[<>:"/\\|?*]+/g, '_').trim()
}

function buildOutputFileName(slice: LabelPageSlice): string {
  const start = slice.startPageIndex + 1
  const end = slice.startPageIndex + slice.pageCount
  const suffix = slice.pageCount === 1 ? `p${start}` : `p${start}-${end}`
  return sanitizeFileName(`${slice.fileName}_${slice.modelName}_${suffix}_${slice.sliceIndex}.pdf`)
}

async function buildSliceBlob(slice: LabelPageSlice): Promise<Blob> {
  const sourceBlob = slice.sourceFile.fileRef
  if (!sourceBlob) {
    throw new Error(`缺少源PDF文件：${slice.sourceFile.fileName}`)
  }

  if (slice.startPageIndex === 0 && slice.pageCount === slice.sourceFile.labelCount) {
    return sourceBlob
  }

  const sourcePdf = await PDFDocument.load(await sourceBlob.arrayBuffer(), {
    ignoreEncryption: true,
    updateMetadata: false,
  })
  const outputPdf = await PDFDocument.create()
  const pageIndexes = Array.from(
    { length: slice.pageCount },
    (_, index) => slice.startPageIndex + index,
  )
  const copiedPages = await outputPdf.copyPages(sourcePdf, pageIndexes)
  copiedPages.forEach((page) => outputPdf.addPage(page))
  const outputBytes = await outputPdf.save({ useObjectStreams: false })
  const buffer = new ArrayBuffer(outputBytes.byteLength)
  new Uint8Array(buffer).set(outputBytes)
  return new Blob([buffer], { type: 'application/pdf' })
}

async function writeBlob(directory: FileSystemDirectoryHandle, fileName: string, blob: Blob) {
  const fileHandle = await directory.getFileHandle(fileName, { create: true })
  const writable = await fileHandle.createWritable()
  await writable.write(blob)
  await writable.close()
}

export async function exportAllocatedLabels(options: {
  rootDirectory: DirectoryHandleLike
  mainFolderName: string
  models: ModelStock[]
  allocations: BoxAllocation[]
  onProgress?: (progress: ExportProgress) => void
}) {
  const mainDirectory = await options.rootDirectory.getDirectoryHandle(
    sanitizeFileName(options.mainFolderName || '诚实标签分标结果'),
    { create: true },
  )
  const slices = createPageSlicesForAllocations(options.models, options.allocations)

  for (let index = 0; index < slices.length; index += 1) {
    const slice = slices[index]
    const boxDirectory = await mainDirectory.getDirectoryHandle(sanitizeFileName(slice.fileName), {
      create: true,
    })
    const outputFileName = buildOutputFileName(slice)
    const blob = await buildSliceBlob(slice)
    await writeBlob(boxDirectory, outputFileName, blob)
    options.onProgress?.({
      done: index + 1,
      total: slices.length,
      currentFileName: outputFileName,
      currentModelName: slice.modelName,
    })
  }

  return {
    totalFiles: slices.length,
    mainFolderName: options.mainFolderName,
  }
}
