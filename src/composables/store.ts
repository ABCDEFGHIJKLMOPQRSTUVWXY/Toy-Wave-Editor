/**
 * 全局唯一 store 单例：各组件直接引用，避免逐层 prop/inject。
 */
import { useWaveformFile } from './useWaveformFile'
import type { WaveformStore } from './useWaveformFile'

export const store: WaveformStore = useWaveformFile()
