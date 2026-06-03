import type { BoxAllocation } from './boxAllocation'
import type { ModelStock, ParsedLabelFile } from './labelInventory'

export type LabelPageSlice = {
  allocationId: string
  boxIndex: number
  fileName: string
  modelName: string
  sourceFile: ParsedLabelFile
  sourceFileName: string
  startPageIndex: number
  pageCount: number
  sliceIndex: number
}

export function createPageSlicesForAllocations(
  models: ModelStock[],
  allocations: BoxAllocation[],
): LabelPageSlice[] {
  const modelByName = new Map(models.map((model) => [model.modelName, model]))
  const consumedByModel = new Map<string, number>()
  const slices: LabelPageSlice[] = []

  allocations.forEach((allocation) => {
    const model = modelByName.get(allocation.modelName)
    if (!model) {
      return
    }

    let modelOffset = consumedByModel.get(allocation.modelName) ?? 0
    let remainingQuantity = allocation.quantity
    let passedPages = 0
    let sliceIndex = 1

    for (const sourceFile of model.files) {
      const fileStart = passedPages
      const fileEnd = passedPages + sourceFile.labelCount
      passedPages = fileEnd

      if (modelOffset >= fileEnd) {
        continue
      }

      const startPageIndex = Math.max(modelOffset - fileStart, 0)
      const availableInFile = sourceFile.labelCount - startPageIndex
      const pageCount = Math.min(availableInFile, remainingQuantity)

      if (pageCount > 0) {
        slices.push({
          allocationId: allocation.id,
          boxIndex: allocation.boxIndex,
          fileName: allocation.fileName,
          modelName: allocation.modelName,
          sourceFile,
          sourceFileName: sourceFile.fileName,
          startPageIndex,
          pageCount,
          sliceIndex,
        })
        sliceIndex += 1
        remainingQuantity -= pageCount
        modelOffset += pageCount
      }

      if (remainingQuantity <= 0) {
        break
      }
    }

    consumedByModel.set(allocation.modelName, modelOffset)
  })

  return slices
}
