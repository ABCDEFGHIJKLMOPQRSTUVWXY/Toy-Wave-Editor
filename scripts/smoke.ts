/**
 * 领域层冒烟脚本（开发/验收用，非测试框架）：
 * 1) 解析 samples/摇摆波形信息json.txt
 * 2) 校验 12 槽完整、无字段丢失、空槽正确
 * 3) 导出 → 再导入 → 断言语义等价
 * 运行：npx tsx scripts/smoke.ts
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseWaveformFile, serializeExport } from '../src/domain/parser'
import { cloneSlots, slotsEqual, WaveformSession } from '../src/domain/waveform'
import { hasExportErrors, validateExportSlots, countByLevel } from '../src/domain/validator'

const SAMPLE = fileURLToPath(
  new URL('../samples/摇摆波形信息json.txt', import.meta.url),
)

function assert(cond: unknown, msg: string): void {
  if (!cond) {
    console.error(`✗ FAIL: ${msg}`)
    process.exit(1)
  }
  console.log(`✓ ${msg}`)
}

function main(): void {
  const text = readFileSync(SAMPLE, 'utf8')
  const result = parseWaveformFile(text)

  assert(result.ok, `解析成功（无致命错误）`)
  if (!result.ok) {
    console.error(result.fatal)
    process.exit(1)
  }
  assert(result.channelType === 'swing', `dataType = swing`)
  assert(result.hasWrapper === true, `识别外层 data 包装`)
  assert(result.slots.length === 12, `槽位数 = 12`)

  const summary = result.slots
    .map((s) => `${s.index + 1}:${s.name || '(空)'}[${s.rows.length}页]`)
    .join('  ')
  console.log('  槽位概览:', summary)

  const named = result.slots.filter((s) => s.name !== '')
  const empties = result.slots.filter((s) => s.name === '')
  assert(named.length === 9, `具名槽位 = 9（实际 ${named.length}，与样例一致）`)
  assert(empties.length === 3, `空槽位 = 3（实际 ${empties.length}，与样例一致）`)

  let valueCount = 0
  let badValues = 0
  const totalPages = result.slots.reduce((n, s) => n + s.rows.length, 0)
  result.slots.forEach((s) => {
    assert(s.rows.length <= 4, `槽位 ${s.index + 1} 页数 ≤ 4`)
    s.rows.forEach((row) => {
      assert(row.length === 8, `槽位 ${s.index + 1} 每行 8 个值`)
      row.forEach((v) => {
        if (!(v >= 0 && v <= 100)) badValues++
        valueCount++
      })
    })
  })
  assert(badValues === 0, `全部 ${valueCount} 个控制点值均在 0–100（异常 ${badValues} 个）`)
  console.log(`  共 ${totalPages} 页、${valueCount} 个控制点值，范围校验通过`)

  // 校验提示仅为 info/warning 级别的预期项，且不应阻止导出
  const exportIssues = validateExportSlots(result.slots)
  const level = countByLevel(exportIssues)
  console.log(`  导出校验: error=${level.error} warning=${level.warning} info=${level.info}`)
  assert(!hasExportErrors(exportIssues), `导出校验无 error（样例可直接导出）`)

  // 会话导出 → 再导入 → 语义等价
  const root = JSON.parse(text) as Record<string, unknown>
  const session: WaveformSession = {
    fileName: '摇摆波形信息json.txt',
    channelType: 'swing',
    hasWrapper: true,
    root,
    slots: cloneSlots(result.slots),
    savedSlots: cloneSlots(result.slots),
    dirty: false,
  }

  const outText = serializeExport(session)
  const round = parseWaveformFile(outText)
  assert(round.ok, `导出文本可再次解析`)
  assert(slotsEqual(result.slots, round.slots), `导出→再导入 槽位语义等价`)

  // 外层包装与元数据保留
  const out = JSON.parse(outText) as Record<string, unknown>
  assert(out['code'] === 200 && out['message'] === 'Success', `wrapper code/message 保留`)
  assert(typeof out['timestamp'] === 'number', `顶层 timestamp 保留`)
  const data = out['data'] as Record<string, unknown>
  assert(data['id'] === 164 && data['deviceModel'] === 'default', `data 元数据(id/deviceModel) 保留`)
  assert(data['waveType'] === '1' && data['userId'] === 117, `data 元数据(waveType/userId) 保留`)
  assert(data['dataType'] === 'swing', `dataType 保留`)
  assert(Array.isArray(data['optionalWaveformsData']), `optionalWaveformsData 为数组`)

  // 紧凑名称键：仅非空槽占键（真实样例 9 键），空槽不占键
  const waveKeys = Object.keys(data).filter((k) => /^waveform\d+$/.test(k))
  assert(waveKeys.length === 9, `导出 waveform 名称键数 = 9（紧凑、与样例一致）`)
  const owd = data['optionalWaveformsData'] as Array<Record<string, unknown>>
  assert(owd.length === 12, `optionalWaveformsData 项数 = 12`)
  const emptySlot = owd[3]
  assert(
    emptySlot['waveformName'] === '' &&
      Array.isArray(emptySlot['sliderValue']) &&
      (emptySlot['sliderValue'] as unknown[]).length === 0,
    `空槽导出为 waveformName:"" 且 sliderValue:[]`,
  )

  // 归一化规则
  console.log('  完成：领域层导入/导出/往返/元数据保留 冒烟通过')
}

main()
