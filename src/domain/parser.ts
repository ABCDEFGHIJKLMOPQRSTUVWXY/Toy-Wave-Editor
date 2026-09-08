/**
 * JSON ↔ 领域模型 解析与导出（纯函数）。
 * 规则：
 *  - 若含 data（对象）则取 data，否则根对象即通道配置；
 *  - 槽位本体在 optionalWaveformsData（固定 12 项，空槽 name='' 且 sliderValue=[]）；
 *  - waveform1..N 名称键为【非空槽名称的紧凑序列】（真实样例只有 9 键、跳过空槽），
 *    与 optionalWaveformsData 按非空顺序对齐，而非按索引；
 *  - 不认识的额外字段原样保留，导出时写回。
 */
import {
  EditableSlot,
  MAX_PAGES,
  ParseResult,
  POINTS_PER_PAGE,
  SLOT_COUNT,
  ValidationIssue,
  WaveformSession,
  emptySlot,
} from './waveform'
import { coerceToRange, isLegalValue, normalizeName } from './quantize'

export type ChannelType = 'swing' | 'vibration'

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function issue(
  level: ValidationIssue['level'],
  code: string,
  message: string,
  slotIndex: number | null = null,
): ValidationIssue {
  return { level, code, message, slotIndex }
}

function asChannelType(v: unknown): ChannelType | null {
  return v === 'swing' || v === 'vibration' ? v : null
}

/** 读取存在的 waveform1..12 名称键（按 N 升序；返回所有已出现键的字符串值） */
function readWaveformNameKeys(channel: Record<string, unknown>): string[] {
  const out: string[] = []
  for (let n = 1; n <= SLOT_COUNT; n++) {
    const key = `waveform${n}`
    if (Object.prototype.hasOwnProperty.call(channel, key)) {
      const v = channel[key]
      out.push(typeof v === 'string' ? normalizeName(v) : '')
    }
  }
  return out
}

function arrayEquals(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i])
}

/**
 * 解析波形 JSON 文本 → 领域模型 + 校验提示。
 * @param text 原始 JSON 文本
 */
export function parseWaveformFile(text: string): ParseResult {
  let root: unknown
  try {
    root = JSON.parse(text)
  } catch {
    return {
      ok: false,
      hasWrapper: false,
      slots: [],
      issues: [],
      fatal: 'JSON 解析失败：文件不是合法的 JSON。',
    }
  }

  if (!isRecord(root)) {
    return {
      ok: false,
      hasWrapper: false,
      slots: [],
      issues: [],
      fatal: 'JSON 顶层应为对象。',
    }
  }

  const issues: ValidationIssue[] = []

  // 拆 wrapper / 通道配置
  let hasWrapper = false
  let channel: Record<string, unknown>
  if (isRecord(root['data'])) {
    hasWrapper = true
    channel = root['data']
  } else {
    channel = root
  }

  const channelType = asChannelType(channel['dataType'])
  if (!channelType) {
    return {
      ok: false,
      hasWrapper,
      slots: [],
      issues,
      fatal: '缺少或非法的 dataType（应为 swing 或 vibration）。',
    }
  }

  const compactKeys = readWaveformNameKeys(channel)

  // optionalWaveformsData 数据项
  let rawSlots: unknown[] = []
  const owd = channel['optionalWaveformsData']
  if (owd === undefined) {
    issues.push(
      issue('info', 'slots-missing', '未发现 optionalWaveformsData；将按 waveformN 名称键回退（无数据行）。'),
    )
  } else if (!Array.isArray(owd)) {
    issues.push(issue('error', 'slots-not-array', 'optionalWaveformsData 不是数组。'))
  } else {
    rawSlots = owd
    if (rawSlots.length !== SLOT_COUNT) {
      issues.push(
        issue(
          'info',
          'slots-padded',
          `optionalWaveformsData 共 ${rawSlots.length} 项，已按 12 项补齐；导出时固定输出 12 项。`,
        ),
      )
    }
  }

  const slots: EditableSlot[] = []
  const hasDataArray = rawSlots.length > 0

  for (let i = 0; i < SLOT_COUNT; i++) {
    const slot = emptySlot(i)
    const rawItem = rawSlots[i]

    if (i < rawSlots.length && isRecord(rawItem)) {
      // 具名/空槽对象：以 waveformName 为准（不向 waveformN 键回退）
      slot.name =
        typeof rawItem['waveformName'] === 'string'
          ? normalizeName(rawItem['waveformName'])
          : ''

      const sliderValue = rawItem['sliderValue']
      if (sliderValue !== undefined && !Array.isArray(sliderValue)) {
        issues.push(issue('error', 'rows-not-array', `槽位 ${i + 1} 的 sliderValue 不是数组。`, i))
      } else if (Array.isArray(sliderValue)) {
        const rows: number[][] = []
        sliderValue.forEach((rowRaw, r) => {
          if (!isRecord(rowRaw)) {
            issues.push(issue('warning', 'row-invalid', `槽位 ${i + 1} 第 ${r + 1} 行不是对象，已跳过。`, i))
            return
          }
          const row: number[] = []
          let missing = 0
          for (let c = 0; c < POINTS_PER_PAGE; c++) {
            const v = coerceToRange(rowRaw[`value${c + 1}`])
            if (v === null) {
              missing++
              row.push(0)
            } else {
              row.push(v)
            }
          }
          if (missing > 0) {
            issues.push(
              issue(
                'warning',
                'row-field-missing',
                `槽位 ${i + 1} 第 ${r + 1} 行缺少 ${missing} 个数值字段（已按 0 补足）。`,
                i,
              ),
            )
          }
          rows.push(row)
        })

        if (rows.length > MAX_PAGES) {
          issues.push(
            issue(
              'error',
              'rows-overflow',
              `槽位 ${i + 1} 有 ${rows.length} 行，超出上限 4 页，已截取前 4 行，请核对后再导出。`,
              i,
            ),
          )
          rows.length = MAX_PAGES
        }

        // 空槽（sliderValue: []）保持 rows=[]
        slot.rows = rows
      }

      if (slot.rows.length === 0 && slot.name !== '') {
        issues.push(
          issue('error', 'name-without-data', `槽位 ${i + 1} 有名称但无数据行，导出前需补数据或清空该槽。`, i),
        )
      }
      if (slot.rows.length > 0 && slot.name === '') {
        issues.push(
          issue('error', 'data-without-name', `槽位 ${i + 1} 有数据行但名称为空，导出前需命名或清空该槽。`, i),
        )
      }
    } else if (!hasDataArray && i < compactKeys.length) {
      // 历史文件仅 waveformN 名称键、无 optionalWaveformsData：名称按紧凑顺序占位（无数据行）
      slot.name = compactKeys[i]
      issues.push(
        issue(
          'warning',
          'slot-missing-data',
          `槽位 ${i + 1} 仅由 waveform${i + 1} 名称占位（文件无 optionalWaveformsData 数据项），导出前需补数据或清空。`,
          i,
        ),
      )
    }
    // 其余（超出 rawSlots 的补齐位 / 非法项）保持为空槽

    slots.push(slot)
  }

  // 名称键紧凑序列一致性：非空槽名顺序 == waveform1..N 顺序
  if (hasDataArray && compactKeys.length > 0) {
    const nonEmptyNames = slots.filter((s) => s.name !== '').map((s) => s.name)
    if (!arrayEquals(compactKeys, nonEmptyNames)) {
      issues.push(
        issue(
          'warning',
          'name-keys-mismatch',
          `waveform1..N 名称键（${compactKeys.join('、')}）与 optionalWaveformsData 非空槽顺序（${nonEmptyNames.join('、')}）不一致。`,
        ),
      )
    }
  }

  // 值域提示（1–14 等非 0/15–100 档位：仅提示不改写，保存该槽位时归一）
  slots.forEach((s) => {
    s.rows.forEach((row) => {
      row.forEach((v) => {
        if (!isLegalValue(v)) {
          issues.push(
            issue(
              'info',
              'value-out-of-step',
              `槽位 ${s.index + 1} 含值 ${v}（非 0 或 15–100 档位）：导入不改写；编辑该槽位保存时按规则归一。`,
              s.index,
            ),
          )
        }
      })
    })
  })

  // 名称唯一性提示
  slots.forEach((s) => {
    if (s.name === '') return
    const dup = slots.findIndex((o) => o.index !== s.index && o.name === s.name)
    if (dup !== -1) {
      issues.push(
        issue('warning', 'name-duplicate', `名称「${s.name}」在槽位 ${dup + 1} 与 ${s.index + 1} 重复。`, s.index),
      )
    }
  })

  return { ok: true, channelType, hasWrapper, slots, issues }
}

/** 把一行数字转成 { value1..value8 } 对象 */
export function rowToObject(row: number[]): Record<string, number> {
  const obj: Record<string, number> = {}
  for (let c = 0; c < POINTS_PER_PAGE; c++) {
    obj[`value${c + 1}`] = row[c] ?? 0
  }
  return obj
}

/** 由 12 槽位生成 optionalWaveformsData（12 项，空槽为名称空 + []） */
export function buildOptionalWaveformsData(slots: EditableSlot[]): Array<{
  waveformName: string
  sliderValue: Array<Record<string, number>>
}> {
  return Array.from({ length: SLOT_COUNT }, (_, i) => {
    const slot = slots[i]
    return {
      waveformName: slot.name,
      sliderValue: slot.rows.map(rowToObject),
    }
  })
}

/**
 * 由会话生成导出对象（保留 wrapper 与全部未知字段）。
 * optionalWaveformsData 固定 12 项；
 * waveform1..N 名称键按【非空槽名的紧凑序列】输出（与真实样例一致，空槽不占键）。
 */
export function buildExportObject(session: WaveformSession): Record<string, unknown> {
  const out: Record<string, unknown> = { ...session.root }
  const channel = session.hasWrapper ? (out['data'] as Record<string, unknown>) : out

  const nonEmptyNames = session.slots
    .filter((s) => s.name !== '')
    .map((s) => s.name)

  for (let n = 1; n <= SLOT_COUNT; n++) {
    const key = `waveform${n}`
    if (n <= nonEmptyNames.length) {
      channel[key] = nonEmptyNames[n - 1]
    } else {
      // 与真实样例一致：空槽不占名称键（清理根数据里可能残留的空键）
      delete channel[key]
    }
  }

  channel['dataType'] = session.channelType
  channel['optionalWaveformsData'] = buildOptionalWaveformsData(session.slots)

  return out
}

/** 生成导出文本 */
export function serializeExport(session: WaveformSession): string {
  return JSON.stringify(buildExportObject(session), null, 2)
}

// ---------------------------------------------------------------------------
// 预设包（分组双数组，如 samples/wave.json）
// 形态：{ "swing": [ { name, data: { IntervalMs?, Signal[] } }, ... ],
//         "vibration": [ ... ] }
// 编辑器仍按单通道导入：文件顶层无 dataType、但含 swing/vibration 数组时，
// 先由 UI 让用户选通道，再把该通道波形转成 12 槽位（sliderValue 8 值/行）。
// ---------------------------------------------------------------------------

/**
 * 检测 JSON 文本是否为「预设包」（顶层含 swing/vibration 非空数组且无 dataType），
 * 返回可用的通道列表；不是预设包返回 []。
 */
export function detectPresetPack(text: string): ChannelType[] {
  let root: unknown
  try {
    root = JSON.parse(text)
  } catch {
    return []
  }
  if (!isRecord(root)) return []
  // 普通通道文件（自身或 data 内带 dataType）不当作预设包
  if (typeof root['dataType'] === 'string') return []
  const inner = isRecord(root['data']) ? (root['data'] as Record<string, unknown>) : null
  if (inner && typeof inner['dataType'] === 'string') return []
  return (['swing', 'vibration'] as ChannelType[]).filter(
    (k) => Array.isArray(root[k]) && (root[k] as unknown[]).length > 0,
  )
}

/** 取「预设包」中指定通道的波形项数组；不是预设包或通道缺失返回 null */
export function presetPackItems(text: string, channel: ChannelType): unknown[] | null {
  let root: unknown
  try {
    root = JSON.parse(text)
  } catch {
    return null
  }
  if (!isRecord(root)) return null
  if (typeof root['dataType'] === 'string') return null
  const arr = root[channel]
  return Array.isArray(arr) ? arr : null
}

/**
 * 将一条 200ms Signal 序列编码为 sliderValue 行（与真实样例一致：前置 0 起始停位，
 * 每行 8 个值，末行补 0 至整行）。所有值裁剪到 0–100 整数。
 */
export function signalToSliderValue(signal: number[]): number[][] {
  const head: number[] = [0]
  signal.forEach((v) => {
    head.push(coerceToRange(v) ?? 0)
  })
  const rows: number[][] = []
  for (let i = 0; i < head.length; i += POINTS_PER_PAGE) {
    const row = head.slice(i, i + POINTS_PER_PAGE)
    while (row.length < POINTS_PER_PAGE) row.push(0)
    rows.push(row)
  }
  return rows
}

/** 由「预设包」某通道的波形项数组构建 12 槽位（多余截断、不足补空槽，附提示）。 */
export function slotsFromPresetItems(items: unknown[]): {
  slots: EditableSlot[]
  issues: ValidationIssue[]
} {
  const issues: ValidationIssue[] = []
  const slots: EditableSlot[] = []
  const list = Array.isArray(items) ? items : []

  for (let i = 0; i < SLOT_COUNT; i++) {
    const slot = emptySlot(i)
    const raw = list[i]
    if (i < list.length && isRecord(raw)) {
      const name = typeof raw['name'] === 'string' ? normalizeName(raw['name']) : ''
      const data = isRecord(raw['data']) ? (raw['data'] as Record<string, unknown>) : undefined
      const sig = Array.isArray(data?.['Signal']) ? (data['Signal'] as unknown[]) : []
      const signal = sig.map((v) => coerceToRange(v) ?? 0)

      if (name !== '' && signal.length > 0) {
        slot.name = name
        slot.rows = signalToSliderValue(signal)
        if (slot.rows.length > MAX_PAGES) {
          issues.push(
            issue('warning', 'preset-rows-overflow', `预设「${name}」采样过多，已截取前 ${MAX_PAGES} 页。`, i),
          )
          slot.rows.length = MAX_PAGES
        }
      } else if (name !== '') {
        issues.push(
          issue('error', 'preset-name-without-signal', `预设「${name}」缺少 data.Signal，该槽已留空，需补数据。`, i),
        )
      }
    }
    slots.push(slot)
  }

  if (list.length > SLOT_COUNT) {
    issues.push(issue('info', 'preset-truncated', `该通道波形共 ${list.length} 个，超出 ${SLOT_COUNT} 槽，已取前 ${SLOT_COUNT} 个。`))
  } else if (list.length < SLOT_COUNT) {
    issues.push(issue('info', 'preset-padded', `该通道波形共 ${list.length} 个，不足 ${SLOT_COUNT} 槽，已补空槽。`))
  }
  return { slots, issues }
}
