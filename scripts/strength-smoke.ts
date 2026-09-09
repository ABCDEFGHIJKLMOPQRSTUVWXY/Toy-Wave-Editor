/**
 * 强度变换（弱/中/强）冒烟脚本（开发/验收用，非测试框架）：
 * 对照《参考文档 §6.1》示例表逐值断言 transformSample 输出与 0–100 钳制，
 * 并验证 modeToLevel / slotLevelCurves 多曲线输出语义。
 * 运行：npx tsx scripts/strength-smoke.ts
 */
import {
  STRENGTH_OPTIONS,
  modeToLevel,
  slotLevelCurves,
  transformSample,
  transformSequence,
} from '../src/domain/interpolation'
import type { StrengthLevel } from '../src/domain/interpolation'

function assert(cond: unknown, msg: string): void {
  if (!cond) {
    console.error(`✗ FAIL: ${msg}`)
    process.exit(1)
  }
  console.log(`✓ ${msg}`)
}

/**
 * 文档 §6.1 示例表：[sn, 弱, 中, 强]
 * 注：原文 sn=100 行的「中档」标 100 系笔误——`sn/2+30` 对 sn∈[0,100] 恒在 30–80，不可能触发上钳；
 * 该格是把强档 `sn+40` 的 140→100 钳制注记误放中档列。此处按公式取 80。
 */
const DOC_TABLE: Array<[number, number, number, number]> = [
  [0, 0, 30, 40],
  [26, 26, 43, 66],
  [40, 40, 50, 80],
  [50, 50, 55, 90],
  [60, 60, 60, 100],
  [82, 82, 71, 100],
  [100, 100, 80, 100],
]

function main(): void {
  // 档集合与 level 映射
  assert(
    STRENGTH_OPTIONS.map((o) => o.value).join(',') === 'off,weak,medium,strong',
    `STRENGTH_OPTIONS 值序 = 关/弱/中/强`,
  )
  assert(STRENGTH_OPTIONS.map((o) => o.label).join('/') === '关/弱/中/强', `STRENGTH_OPTIONS 标签 = 关/弱/中/强`)
  assert(modeToLevel('weak') === 1 && modeToLevel('medium') === 2 && modeToLevel('strong') === 3, `weak/medium/strong → level 1/2/3`)
  assert(modeToLevel('off') === null, `off 不属于三档（level null）`)

  // 文档示例表：逐值命中（弱/中/强）
  for (const [sn, w, m, s] of DOC_TABLE) {
    const got = transformSample(sn, 1)
    const gotM = transformSample(sn, 2)
    const gotS = transformSample(sn, 3)
    assert(
      got === w && gotM === m && gotS === s,
      `sn=${sn} → 弱=${got}/中=${gotM}/强=${gotS}（期望 ${w}/${m}/${s}）`,
    )
  }

  // clamp：>100 记为 100（f_output 外层钳制；sn 输入域为 0–100，下界不易触发）
  assert(transformSample(200, 1) === 100, `sn=200 弱被钳制到 100`)
  assert(transformSample(200, 2) === 100, `sn=200 中（130）被钳制到 100`)
  assert(transformSample(200, 3) === 100, `sn=200 强被钳制到 100`)

  // 序列级变换：长度不变、逐点一致
  const seq = [26, 40, 60, 0]
  const mid = transformSequence(seq, 2)
  assert(mid.length === seq.length, `transformSequence 长度不变`)
  assert(
    mid.every((v, k) => v === transformSample(seq[k], 2)),
    `transformSequence 与逐点 transformSample 一致`,
  )

  // 槽位多曲线：弱=原始透传、中/强为变换；off 无曲线输出（由 UI 关闭叠加）
  const slot = { index: 0, name: 't', rows: [[26, 40, 60, 0, 0, 0, 0, 0]] }
  const curves = slotLevelCurves(slot)
  assert(curves.weak.length === curves.medium.length && curves.medium.length === curves.strong.length, `弱/中/强 三曲线等长`)
  assert(curves.weak.length === 8 * 5, `单页 8 秒 → 40 个 200ms 采样`)
  assert(curves.strong.every((v, k) => v === transformSample(curves.weak[k], 3)), `强曲线 = 弱曲线逐点 level3 变换`)

  console.log('  完成：强度变换（弱/中/强）文档示例表 / clamp / 多曲线 冒烟通过')
}

main()
