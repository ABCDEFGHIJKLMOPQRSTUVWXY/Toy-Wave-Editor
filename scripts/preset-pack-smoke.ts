/**
 * 预设包冒烟脚本（开发/验收用，非测试框架）：
 * 1) 读取 samples/wave.json（{ swing: [12], vibration: [12] } 预设包）
 * 2) detectPresetPack → 应识别出 swing + vibration
 * 3) 对每个通道 presetPackItems → slotsFromPresetItems → 12 槽、全具名、行/值域合法
 * 4) 反解每个槽位 sliderValue（去前置 0 起始停位、去尾部补 0）应与源 Signal 完全一致（无损）
 * 运行：npx tsx scripts/preset-pack-smoke.ts
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  detectPresetPack,
  presetPackItems,
  slotsFromPresetItems,
} from '../src/domain/parser'
import { POINTS_PER_PAGE } from '../src/domain/waveform'
import { hasExportErrors, validateExportSlots } from '../src/domain/validator'

const FILE = fileURLToPath(new URL('../samples/wave.json', import.meta.url))

function assert(cond: unknown, msg: string): void {
  if (!cond) {
    console.error(`✗ FAIL: ${msg}`)
    process.exit(1)
  }
  console.log(`✓ ${msg}`)
}

interface RawSignalItem {
  name: string
  data: { Signal: number[] }
}

function main(): void {
  const text = readFileSync(FILE, 'utf8')
  const pack = JSON.parse(text) as { swing: RawSignalItem[]; vibration: RawSignalItem[] }

  const channels = detectPresetPack(text)
  assert(
    channels.length === 2 && channels.includes('swing') && channels.includes('vibration'),
    `detectPresetPack 识别双通道（swing/vibration，实际 ${channels.join('、')}）`,
  )
  // 普通通道文件不应被误判为预设包
  assert(detectPresetPack(JSON.stringify({ dataType: 'swing' })).length === 0, `普通通道文件不被误判为预设包`)

  for (const ch of channels as Array<'swing' | 'vibration'>) {
    const source = pack[ch]
    const items = presetPackItems(text, ch)
    assert(items !== null && items.length === source.length, `${ch}: presetPackItems 取到 ${items?.length ?? 0} 个波形`)

    const { slots, issues } = slotsFromPresetItems(items ?? [])
    assert(slots.length === 12, `${ch}: 槽位数 = 12`)
    assert(slots.every((s) => s.name !== ''), `${ch}: 12 槽全部具名`)
    assert(slots.every((s) => s.rows.length >= 1 && s.rows.length <= 4), `${ch}: 每槽 1–4 页`)
    assert(slots.every((s) => s.rows.every((r) => r.length === POINTS_PER_PAGE)), `${ch}: 每行 8 个值`)

    let values = 0
    let outOfRange = 0
    slots.forEach((s) => s.rows.forEach((r) => r.forEach((v) => { values++; if (!(v >= 0 && v <= 100)) outOfRange++ })))
    assert(outOfRange === 0, `${ch}: 全部 ${values} 个控制点值在 0–100`)

    const exportIssues = validateExportSlots(slots)
    const errs = exportIssues.filter((i) => i.level === 'error')
    assert(!hasExportErrors(exportIssues), `${ch}: 导出校验无 error（错误 ${errs.length} 条）`)

    // 无损反解：去前置 0 起始停位、去尾部补 0 后应与源 Signal 一致
    const issuesBySlot = issues.filter((i) => i.level === 'error')
    assert(issuesBySlot.length === 0, `${ch}: 无 error 级提示（实际 ${issuesBySlot.length} 条）`)
    const names = source.map((w) => w.name)
    assert(
      slots.every((s) => s.name === names[s.index]),
      `${ch}: 槽位名称顺序与源一致`,
    )
    let lossless = true
    let firstBad = ''
    source.forEach((w, i) => {
      const flat = slots[i].rows.flat()
      const body = flat.slice(1) // 去掉行首 0 起始停位
      while (body.length > 0 && body[body.length - 1] === 0) body.pop() // 去尾部补 0
      if (body.length !== w.data.Signal.length || body.some((v, k) => v !== w.data.Signal[k])) {
        lossless = false
        firstBad = `${w.name}(源 ${w.data.Signal.length}，反解 ${body.length})`
      }
    })
    assert(lossless, `${ch}: 槽位编码→反解 与源 Signal 完全一致（无数据丢失）${firstBad}`)
    console.log(`  ${ch}: 12 波形槽位转换与无损校验通过（含 ${issues.length} 条提示，非 error）`)
  }

  console.log('  完成：预设包识别 / 双通道槽位转换 / 无损 冒烟通过')
}

main()
