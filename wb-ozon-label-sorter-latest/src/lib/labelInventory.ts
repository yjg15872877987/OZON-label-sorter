export type SourceLabelFile = {
  fileName: string
  sourceType: 'pdf' | 'zip'
  sourceZipName?: string
  size: number
  labelCount: number
  fileRef?: File | Blob
}

export type ParsedLabelName = {
  fileName: string
  modelName: string
  sequence: string
  isValid: boolean
  error?: string
}

export type ParsedLabelFile = SourceLabelFile &
  ParsedLabelName & {
    id: string
  }

export type ModelStock = {
  modelName: string
  pdfFileCount: number
  originalCount: number
  remainingCount: number
  files: ParsedLabelFile[]
}

export type InventorySummary = {
  totalLabelCount: number
  totalPdfFileCount: number
  totalPdfCount: number
  modelCount: number
  models: ModelStock[]
  invalidFiles: ParsedLabelFile[]
}

const pdfExtensionPattern = /\.pdf$/i

export function parseLabelFileName(fileName: string): ParsedLabelName {
  const baseName = fileName.replace(pdfExtensionPattern, '').trim()
  const lastDashIndex = baseName.lastIndexOf('-')

  if (!baseName) {
    return {
      fileName,
      modelName: '',
      sequence: '',
      isValid: false,
      error: '文件名为空',
    }
  }

  if (lastDashIndex <= 0 || lastDashIndex === baseName.length - 1) {
    return {
      fileName,
      modelName: baseName,
      sequence: '',
      isValid: true,
    }
  }

  const modelName = baseName.slice(0, lastDashIndex).trim()
  const sequence = baseName.slice(lastDashIndex + 1).trim()

  if (!/^\d+$/.test(sequence)) {
    return {
      fileName,
      modelName: baseName,
      sequence: '',
      isValid: true,
    }
  }

  return {
    fileName,
    modelName,
    sequence,
    isValid: Boolean(modelName && sequence),
  }
}

export function aggregateLabelFiles(files: SourceLabelFile[]): InventorySummary {
  const modelMap = new Map<string, ModelStock>()
  const invalidFiles: ParsedLabelFile[] = []
  let totalPdfFileCount = 0
  let totalLabelCount = 0

  files.forEach((file, index) => {
    if (!pdfExtensionPattern.test(file.fileName)) {
      return
    }

    totalPdfFileCount += 1
    totalLabelCount += file.labelCount
    const parsedName = parseLabelFileName(file.fileName)
    const parsedFile: ParsedLabelFile = {
      ...file,
      ...parsedName,
      id: `${file.sourceType}:${file.sourceZipName ?? 'direct'}:${index}:${file.fileName}`,
    }

    if (!parsedFile.isValid) {
      invalidFiles.push(parsedFile)
      return
    }

    const existing = modelMap.get(parsedFile.modelName)
    if (existing) {
      existing.files.push(parsedFile)
      existing.pdfFileCount += 1
      existing.originalCount += parsedFile.labelCount
      existing.remainingCount += parsedFile.labelCount
      return
    }

    modelMap.set(parsedFile.modelName, {
      modelName: parsedFile.modelName,
      pdfFileCount: 1,
      originalCount: parsedFile.labelCount,
      remainingCount: parsedFile.labelCount,
      files: [parsedFile],
    })
  })

  const models = Array.from(modelMap.values()).sort((left, right) =>
    left.modelName.localeCompare(right.modelName, 'zh-Hans-CN', { numeric: true }),
  )

  return {
    totalLabelCount,
    totalPdfFileCount,
    totalPdfCount: totalLabelCount,
    modelCount: models.length,
    models,
    invalidFiles,
  }
}
