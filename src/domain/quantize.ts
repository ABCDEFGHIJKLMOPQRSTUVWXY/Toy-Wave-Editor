/**
 * 值域归一化与名称规则 —— 纯函数。
 * 可编辑值 = 0 或 15–100；名称最长 10 字符、同通道唯一。
 */
import { MAX_NAME_LEN, MAX_VALUE, MIN_ACTIVE } from './waveform'

/**
 * 编辑态归一化：<=7 → 0；8–15 → 15；其余取整并裁剪到 100。
 * 仅当用户保存/修改该槽位时应用（导入不做强制改写）。
 */
export function normalizeValue(raw: number): number {
  const v = Math.round(raw)
  if (Number.isNaN(v)) return 0
  if (v <= 7) return 0
  if (v <= MIN_ACTIVE) return MIN_ACTIVE
  return Math.min(MAX_VALUE, v)
}

/**
 * 导入态取值：将任意数值整理成可存储的整数 0–100（不做 0/15–100 档位改写）。
 * 返回 null 表示无法转为数字。
 */
export function coerceToRange(raw: unknown): number | null {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return null
  const v = Math.round(raw)
  return Math.min(MAX_VALUE, Math.max(0, v))
}

/** 是否为合法档位值（0 或 15–100），用于校验提示 */
export function isLegalValue(v: number): boolean {
  return v === 0 || (v >= MIN_ACTIVE && v <= MAX_VALUE)
}

/** 名称归一：去除首尾空白（供改名/校验前的统一处理） */
export function normalizeName(raw: string): string {
  return raw.trim()
}

/** 名称长度是否合法 */
export function isNameTooLong(name: string): boolean {
  return [...name].length > MAX_NAME_LEN
}

/**
 * 方向键微调：在合法档位集 {0} ∪ [15,100] 上步进 ±1。
 * @param cur 当前值（应为合法档位值）
 * @param delta 步进方向（±1 等）
 */
export function stepLegalValue(cur: number, delta: number): number {
  if (delta > 0) {
    if (cur <= 0) return MIN_ACTIVE // 0 → 15
    return Math.min(MAX_VALUE, Math.round(cur) + 1)
  }
  if (delta < 0) {
    if (cur <= MIN_ACTIVE) return 0 // 15 → 0
    return Math.round(cur) - 1
  }
  return cur
}

/**
 * 查找名称在通道内的重复槽位索引（自身除外）；无重复返回 -1。
 * @param name 已去首尾空白的名称
 * @param names 12 个槽位名称（按索引）
 * @param exceptIndex 当前槽位索引（自身不计）
 */
export function findNameDuplicate(
  name: string,
  names: string[],
  exceptIndex: number,
): number {
  if (name === '') return -1
  return names.findIndex(
    (n, i) => i !== exceptIndex && n === name && n !== '',
  )
}
