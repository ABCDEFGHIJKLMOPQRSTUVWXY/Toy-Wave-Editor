/**
 * 波形信号预览（纯函数）：
 *  - expandTo200ms：把「每秒控制点」按 200ms 节拍、相邻点线性插值展开为设备侧信号序列（取整/裁剪 0–100）；
 *  - applyStrengthPreview：强度档（停/低/中/高）叠加预览。
 *
 * 强度规则为【假设实现】（计划 §2-1）：停=0 / 低=0.33 / 中=0.66 / 高=1.00，
 * 逐点 round(v × factor) 后裁剪 0–100。待拿到 v2 WaveformStrengthPolicy 源码后仅替换本文件。
 */
import { MAX_VALUE, SECOND_MS, SIGNAL_INTERVAL_MS } from './waveform'
import type { EditableSlot } from './waveform'

/** 强度档（App 播放层实时参数：停/低/中/高） */
export type StrengthMode = 'off' | 'low' | 'medium' | 'high'

export const STRENGTH_OPTIONS: Array<{ value: StrengthMode; label: string }> = [
  { value: 'off', label: '停' },
  { value: 'low', label: '低' },
  { value: 'medium', label: '中' },
  { value: 'high', label: '高' },
]

/** 每 1s 内的 200ms 采样点数量 */
const SAMPLES_PER_SECOND = Math.round(SECOND_MS / SIGNAL_INTERVAL_MS) // 5

/** 槽位所有启用页的控制点拍平（行=页拼接，按秒排列） */
export function flattenSlotPoints(slot: EditableSlot): number[] {
  return slot.rows.flat()
}

/**
 * 展开为 200ms 信号序列。
 * 模型：控制点位于整数秒起始（0..len-1），点值代表该秒占空比；
 * 在相邻两个整秒点之间按 200ms 线性插值（取整），最后一个整秒保持常量。
 * 返回长度 = len × 5（每秒 5 个 200ms 采样）。
 */
export function expandTo200ms(values: number[]): number[] {
  if (values.length === 0) return []
  const out: number[] = []
  for (let s = 0; s < values.length; s++) {
    const cur = values[s]
    const next = s + 1 < values.length ? values[s + 1] : cur
    for (let k = 0; k < SAMPLES_PER_SECOND; k++) {
      const frac = k / SAMPLES_PER_SECOND
      const v = cur + (next - cur) * frac
      out.push(clamp0to100(Math.round(v)))
    }
  }
  return out
}

/** 裁剪 0–100 */
export function clamp0to100(v: number): number {
  return Math.min(MAX_VALUE, Math.max(0, v))
}

/** 强度档 → 缩放系数（假设） */
export function strengthFactor(mode: StrengthMode): number {
  switch (mode) {
    case 'off':
      return 0
    case 'low':
      return 0.33
    case 'medium':
      return 0.66
    case 'high':
      return 1
  }
}

/**
 * 强度档叠加预览：逐点 round(v × factor)，裁剪 0–100。
 * 纯函数；替换 v2 规则时仅改此处实现、签名不变。
 */
export function applyStrengthPreview(values: number[], mode: StrengthMode): number[] {
  const factor = strengthFactor(mode)
  return values.map((v) => clamp0to100(Math.round(v * factor)))
}

/** 计算一条槽位的 200ms 设备侧预览曲线（已含强度档叠加） */
export function slotSignalCurve(slot: EditableSlot, mode: StrengthMode): number[] {
  const flat = flattenSlotPoints(slot)
  const signal = expandTo200ms(flat)
  return mode === 'high' ? signal : applyStrengthPreview(signal, mode)
}
