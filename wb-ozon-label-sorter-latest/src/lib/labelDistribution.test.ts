import { describe, expect, it } from 'vitest'
import { createPageSlicesForAllocations } from './labelDistribution'
import type { BoxAllocation } from './boxAllocation'
import type { ModelStock, ParsedLabelFile } from './labelInventory'

function file(fileName: string, labelCount: number): ParsedLabelFile {
  return {
    id: fileName,
    fileName,
    modelName: '1129白色12CM',
    sequence: '',
    isValid: true,
    sourceType: 'pdf',
    size: 100,
    labelCount,
  }
}

const models: ModelStock[] = [
  {
    modelName: '1129白色12CM',
    originalCount: 7,
    remainingCount: 7,
    pdfFileCount: 2,
    files: [file('1129白色12CM-A.pdf', 4), file('1129白色12CM-B.pdf', 3)],
  },
]

const allocations: BoxAllocation[] = [
  { id: 'one', boxIndex: 1, fileName: 'FBO0001', modelName: '1129白色12CM', quantity: 5 },
  { id: 'two', boxIndex: 2, fileName: 'FBO0002', modelName: '1129白色12CM', quantity: 2 },
]

describe('createPageSlicesForAllocations', () => {
  it('takes partial quantities from the first model PDF pages and continues from the next page', () => {
    const slices = createPageSlicesForAllocations(models, allocations)

    expect(slices).toEqual([
      expect.objectContaining({
        allocationId: 'one',
        fileName: 'FBO0001',
        sourceFileName: '1129白色12CM-A.pdf',
        startPageIndex: 0,
        pageCount: 4,
      }),
      expect.objectContaining({
        allocationId: 'one',
        fileName: 'FBO0001',
        sourceFileName: '1129白色12CM-B.pdf',
        startPageIndex: 0,
        pageCount: 1,
      }),
      expect.objectContaining({
        allocationId: 'two',
        fileName: 'FBO0002',
        sourceFileName: '1129白色12CM-B.pdf',
        startPageIndex: 1,
        pageCount: 2,
      }),
    ])
  })
})
