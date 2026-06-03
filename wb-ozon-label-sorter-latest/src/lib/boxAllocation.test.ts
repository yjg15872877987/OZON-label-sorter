import { describe, expect, it } from 'vitest'
import { buildBoxes, calculateRemainingByModel } from './boxAllocation'
import type { ModelStock } from './labelInventory'

const models: ModelStock[] = [
  { modelName: '1129白色11CM', originalCount: 4, remainingCount: 4, pdfFileCount: 1, files: [] },
  { modelName: '1129白色12CM', originalCount: 7, remainingCount: 7, pdfFileCount: 1, files: [] },
]

describe('buildBoxes', () => {
  it('creates file names from box mark prefix plus box sequence', () => {
    expect(buildBoxes('3', 'FBO000')).toEqual([
      { boxIndex: 1, fileName: 'FBO0001' },
      { boxIndex: 2, fileName: 'FBO0002' },
      { boxIndex: 3, fileName: 'FBO0003' },
    ])
  })
})

describe('calculateRemainingByModel', () => {
  it('subtracts saved allocations from model original quantities', () => {
    const remaining = calculateRemainingByModel(models, [
      { id: 'a', boxIndex: 1, fileName: 'FBO0001', modelName: '1129白色11CM', quantity: 3 },
      { id: 'b', boxIndex: 2, fileName: 'FBO0002', modelName: '1129白色12CM', quantity: 7 },
    ])

    expect(remaining.get('1129白色11CM')).toBe(1)
    expect(remaining.get('1129白色12CM')).toBe(0)
  })
})
