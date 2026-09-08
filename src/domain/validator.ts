/**
 * 校验规则（纯函数）。
 * 导出前校验：名称重复/超长/槽位数据与名称不一致等阻止导出并定位槽位；
 * 值域异常仅提示（1–14 导入不改写，保存该槽位时按规则归一）。
 */
import {
  EditableSlot,
  MAX_NAME_LEN,
  MAX_PAGES,
  POINTS_PER_PAGE,
  ValidationIssue,
} from './waveform'
import { isLegalValue } from './quantize'

function issue(
  level: ValidationIssue['level'],
  code: string,
  message: string,
  slotIndex: number | null = null,
): ValidationIssue {
  return { level, code, message, slotIndex }
}

/**
 * 校验 12 槽位是否可导出；返回全部提示（含 error 级别）。
 */
export function validateExportSlots(slots: EditableSlot[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const slotsArr = Array.isArray(slots) ? slots : []

  slotsArr.forEach((slot) => {
    const label = `槽位 ${slot.index + 1}`
    const hasName = slot.name.trim() !== ''
    const rowCount = slot.rows.length

    if (hasName && rowCount === 0) {
      issues.push(
        issue('error', 'name-without-data', `${label}：有名称但无数据行，导出前需补数据或清空该槽。`, slot.index),
      )
    }
    if (!hasName && rowCount > 0) {
      issues.push(
        issue('error', 'data-without-name', `${label}：有数据行但名称为空，导出前需命名或清空该槽。`, slot.index),
      )
    }
    if ([...slot.name].length > MAX_NAME_LEN) {
      issues.push(
        issue('error', 'name-too-long', `${label}：名称「${slot.name}」超过 ${MAX_NAME_LEN} 字符。`, slot.index),
      )
    }
    if (rowCount > MAX_PAGES) {
      issues.push(
        issue('error', 'rows-overflow', `${label}：数据行 ${rowCount} 超过上限 ${MAX_PAGES} 页。`, slot.index),
      )
    }

    slot.rows.forEach((row, r) => {
      if (row.length !== POINTS_PER_PAGE) {
        issues.push(
          issue('error', 'row-length', `${label} 第 ${r + 1} 行长度 ${row.length} 应为 ${POINTS_PER_PAGE}。`, slot.index),
        )
      }
      row.forEach((v) => {
        if (!Number.isFinite(v) || v < 0 || v > 100) {
          issues.push(
            issue('error', 'value-range', `${label} 含非法值 ${v}（超出 0–100）。`, slot.index),
          )
        } else if (!isLegalValue(v)) {
          issues.push(
            issue('info', 'value-out-of-step', `${label} 含值 ${v}（非 0 或 15–100 档位）：不改写原值；编辑该槽位保存时将归一。`, slot.index),
          )
        }
      })
    })
  })

  // 名称唯一性
  const seen = new Map<string, number>()
  slotsArr.forEach((slot) => {
    const name = slot.name.trim()
    if (name === '') return
    const prev = seen.get(name)
    if (prev !== undefined) {
      issues.push(
        issue('error', 'name-duplicate', `名称「${name}」在槽位 ${prev + 1} 与 ${slot.index + 1} 重复，导出被阻止。`, slot.index),
      )
    } else {
      seen.set(name, slot.index)
    }
  })

  return issues
}

/** 是否有 error 级别问题（阻止导出） */
export function hasExportErrors(issues: ValidationIssue[]): boolean {
  return issues.some((i) => i.level === 'error')
}

/** 统计各级别数量 */
export function countByLevel(issues: ValidationIssue[]): {
  error: number
  warning: number
  info: number
} {
  const c = { error: 0, warning: 0, info: 0 }
  issues.forEach((i) => {
    if (i.level === 'error') c.error++
    else if (i.level === 'warning') c.warning++
    else c.info++
  })
  return c
}
