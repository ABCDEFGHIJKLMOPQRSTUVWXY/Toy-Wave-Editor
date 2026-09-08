/**
 * 领域类型与常量 —— 波形 JSON（optionalWaveformsData 载荷）编辑模型。
 * 与《开发大纲》§4.1 对齐；纯类型与常量，不依赖 UI。
 */

export type ChannelType = 'swing' | 'vibration'

/** 页/行内控制点数（一行 = 一页 8s，0–7s） */
export const POINTS_PER_PAGE = 8
/** 每通道最多 4 页 × 8s = 32 控制点 */
export const MAX_PAGES = 4
/** 固定 12 槽位 */
export const SLOT_COUNT = 12
/** 名称最长字符数 */
export const MAX_NAME_LEN = 10

/** 可编辑值：0 或 15–100 */
export const MIN_ACTIVE = 15
export const MAX_VALUE = 100
/** 200ms 节拍：相邻 1s 控制点之间插值粒度 */
export const SIGNAL_INTERVAL_MS = 200
/** 每秒控制点对应 1000ms */
export const SECOND_MS = 1000

export const CHANNEL_LABELS: Record<ChannelType, string> = {
  swing: '摇摆',
  vibration: '震动',
}

/** 文件外层包装（保留全部未知字段；data 为通道配置） */
export interface WaveformFileWrapper {
  code?: number
  message?: string
  timestamp?: number
  data?: unknown
  [key: string]: unknown
}

/** 通道配置：optionalWaveformsData 载荷 */
export interface ChannelWaveformConfig {
  id?: number
  waveType?: string | number
  dataType: ChannelType
  deviceModel?: string
  userId?: number
  /** 一个槽位对象（对应可选波形项） */
  optionalWaveformsData?: SlotWaveform[]
  /** 其余为 waveform1..12 名称字段及不认识的额外字段，全部原样保留 */
  [key: string]: unknown
}

export interface SlotWaveform {
  waveformName: string
  /** 每行 8 个值（value1..value8）；空槽为 [] */
  sliderValue: Array<Record<string, number>>
}

/**
 * 编辑器内部平铺模型：一个槽位。
 * rows.length === 启用页数（0 = 空槽）；每行长度 8，按行=页、列=秒(0–7s)。
 * name === '' 表示空槽。
 */
export interface EditableSlot {
  index: number // 0..11
  name: string
  rows: number[][]
}

/** 校验/提示级别 */
export type IssueLevel = 'error' | 'warning' | 'info'

/** 一条可定位的校验信息 */
export interface ValidationIssue {
  level: IssueLevel
  /** 所属槽位索引；null = 文件级 */
  slotIndex: number | null
  code: string
  message: string
}

/** 导入解析结果 */
export interface ParseResult {
  ok: boolean
  /** 致命错误（JSON 无法解析 / 非对象 / 缺 dataType 等） */
  fatal?: string
  channelType?: ChannelType
  /** 是否有外层 data 包装 */
  hasWrapper: boolean
  /** 12 个槽位（不足补齐、空槽 rows=[]） */
  slots: EditableSlot[]
  /** 校验与提示（含“不足 12 项已补齐”等） */
  issues: ValidationIssue[]
}

/** 编辑会话持有的文件状态 */
export interface WaveformSession {
  /** 原文件名（无则空） */
  fileName: string
  channelType: ChannelType
  /** 是否有外层 data 包装（导出需保留） */
  hasWrapper: boolean
  /** 顶层原始对象（data 包装或通道配置）副本，用于导出时合并保留未知字段 */
  root: Record<string, unknown>
  /** 12 个可编辑槽位 */
  slots: EditableSlot[]
  /** 上一次导入/落库的归一化结果快照，用于判断是否发生改动（脏标记） */
  savedSlots: EditableSlot[]
  /** 未保存改动 */
  dirty: boolean
}

/** 空槽位（rows=[] / name=''） */
export function emptySlot(index: number): EditableSlot {
  return { index, name: '', rows: [] }
}

/** 生成 12 个空槽位 */
export function createEmptySlots(): EditableSlot[] {
  return Array.from({ length: SLOT_COUNT }, (_, i) => emptySlot(i))
}

/** 槽位启用页数：0 = 空槽 */
export function pageCount(slot: EditableSlot): number {
  return slot.rows.length
}

/** 槽位总秒数（页数 × 8s） */
export function totalSeconds(slot: EditableSlot): number {
  return slot.rows.length * POINTS_PER_PAGE
}

/** 深拷贝槽位列表（用于撤销/快照） */
export function cloneSlots(slots: EditableSlot[]): EditableSlot[] {
  return slots.map((s) => ({
    index: s.index,
    name: s.name,
    rows: s.rows.map((r) => r.slice()),
  }))
}

/** 判断两个槽位列表是否完全一致 */
export function slotsEqual(a: EditableSlot[], b: EditableSlot[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    const sa = a[i]
    const sb = b[i]
    if (sa.index !== sb.index || sa.name !== sb.name) return false
    if (sa.rows.length !== sb.rows.length) return false
    for (let r = 0; r < sa.rows.length; r++) {
      const ra = sa.rows[r]
      const rb = sb.rows[r]
      if (ra.length !== rb.length) return false
      for (let c = 0; c < ra.length; c++) {
        if (ra[c] !== rb[c]) return false
      }
    }
  }
  return true
}
