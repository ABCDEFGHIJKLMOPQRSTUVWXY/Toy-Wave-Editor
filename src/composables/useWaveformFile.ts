/**
 * useWaveformFile —— 当前文件全局状态（组合式）。
 * 职责：导入/新建会话、工作模型（12 EditableSlot）、脏标记、撤销/重做（整模型快照栈）、
 * 校验（导入提示 + 导出拦截）、导出文本。
 */
import { computed, ref } from 'vue'
import {
  CHANNEL_LABELS,
  ChannelType,
  EditableSlot,
  MAX_NAME_LEN,
  MAX_PAGES,
  POINTS_PER_PAGE,
  ValidationIssue,
  WaveformSession,
  cloneSlots,
  emptySlot,
  slotsEqual,
} from '../domain/waveform'
import {
  parseWaveformFile,
  presetPackItems,
  serializeExport,
  slotsFromPresetItems,
} from '../domain/parser'
import { validateExportSlots } from '../domain/validator'
import { findNameDuplicate, normalizeName, normalizeValue } from '../domain/quantize'
import type { StrengthMode } from '../domain/interpolation'

const HISTORY_LIMIT = 60

/** 动作结果（用于改名等需反馈的 UI 操作） */
export interface ActionResult {
  ok: boolean
  message?: string
}

export function useWaveformFile() {
  // ---- 会话状态 ----
  const loaded = ref(false)
  const fileName = ref('')
  const channelType = ref<ChannelType>('swing')
  const hasWrapper = ref(false)
  const root = ref<Record<string, unknown>>({})
  const slots = ref<EditableSlot[]>([])
  const savedSlots = ref<EditableSlot[]>([])
  const importIssues = ref<ValidationIssue[]>([])

  // ---- 视图状态 ----
  const selectedIndex = ref(0)
  // 强度预览档（默认「弱」= 原样透传基准，对齐参考 §6.1；切换文件/新建不重置档位，语义「有已选档位则保持」）
  const strengthMode = ref<StrengthMode>('weak')

  // ---- 撤销/重做栈（仅快照 slots）----
  const undoStack: EditableSlot[][] = []
  const redoStack: EditableSlot[][] = []

  const dirty = computed(
    () => loaded.value && !slotsEqual(slots.value, savedSlots.value),
  )
  const selectedSlot = computed<EditableSlot | null>(() =>
    loaded.value && selectedIndex.value >= 0 && selectedIndex.value < slots.value.length
      ? slots.value[selectedIndex.value]
      : null,
  )
  const exportIssues = computed<ValidationIssue[]>(() =>
    loaded.value ? validateExportSlots(slots.value) : [],
  )
  const exportText = computed<string>(() => {
    if (!loaded.value) return ''
    const session: WaveformSession = {
      fileName: fileName.value,
      channelType: channelType.value,
      hasWrapper: hasWrapper.value,
      root: root.value,
      slots: slots.value,
      savedSlots: [],
      dirty: false,
    }
    return serializeExport(session)
  })

  function defaultFileName(type: ChannelType): string {
    return `${type}_waveforms.json`
  }

  function resetHistory(): void {
    undoStack.length = 0
    redoStack.length = 0
  }

  function pushHistory(): void {
    if (!loaded.value) return
    undoStack.push(cloneSlots(slots.value))
    if (undoStack.length > HISTORY_LIMIT) undoStack.shift()
    redoStack.length = 0
  }

  /** 从解析结果装载会话（导入路径） */
  function loadParsed(
    parse: {
      ok: boolean
      channelType?: ChannelType
      hasWrapper: boolean
      slots: EditableSlot[]
      issues: ValidationIssue[]
    },
    rawText: string,
    name: string,
  ): ActionResult {
    if (!parse.ok) {
      return { ok: false, message: (parse as { fatal?: string }).fatal ?? '解析失败' }
    }
    const type = parse.channelType as ChannelType
    fileName.value = name || defaultFileName(type)
    channelType.value = type
    hasWrapper.value = parse.hasWrapper
    root.value = JSON.parse(rawText) as Record<string, unknown>
    slots.value = cloneSlots(parse.slots)
    savedSlots.value = cloneSlots(parse.slots)
    importIssues.value = parse.issues.map((i) => ({ ...i }))
    selectedIndex.value = 0
    loaded.value = true
    resetHistory()
    return { ok: true }
  }

  /** 导入原始文本 */
  function importText(text: string, name = ''): ActionResult {
    const parsed = parseWaveformFile(text)
    if (!parsed.ok) {
      return { ok: false, message: parsed.fatal }
    }
    return loadParsed(parsed, text, name)
  }

  /** 导入「预设包」（如 samples/wave.json 的 {swing,vibration} 分组）并打开指定通道 */
  function importPresetChannel(text: string, channel: ChannelType, name = ''): ActionResult {
    const items = presetPackItems(text, channel)
    if (!items) {
      return { ok: false, message: `文件中没有「${CHANNEL_LABELS[channel]}」通道的预设数据` }
    }
    const { slots: built, issues } = slotsFromPresetItems(items)
    startFromSlots(channel, built, name)
    importIssues.value = issues
    return { ok: true }
  }

  /** 从任意 12 槽位起步（新建：空模板或内置预设，见 S4 preset） */
  function startFromSlots(type: ChannelType, initial: EditableSlot[], name = ''): void {
    fileName.value = name || defaultFileName(type)
    channelType.value = type
    hasWrapper.value = false
    root.value = {}
    slots.value = cloneSlots(initial)
    savedSlots.value = cloneSlots(initial)
    importIssues.value = []
    selectedIndex.value = 0
    loaded.value = true
    resetHistory()
  }

  function newEmpty(type: ChannelType): void {
    const initial = Array.from({ length: 12 }, (_, i) => emptySlot(i))
    startFromSlots(type, initial)
  }

  function select(index: number): void {
    if (!loaded.value) return
    selectedIndex.value = Math.min(Math.max(0, index), 11)
  }

  // ---- 槽位编辑 ----

  /** 直接改值（拖拽中，不记历史、不归一）；v 先取整并裁剪 0–100 */
  function setPointRaw(slotIdx: number, page: number, col: number, v: number): void {
    if (!loaded.value) return
    const slot = slots.value[slotIdx]
    if (!slot || page < 0 || page >= slot.rows.length) return
    if (col < 0 || col >= POINTS_PER_PAGE) return
    let val = Math.round(v)
    val = Math.min(100, Math.max(0, val))
    slot.rows[page][col] = val
  }

  /** 提交该槽位：整槽归一化（<=7→0、8–15→15、>100 裁 100），记历史 */
  function commitSlotValue(slotIdx: number): void {
    if (!loaded.value) return
    pushHistory()
    normalizeSlot(slotIdx)
  }

  /** 归一化指定槽位（不记历史，配合 beginPointDrag 的事务使用） */
  function commitSlotNormalize(slotIdx: number): void {
    if (loaded.value) normalizeSlot(slotIdx)
  }

  function normalizeSlot(slotIdx: number): void {
    const slot = slots.value[slotIdx]
    if (!slot) return
    slot.rows = slot.rows.map((row) => row.map(normalizeValue))
  }

  /** 数值输入提交：归一化整槽并记历史 */
  function setPointValue(slotIdx: number, page: number, col: number, v: number): void {
    if (!loaded.value) return
    pushHistory()
    const slot = slots.value[slotIdx]
    if (!slot || page < 0 || page >= slot.rows.length) return
    if (col < 0 || col >= POINTS_PER_PAGE) return
    slot.rows[page][col] = normalizeValue(v)
  }

  /** 开启一次拖拽事务：预记历史（拖拽期间用 setPointRaw，结束后 commitSlotValue） */
  function beginPointDrag(): void {
    if (loaded.value) pushHistory()
  }

  /** 改名；返回结果用于 UI 提示 */
  function renameSlot(slotIdx: number, raw: string): ActionResult {
    if (!loaded.value) return { ok: false, message: '尚未导入文件' }
    const name = normalizeName(raw)
    if ([...name].length > MAX_NAME_LEN) {
      return { ok: false, message: `名称不能超过 ${MAX_NAME_LEN} 字符` }
    }
    if (name !== '') {
      const dup = findNameDuplicate(
        name,
        slots.value.map((s) => s.name),
        slotIdx,
      )
      if (dup !== -1) {
        return { ok: false, message: `名称「${name}」与槽位 ${dup + 1} 重复` }
      }
    }
    pushHistory()
    slots.value[slotIdx].name = name
    return { ok: true }
  }

  /** 清空槽位（置空） */
  function clearSlot(slotIdx: number): void {
    if (!loaded.value) return
    pushHistory()
    slots.value[slotIdx] = { index: slotIdx, name: '', rows: [] }
  }

  /** 新增一页（从尾页连续启用，最多 4 页）；空槽也可直接起第 1 页 */
  function addPage(slotIdx: number): ActionResult {
    if (!loaded.value) return { ok: false, message: '尚未导入文件' }
    const slot = slots.value[slotIdx]
    if (!slot) return { ok: false, message: '槽位不存在' }
    if (slot.rows.length >= MAX_PAGES) {
      return { ok: false, message: `最多 ${MAX_PAGES} 页` }
    }
    pushHistory()
    slot.rows.push(Array.from({ length: POINTS_PER_PAGE }, () => 0))
    return { ok: true }
  }

  /** 移除末页；若仅 1 页则整体清空为空槽 */
  function removeLastPage(slotIdx: number): ActionResult {
    if (!loaded.value) return { ok: false, message: '尚未导入文件' }
    const slot = slots.value[slotIdx]
    if (!slot || slot.rows.length === 0) {
      return { ok: false, message: '空槽无页可移除' }
    }
    pushHistory()
    if (slot.rows.length === 1) {
      slots.value[slotIdx] = { index: slotIdx, name: slot.name, rows: [] }
    } else {
      slot.rows.pop()
    }
    return { ok: true }
  }

  // ---- 撤销 / 重做 ----
  const canUndo = computed(() => undoStack.length > 0)
  const canRedo = computed(() => redoStack.length > 0)

  function undo(): void {
    if (!canUndo.value) return
    redoStack.push(cloneSlots(slots.value))
    slots.value = undoStack.pop() as EditableSlot[]
  }

  function redo(): void {
    if (!canRedo.value) return
    undoStack.push(cloneSlots(slots.value))
    slots.value = redoStack.pop() as EditableSlot[]
  }

  return {
    // state（返回内部 ref；编辑一律经下方 action 修改，不直接对外写）
    loaded,
    fileName,
    channelType,
    hasWrapper,
    slots,
    importIssues,
    exportIssues,
    exportText,
    dirty,
    selectedIndex,
    selectedSlot,
    strengthMode,
    canUndo,
    canRedo,
    // actions
    importText,
    importPresetChannel,
    startFromSlots,
    newEmpty,
    select,
    setPointRaw,
    commitSlotValue,
    commitSlotNormalize,
    setPointValue,
    beginPointDrag,
    renameSlot,
    clearSlot,
    addPage,
    removeLastPage,
    undo,
    redo,
    defaultFileName,
  }
}

export type WaveformStore = ReturnType<typeof useWaveformFile>
