import { describe, expect, it } from 'vitest'
import { aggregateLabelFiles, parseLabelFileName } from './labelInventory'

describe('parseLabelFileName', () => {
  it('uses the text before the last dash as the model name when a sequence exists', () => {
    expect(parseLabelFileName('1129白色11CM-3.pdf')).toEqual({
      fileName: '1129白色11CM-3.pdf',
      modelName: '1129白色11CM',
      sequence: '3',
      isValid: true,
    })
  })

  it('keeps dashes that are part of the style number', () => {
    expect(parseLabelFileName('1412-1黑色13CM-16.pdf')).toMatchObject({
      modelName: '1412-1黑色13CM',
      sequence: '16',
      isValid: true,
    })
  })

  it('treats a pdf without trailing sequence as one model file', () => {
    expect(parseLabelFileName('Z162红色11CM.pdf')).toMatchObject({
      fileName: 'Z162红色11CM.pdf',
      modelName: 'Z162红色11CM',
      sequence: '',
      isValid: true,
    })
  })
})

describe('aggregateLabelFiles', () => {
  it('groups pdf files by model and sums label page quantities per model', () => {
    const result = aggregateLabelFiles([
      { fileName: '1129白色11CM-3.pdf', sourceType: 'pdf', size: 10, labelCount: 2 },
      { fileName: '1129白色11CM-4.pdf', sourceType: 'zip', sourceZipName: 'labels.zip', size: 11, labelCount: 3 },
      { fileName: '1412-1黑色13CM.pdf', sourceType: 'pdf', size: 12, labelCount: 5 },
      { fileName: 'readme.txt', sourceType: 'zip', sourceZipName: 'labels.zip', size: 1, labelCount: 1 },
    ])

    expect(result.totalPdfFileCount).toBe(3)
    expect(result.totalLabelCount).toBe(10)
    expect(result.modelCount).toBe(2)
    expect(result.models).toEqual([
      expect.objectContaining({
        modelName: '1129白色11CM',
        pdfFileCount: 2,
        originalCount: 5,
        remainingCount: 5,
      }),
      expect.objectContaining({
        modelName: '1412-1黑色13CM',
        pdfFileCount: 1,
        originalCount: 5,
        remainingCount: 5,
      }),
    ])
  })
})
