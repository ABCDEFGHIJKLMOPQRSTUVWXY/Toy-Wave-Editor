/**
 * 组合逻辑（store）冒烟：导入 → 编辑/改名/页数上限 → 撤销/重做 → 导出 → 新建。
 * 不依赖 DOM。运行：npx tsx scripts/store-smoke.ts
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { store } from '../src/composables/store'

const SAMPLE = fileURLToPath(new URL('../samples/摇摆波形信息json.txt', import.meta.url))

function assert(cond: unknown, msg: string): void {
  if (!cond) {
    console.error(`✗ FAIL: ${msg}`)
    process.exit(1)
  }
  console.log(`✓ ${msg}`)
}

function main(): void {
  const text = readFileSync(SAMPLE, 'utf8')

  // 导入
  const imp = store.importText(text, 'sample.json')
  assert(imp.ok, '导入成功')
  assert(store.loaded.value, 'loaded = true')
  assert(store.slots.value.length === 12, '12 槽')
  assert(store.channelType.value === 'swing', 'channel = swing')
  assert(!store.dirty.value, '导入后 dirty = false')
  assert(store.exportIssues.value.filter((i) => i.level === 'error').length === 0, '导出校验无 error')

  // 羽毛轻扫 idx0 首行值
  const before = store.slots.value[0].rows[0][2]
  assert(before === 26, `槽位1(0,2) 初始值 = 26（实际 ${before}）`)

  // 离散设置（记历史 + 归一）
  store.setPointValue(0, 0, 2, 120)
  assert(store.slots.value[0].rows[0][2] === 100, '设置 120 → 归一裁为 100')
  assert(store.dirty.value, '编辑后 dirty = true')
  assert(store.canUndo.value, 'canUndo = true')

  store.undo()
  assert(store.slots.value[0].rows[0][2] === 26, '撤销后恢复 26')
  store.redo()
  assert(store.slots.value[0].rows[0][2] === 100, '重做后回到 100')

  // 归一化档位：5 → 0；12 → 15
  store.setPointValue(0, 0, 3, 5)
  assert(store.slots.value[0].rows[0][3] === 0, '5 → 0')
  store.setPointValue(0, 0, 3, 12)
  assert(store.slots.value[0].rows[0][3] === 15, '12 → 15')

  // 改名：槽位 1（空）改自定义；与「羽毛轻扫」重名应被拒
  assert(store.renameSlot(1, '  深海呼吸  ').ok === true, '改名去空白成功')
  assert(store.slots.value[1].name === '深海呼吸', '名称已去除首尾空白')
  const dupRes = store.renameSlot(1, '羽毛轻扫')
  assert(dupRes.ok === false, '重名被拒绝')

  // 页数上限
  const cap = store.addPage(0)
  assert(cap.ok === false, '羽毛轻扫已 4 页，新增页被拒')
  const rm = store.removeLastPage(0)
  assert(rm.ok === true, '删除末页成功（4 → 3 页）')
  assert(store.slots.value[0].rows.length === 3, '删页后为 3 页')

  // 导出
  const out = store.exportText.value
  assert(out.includes('"id": 164'), '导出保留 data.id')
  const parsed = JSON.parse(out) as Record<string, unknown>
  const data = parsed['data'] as Record<string, unknown>
  assert(data['dataType'] === 'swing', '导出 dataType')
  const owd = data['optionalWaveformsData'] as unknown[]
  assert(owd.length === 12, '导出 optionalWaveformsData = 12')

  // 新建震动空模板
  store.newEmpty('vibration')
  assert(store.loaded.value, '新建后 loaded')
  assert(store.channelType.value === 'vibration', '新建 channel = vibration')
  assert(store.slots.value.every((s) => s.name === '' && s.rows.length === 0), '震动空模板 12 空槽')
  assert(!store.dirty.value, '新建后 dirty = false')

  console.log('  完成：store 组合逻辑（导入/编辑/归一/撤销重做/改名/页管理/导出/新建）冒烟通过')
}

main()
