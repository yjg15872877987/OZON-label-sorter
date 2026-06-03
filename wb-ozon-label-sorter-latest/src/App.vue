<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { buildBoxes, calculateRemainingByModel, type BoxAllocation } from './lib/boxAllocation'
import { exportAllocatedLabels, type DirectoryHandleLike, type ExportProgress } from './lib/fileSystemExport'
import { collectSourceFilesFromInput } from './lib/fileImport'
import { aggregateLabelFiles, type InventorySummary, type ModelStock, type SourceLabelFile } from './lib/labelInventory'

type ModelRow = ModelStock & {
  availableCount: number
}

const config = reactive({
  mainFolderName: 'WB本土Mgbb诚实标签-1.22',
  boxNo: '1',
  markNo: 'FBO000',
  targetDirectoryName: '未选择，分标前需授权目标目录',
})

const sourceFiles = ref<SourceLabelFile[]>([])
const inventory = ref<InventorySummary | null>(null)
const isImporting = ref(false)
const importMessage = ref('等待导入PDF或ZIP文件')
const showConfirmDialog = ref(false)
const selectedDirectory = ref<DirectoryHandleLike | null>(null)
const selectedModelNames = ref<string[]>([])
const allocationQuantities = reactive<Record<string, number>>({})
const allocations = ref<BoxAllocation[]>([])
const activeBoxIndex = ref(1)
const isExporting = ref(false)
const exportMessage = ref('请先选择目标目录并保存分箱清单')
const exportProgress = ref<ExportProgress | null>(null)

const hasInventory = computed(() => Boolean(inventory.value && inventory.value.totalPdfFileCount > 0))
const invalidCount = computed(() => inventory.value?.invalidFiles.length ?? 0)
const models = computed(() => inventory.value?.models ?? [])
const boxes = computed(() => buildBoxes(config.boxNo, config.markNo))
const activeBox = computed(() => boxes.value.find((box) => box.boxIndex === activeBoxIndex.value) ?? boxes.value[0])
const remainingByModel = computed(() => calculateRemainingByModel(models.value, allocations.value))
const availableModels = computed<ModelRow[]>(() =>
  models.value
    .map((model) => ({
      ...model,
      availableCount: remainingByModel.value.get(model.modelName) ?? model.originalCount,
    }))
    .filter((model) => model.availableCount > 0),
)
const selectedModels = computed(() =>
  selectedModelNames.value
    .map((modelName) => availableModels.value.find((model) => model.modelName === modelName))
    .filter((model): model is ModelRow => Boolean(model)),
)
const currentBoxAllocations = computed(() =>
  allocations.value.filter((allocation) => allocation.boxIndex === activeBox.value?.boxIndex),
)

watch(boxes, (nextBoxes) => {
  if (nextBoxes.length === 0) {
    activeBoxIndex.value = 1
    return
  }

  if (!nextBoxes.some((box) => box.boxIndex === activeBoxIndex.value)) {
    activeBoxIndex.value = nextBoxes[0].boxIndex
  }
})

watch(availableModels, (nextModels) => {
  const availableNames = new Set(nextModels.map((model) => model.modelName))
  selectedModelNames.value = selectedModelNames.value.filter((modelName) => availableNames.has(modelName))
})

function getAllocationQuantity(model: ModelRow): number {
  return allocationQuantities[model.modelName] ?? model.availableCount
}

function setAllocationQuantity(model: ModelRow, event: Event) {
  const input = event.target as HTMLInputElement
  const nextValue = Number.parseInt(input.value, 10) || 0
  allocationQuantities[model.modelName] = Math.min(Math.max(nextValue, 1), model.availableCount)
}

async function importFiles(files: File[]) {
  if (files.length === 0) {
    return
  }

  isImporting.value = true
  importMessage.value = '正在读取文件名、ZIP内PDF条目和PDF页数'

  try {
    const collected = await collectSourceFilesFromInput(files)
    sourceFiles.value = collected
    inventory.value = aggregateLabelFiles(collected)
    selectedModelNames.value = []
    allocations.value = []
    Object.keys(allocationQuantities).forEach((key) => delete allocationQuantities[key])
    importMessage.value = `已导入${inventory.value.totalPdfFileCount}个PDF文件，识别${inventory.value.totalLabelCount}张诚实标签`
    showConfirmDialog.value = true
  } catch (error) {
    importMessage.value = error instanceof Error ? error.message : '导入失败，请检查文件'
  } finally {
    isImporting.value = false
  }
}

async function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  await importFiles(Array.from(input.files ?? []))
  input.value = ''
}

async function handleDrop(event: DragEvent) {
  await importFiles(Array.from(event.dataTransfer?.files ?? []))
}

async function chooseTargetDirectory() {
  const pickerWindow = window as typeof window & {
    showDirectoryPicker?: () => Promise<DirectoryHandleLike>
  }

  if (!pickerWindow.showDirectoryPicker) {
    config.targetDirectoryName = '当前浏览器不支持目录授权，请使用Chrome'
    return
  }

  selectedDirectory.value = await pickerWindow.showDirectoryPicker()
  config.targetDirectoryName = selectedDirectory.value.name
}

function clearImportData() {
  sourceFiles.value = []
  inventory.value = null
  selectedModelNames.value = []
  allocations.value = []
  Object.keys(allocationQuantities).forEach((key) => delete allocationQuantities[key])
  showConfirmDialog.value = false
  importMessage.value = '已清空当前导入数据，可以重新选择PDF或ZIP'
}

function saveSelectedModelsToBox() {
  if (!activeBox.value) {
    return
  }

  const nextAllocations = selectedModels.value.map((model) => {
    const quantity = Math.min(getAllocationQuantity(model), model.availableCount)

    return {
      id: `${Date.now()}:${activeBox.value.fileName}:${model.modelName}`,
      boxIndex: activeBox.value.boxIndex,
      fileName: activeBox.value.fileName,
      modelName: model.modelName,
      quantity,
    }
  })

  allocations.value = [...allocations.value, ...nextAllocations]
  selectedModelNames.value = []
  nextAllocations.forEach((allocation) => delete allocationQuantities[allocation.modelName])
}

function removeAllocation(id: string) {
  allocations.value = allocations.value.filter((allocation) => allocation.id !== id)
}

function clearCurrentBox() {
  if (!activeBox.value) {
    return
  }
  allocations.value = allocations.value.filter((allocation) => allocation.boxIndex !== activeBox.value.boxIndex)
}

async function startExport() {
  if (!selectedDirectory.value) {
    exportMessage.value = '请先点击“自定义存放路径”选择目标目录'
    return
  }

  if (allocations.value.length === 0) {
    exportMessage.value = '请先保存至少一个型号到箱子'
    return
  }

  isExporting.value = true
  exportProgress.value = { done: 0, total: 0, currentFileName: '', currentModelName: '' }
  exportMessage.value = '正在开始分标，请不要关闭页面'

  try {
    const result = await exportAllocatedLabels({
      rootDirectory: selectedDirectory.value,
      mainFolderName: config.mainFolderName,
      models: models.value,
      allocations: allocations.value,
      onProgress: (progress) => {
        exportProgress.value = progress
        exportMessage.value = `已处理 ${progress.done}/${progress.total}：${progress.currentModelName} / ${progress.currentFileName}`
      },
    })
    exportMessage.value = `分标完成：已生成 ${result.totalFiles} 个PDF文件，存放在 ${config.mainFolderName} 文件夹内`
  } catch (error) {
    exportMessage.value = error instanceof Error ? error.message : '分标失败，请检查目录授权和源PDF文件'
  } finally {
    isExporting.value = false
  }
}

function closeConfirmDialog() {
  showConfirmDialog.value = false
}
</script>

<template>
  <main class="min-h-screen bg-slate-50 text-slate-900">
    <section class="border-b border-slate-200 bg-white">
      <div class="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-6">
        <div class="flex flex-col gap-2">
          <p class="text-sm font-semibold text-blue-700">WB/Ozon 诚实标签分标器</p>
          <h1 class="text-3xl font-bold">WB/Ozon 诚实标签分标器</h1>
          <p class="max-w-4xl text-sm text-slate-600">
            当前版本只读取文件名、ZIP条目和PDF页数用于统计，不渲染、不压缩、不重写PDF，后续分标只做原文件物理复制归类。
          </p>
        </div>

        <div class="grid gap-3 lg:grid-cols-[1fr_220px_220px_auto]">
          <label class="field-label">
            主文件夹名称
            <input v-model="config.mainFolderName" class="field-input" type="text" />
          </label>
          <label class="field-label">
            箱数
            <input v-model="config.boxNo" class="field-input" min="1" placeholder="如8" type="number" />
          </label>
          <label class="field-label">
            箱唛顺序号
            <input v-model="config.markNo" class="field-input" placeholder="如FBO000" type="text" />
          </label>
          <button class="self-end rounded-md bg-slate-900 px-4 py-3 text-sm font-semibold text-white" type="button" @click="chooseTargetDirectory">
            自定义存放路径
          </button>
        </div>

        <div class="rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
          目标根目录：{{ config.targetDirectoryName }}
        </div>
      </div>
    </section>

    <section class="mx-auto grid max-w-7xl gap-5 px-5 py-6 xl:grid-cols-[360px_1fr_380px]">
      <aside class="flex flex-col gap-5">
        <div
          class="rounded-md border-2 border-dashed border-blue-200 bg-white p-5"
          @dragover.prevent
          @drop.prevent="handleDrop"
        >
          <h2 class="text-xl font-bold">导入PDF或ZIP</h2>
          <p class="mt-2 text-sm text-slate-600">支持批量PDF和ZIP压缩包，ZIP源文件不会被解压改写。</p>
          <label class="mt-4 flex cursor-pointer items-center justify-center rounded-md bg-blue-700 px-4 py-3 text-sm font-semibold text-white">
            选择文件
            <input class="sr-only" type="file" multiple accept=".pdf,.zip,application/pdf,application/zip" @change="handleFileChange" />
          </label>
          <button
            class="mt-3 w-full rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
            type="button"
            :disabled="!hasInventory && sourceFiles.length === 0"
            @click="clearImportData"
          >
            删除当前导入
          </button>
          <p class="mt-3 text-sm text-slate-700">{{ importMessage }}</p>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div class="metric-card border-emerald-200 bg-emerald-50">
            <span>诚实标签张数</span>
            <strong>{{ inventory?.totalLabelCount ?? 0 }}</strong>
          </div>
          <div class="metric-card border-blue-200 bg-blue-50">
            <span>PDF文件数</span>
            <strong>{{ inventory?.totalPdfFileCount ?? 0 }}</strong>
          </div>
          <div class="metric-card border-sky-200 bg-sky-50">
            <span>型号数量</span>
            <strong>{{ inventory?.modelCount ?? 0 }}</strong>
          </div>
          <div class="metric-card border-rose-200 bg-rose-50">
            <span>异常命名</span>
            <strong>{{ invalidCount }}</strong>
          </div>
        </div>

        <div class="rounded-md border border-slate-200 bg-white p-4">
          <h2 class="text-lg font-bold">PDF安全红线</h2>
          <p class="mt-2 text-sm leading-6 text-slate-600">
            当前只读取PDF页数做数量统计，不渲染二维码、不编辑文字、不压缩、不合并、不拆页，不会保存修改后的PDF。
          </p>
        </div>
      </aside>

      <section class="rounded-md border border-slate-200 bg-white">
        <div class="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 class="text-xl font-bold">型号库存统计</h2>
            <p class="text-sm text-slate-600">只显示还有可分配数量的型号，右侧删除分配后会自动恢复显示。</p>
          </div>
          <span v-if="isImporting" class="rounded-md bg-blue-50 px-3 py-1 text-sm font-semibold text-blue-700">读取中</span>
        </div>

        <div v-if="hasInventory" class="overflow-auto">
          <table class="min-w-full text-left text-sm">
            <thead class="bg-slate-100 text-slate-600">
              <tr>
                <th class="table-cell">选择</th>
                <th class="table-cell">型号名称</th>
                <th class="table-cell">可分配数量</th>
                <th class="table-cell">本次分配</th>
                <th class="table-cell">PDF文件数</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="model in availableModels" :key="model.modelName" class="border-t border-slate-100">
                <td class="table-cell">
                  <input v-model="selectedModelNames" class="h-4 w-4 accent-blue-700" type="checkbox" :value="model.modelName" />
                </td>
                <td class="table-cell font-semibold text-slate-900">{{ model.modelName }}</td>
                <td class="table-cell">
                  <span class="rounded-md bg-emerald-50 px-2 py-1 font-semibold text-emerald-700">{{ model.availableCount }}</span>
                </td>
                <td class="table-cell">
                  <input
                    class="w-24 rounded-md border border-slate-200 px-2 py-1.5"
                    min="1"
                    type="number"
                    :max="model.availableCount"
                    :value="getAllocationQuantity(model)"
                    @input="setAllocationQuantity(model, $event)"
                  />
                </td>
                <td class="table-cell">{{ model.pdfFileCount }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-else class="flex min-h-80 items-center justify-center px-5 py-16 text-center text-slate-500">
          选择PDF或ZIP后，这里会显示每个型号名称、可分配数量、本次分配数量和PDF文件数。
        </div>
      </section>

      <aside class="rounded-md border border-slate-200 bg-white">
        <div class="border-b border-slate-200 px-5 py-4">
          <h2 class="text-xl font-bold">分箱已选清单</h2>
          <p class="text-sm text-slate-600">先选箱子，再勾选型号并输入数量保存到当前箱。</p>
        </div>

        <div class="space-y-4 px-5 py-4">
          <div>
            <div class="mb-2 flex items-center justify-between">
              <h3 class="text-sm font-bold text-slate-700">箱数和文件名称</h3>
              <span class="text-xs text-slate-500">共 {{ boxes.length }} 箱</span>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <button
                v-for="box in boxes"
                :key="box.boxIndex"
                class="rounded-md border px-3 py-2 text-left text-sm"
                :class="box.boxIndex === activeBoxIndex ? 'border-blue-700 bg-blue-50 text-blue-800' : 'border-slate-200 bg-white text-slate-700'"
                type="button"
                @click="activeBoxIndex = box.boxIndex"
              >
                <strong>第{{ box.boxIndex }}箱</strong>
                <span class="block text-xs">{{ box.fileName }}</span>
              </button>
            </div>
          </div>

          <div class="rounded-md bg-slate-50 p-3 text-sm text-slate-700">
            当前箱：<strong>第{{ activeBox?.boxIndex ?? 1 }}箱</strong>，文件名称：<strong>{{ activeBox?.fileName ?? '未生成' }}</strong>
          </div>

          <div class="flex gap-2">
            <button
              class="flex-1 rounded-md bg-blue-700 px-4 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
              type="button"
              :disabled="selectedModels.length === 0 || !activeBox"
              @click="saveSelectedModelsToBox"
            >
              保存到当前箱
            </button>
            <button
              class="rounded-md border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
              type="button"
              :disabled="currentBoxAllocations.length === 0"
              @click="clearCurrentBox"
            >
              清空本箱
            </button>
          </div>

          <div v-if="selectedModels.length > 0" class="rounded-md bg-blue-50 p-3 text-sm text-blue-900">
            当前勾选 {{ selectedModels.length }} 个型号，本次将分配
            {{ selectedModels.reduce((sum, model) => sum + getAllocationQuantity(model), 0) }} 张标签。
          </div>

          <div v-if="currentBoxAllocations.length === 0" class="rounded-md border border-dashed border-slate-200 px-4 py-10 text-center text-sm text-slate-500">
            当前箱暂无分配
          </div>

          <div v-else class="flex flex-col gap-3">
            <article v-for="allocation in currentBoxAllocations" :key="allocation.id" class="rounded-md border border-slate-200 p-3">
              <div class="flex items-start justify-between gap-3">
                <div>
                  <h3 class="font-semibold text-slate-900">{{ allocation.modelName }}</h3>
                  <p class="mt-1 text-sm text-slate-600">
                    {{ allocation.fileName }}，分配数量：{{ allocation.quantity }}
                  </p>
                </div>
                <button class="rounded-md bg-rose-50 px-3 py-1.5 text-sm font-semibold text-rose-700" type="button" @click="removeAllocation(allocation.id)">
                  删除
                </button>
              </div>
            </article>
          </div>

          <div class="rounded-md border border-slate-200 bg-slate-50 p-4">
            <button
              class="w-full rounded-md bg-emerald-600 px-4 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
              type="button"
              :disabled="allocations.length === 0 || isExporting"
              @click="startExport"
            >
              {{ isExporting ? '正在分标' : '开始分标' }}
            </button>
            <div v-if="exportProgress && exportProgress.total > 0" class="mt-3 h-2 overflow-hidden rounded-full bg-slate-200">
              <div
                class="h-full rounded-full bg-emerald-500"
                :style="{ width: `${Math.round((exportProgress.done / exportProgress.total) * 100)}%` }"
              />
            </div>
            <p class="mt-3 text-sm leading-6 text-slate-600">{{ exportMessage }}</p>
          </div>
        </div>
      </aside>
    </section>

    <div v-if="showConfirmDialog && inventory" class="fixed inset-0 z-10 flex items-center justify-center bg-slate-900/40 px-5">
      <section class="w-full max-w-md rounded-md bg-white p-6 shadow-xl">
        <h2 class="text-xl font-bold">导入完成</h2>
        <p class="mt-3 text-slate-700">
          本次导入{{ inventory.modelCount }}个型号，合计诚实标签数量{{ inventory.totalLabelCount }}张，PDF文件{{ inventory.totalPdfFileCount }}个
        </p>
        <p v-if="invalidCount > 0" class="mt-2 text-sm text-rose-700">另有{{ invalidCount }}个PDF命名异常，已保留记录但未纳入型号库存。</p>
        <button class="mt-5 w-full rounded-md bg-blue-700 px-4 py-3 text-sm font-semibold text-white" type="button" @click="closeConfirmDialog">
          确认进入分箱操作
        </button>
      </section>
    </div>
  </main>
</template>
