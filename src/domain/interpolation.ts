/**
 * 波形信号预览与强度变换（纯函数，对齐 v2《控制器及蓝牙需求260204》强/中/弱）：
 *  - expandTo200ms：把「每秒控制点」按 200ms 节拍、相邻点线性插值展开为设备侧信号序列（取整/裁剪 0–100）；
 *  - 强度档（关/弱/中/强）变换（v2）：强度 0 恒 0；非零(x∈[15,100])：弱=`15+0.53(x−15)`；中=`15+0.76(x−15)`；强=`x`
 *    （v2 设备最低运转限制 15；强=原始波形，弱/中向 15 收缩）恒不产生 1–14；统一 clamp(0,100)。
 *  - slotLevelCurves：槽位「弱/中/强」三条 200ms 对比曲线（弱/中为 15 收缩、强=原始基准），画布叠加。
 */
import { MAX_VALUE, SECOND_MS, SIGNAL_INTERVAL_MS } from './waveform'
import type { EditableSlot } from './waveform'

/** 强度档（视图级强度预览：关/弱/中/强；关=关闭强度叠加） */
export type StrengthMode = 'off' | 'weak' | 'medium' | 'strong'

export const STRENGTH_OPTIONS: Array<{ value: StrengthMode; label: string }> = [
  { value: 'off', label: '关' },
  { value: 'weak', label: '弱' },
  { value: 'medium', label: '中' },
  { value: 'strong', label: '强' },
]

/** 三档 level（参考文档：弱=1 / 中=2 / 强=3；关不属于三档） */
export type StrengthLevel = 1 | 2 | 3

/** 档位值 → level；off 返回 null */
export function modeToLevel(mode: StrengthMode): StrengthLevel | null {
  switch (mode) {
    case 'weak':
      return 1
    case 'medium':
      return 2
    case 'strong':
      return 3
    default:
      return null
  }
}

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

/**
 * v2 强/中/弱变换（《控制器及蓝牙需求260204》）：
 *  - 强度 0：任意档位输出 0；
 *  - 非零（合法值 ∈[15,100]）：弱=`15+0.53(x−15)`、中=`15+0.76(x−15)`、强=`x`（原值透传）；
 *    结果 round + clamp(0,100)。系数 0.53/0.76 为需求给定比例。
 */
export function transformSample(sn: number, level: StrengthLevel): number {
  // 关闭位（或归零的点）：任意档输出 0（对齐 v2「强度为0任意档输出0」）
  if (sn === 0) return 0
  const x = sn
  let v: number
  switch (level) {
    case 1: // 弱
      v = 15 + 0.53 * (x - 15)
      break
    case 2: // 中
      v = 15 + 0.76 * (x - 15)
      break
    case 3: // 强：原值透传
    default:
      v = x
      break
  }
  return clamp0to100(Math.round(v))
}

/** 对整段信号逐点应用强度变换（长度不变） */
export function transformSequence(values: number[], level: StrengthLevel): number[] {
  return values.map((v) => transformSample(v, level))
}

/** 槽位的原始 200ms 设备侧信号曲线（= 强档原始；供「关」与基准显示） */
export function slotSignalBase(slot: EditableSlot): number[] {
  return expandTo200ms(flattenSlotPoints(slot))
}

/** 槽位「弱/中/强」三条 200ms 对比曲线（强 = 原始，作基准；弱/中 = 向 15 收缩） */
export interface LevelCurves {
  weak: number[]
  medium: number[]
  strong: number[]
}

export function slotLevelCurves(slot: EditableSlot): LevelCurves {
  const base = slotSignalBase(slot)
  return {
    weak: transformSequence(base, 1),
    medium: transformSequence(base, 2),
    strong: base, // v2 强=原值
  }
}
