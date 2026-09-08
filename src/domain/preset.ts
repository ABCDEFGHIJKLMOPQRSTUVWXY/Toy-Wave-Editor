/**
 * 内置预设模板（P1）：
 *  - swing（摇摆 12）：快照 samples/摇摆波形信息json.txt（槽序与空位如样例，9 具名 + 3 空）。
 *  - vibration（震动 12）：无真实样例，由参考文档 §4.2 的 200ms Signal 列表确定性转换
 *    （就近采样转每秒 → 单页 8s），面板标注「由 200ms 参考数据转换、近似设备数据」。
 */
import {
  ChannelType,
  EditableSlot,
  SLOT_COUNT,
  emptySlot,
} from './waveform'
import { parseWaveformFile } from './parser'

// —— 摇摆：快照真实样例 ——
// eslint-disable-next-line import/no-unresolved
import swingRaw from '../../samples/摇摆波形信息json.txt?raw'

let cachedSwing: EditableSlot[] | null = null

function snapshotSwingSlots(): EditableSlot[] {
  if (cachedSwing) return cloneForTemplate(cachedSwing)
  const parsed = parseWaveformFile(swingRaw)
  if (parsed.ok && parsed.slots.length === SLOT_COUNT) {
    cachedSwing = parsed.slots
    return cloneForTemplate(cachedSwing)
  }
  return Array.from({ length: SLOT_COUNT }, (_, i) => emptySlot(i))
}

// —— 震动：参考文档 §4.2 的 200ms Signal ——
interface RefSignal {
  name: string
  Signal: number[]
}
// 值域均为 26–82（>=15，合法），无需归一
const VIBRATION_REF: RefSignal[] = [
  { name: '星夜呢喃', Signal: [28,28,28,30,30,32,32,32,30,30,28,28,28,28,30,30,32,32,32,30,30,28,28,28,28] },
  { name: '绵绵细雨', Signal: [26,34,26,38,28,36,26,40,30,34,26,38,28,36,26,40,30,34,26,38,28,36,26,34] },
  { name: '潮汐呼吸', Signal: [26,28,30,32,34,36,38,40,42,44,46,46,44,42,40,38,36,34,32,30,28,26,26] },
  { name: '麦浪起伏', Signal: [26,30,34,38,34,30,26,30,34,38,34,30,26,30,34,38,34,30,26,26] },
  { name: '心跳同频', Signal: [26,50,26,26,44,26,26,26,50,26,26,44,26,26,26,26,26] },
  { name: '指尖魔法', Signal: [26,26,58,26,26,58,26,26,58,26,26,58,26,26,58,26] },
  { name: '极光爆发', Signal: [26,30,34,38,42,46,52,58,64,70,64,58,52,46,38] },
  { name: '荒原疾驰', Signal: [26,46,42,50,44,52,46,50,44,52,46,50,44,26] },
  { name: '骤雨拍打', Signal: [26,70,26,58,26,78,26,50,26,74,26,54,26] },
  { name: '暗潮低鸣', Signal: [26,30,34,38,40,42,42,40,38,34,30,26] },
  { name: '萤火微光', Signal: [26,26,26,52,26,26,46,26,26,58,26,26,42,26,26,52,26,26,26] },
  { name: '蜻蜓点水', Signal: [26,78,26,26,26,72,26,26,26,82,26] },
]

/** 单页 = 8 秒；每页 8 个控制点。由 200ms 周期信号取「整数秒起始」就近采样。 */
function refToRow(sig: number[], intervalMs = 200): number[] {
  const perSec = Math.round(1000 / intervalMs) // 5
  const row: number[] = []
  for (let sec = 0; sec < 8; sec++) {
    const idx = Math.round((sec * 1000) / intervalMs) % sig.length
    row.push(sig[idx])
  }
  return row
}

function buildVibrationSlots(): EditableSlot[] {
  const out: EditableSlot[] = []
  for (let i = 0; i < SLOT_COUNT; i++) {
    const ref = VIBRATION_REF[i]
    out.push({
      index: i,
      name: ref?.name ?? '',
      rows: ref ? [refToRow(ref.Signal)] : [],
    })
  }
  return out
}

function cloneForTemplate(slots: EditableSlot[]): EditableSlot[] {
  return slots.map((s) => ({
    index: s.index,
    name: s.name,
    rows: s.rows.map((r) => r.slice()),
  }))
}

/** 获取指定通道的 12 槽模板（深拷贝） */
export function presetSlots(channel: ChannelType): EditableSlot[] {
  if (channel === 'swing') return snapshotSwingSlots()
  return buildVibrationSlots()
}

export interface TemplateInfo {
  channel: ChannelType
  kind: 'empty' | 'preset'
  label: string
  desc: string
  sourceNote: string
}

/** 新建菜单目录（供 FileBar 渲染） */
export const TEMPLATE_CATALOG: TemplateInfo[] = [
  { channel: 'swing', kind: 'empty', label: '摇摆 · 空模板', desc: '12 个空槽位，从零编辑', sourceNote: '' },
  { channel: 'swing', kind: 'preset', label: '摇摆 · 内置预设', desc: '9 个具名槽 + 3 空槽（快照真实样例）', sourceNote: '来源：samples/摇摆波形信息json.txt 快照' },
  { channel: 'vibration', kind: 'empty', label: '震动 · 空模板', desc: '12 个空槽位，从零编辑', sourceNote: '' },
  {
    channel: 'vibration',
    kind: 'preset',
    label: '震动 · 内置预设',
    desc: '12 个具名槽（每槽 1 页 8s）',
    sourceNote: '由 200ms 参考数据转换、近似设备数据（无真实震动样例）',
  },
]

/** 按目录项生成初始槽位 */
export function slotsFromTemplate(info: TemplateInfo): EditableSlot[] {
  if (info.kind === 'empty') {
    return Array.from({ length: SLOT_COUNT }, (_, i) => emptySlot(i))
  }
  return presetSlots(info.channel)
}
