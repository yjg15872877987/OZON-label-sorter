import type { ModelStock } from './labelInventory'

export type AllocationBox = {
  boxIndex: number
  fileName: string
}

export type BoxAllocation = {
  id: string
  boxIndex: number
  fileName: string
  modelName: string
  quantity: number
}

export function buildBoxes(boxCountText: string, markPrefix: string): AllocationBox[] {
  const boxCount = Math.max(0, Number.parseInt(boxCountText, 10) || 0)
  const prefix = markPrefix.trim()

  return Array.from({ length: boxCount }, (_, index) => {
    const boxIndex = index + 1

    return {
      boxIndex,
      fileName: `${prefix}${boxIndex}`,
    }
  })
}

export function calculateRemainingByModel(
  models: ModelStock[],
  allocations: BoxAllocation[],
): Map<string, number> {
  const remaining = new Map(models.map((model) => [model.modelName, model.originalCount]))

  allocations.forEach((allocation) => {
    const current = remaining.get(allocation.modelName)
    if (current === undefined) {
      return
    }
    remaining.set(allocation.modelName, Math.max(0, current - allocation.quantity))
  })

  return remaining
}
