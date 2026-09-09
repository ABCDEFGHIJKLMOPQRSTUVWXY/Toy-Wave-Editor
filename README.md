# OMAO 波形可视化编辑器

OMAO 波形配置的本地可视化编辑与桌面工具：支持导入、分析、编辑、预览、校验和导出 `optionalWaveformsData` 波形载荷。

当前界面采用深色工业控制台风格，使用炭黑底色、冷青网格、琥珀色操作强调和轻量状态动效，适合长时间编辑波形数据。

## 特性

- 本地优先：无后端、无账号、无 BLE，解析、校验和序列化均在本地完成。
- 双通道支持：`swing` 摇摆、`vibration` 震动。
- 12 个波形槽位：支持选中、改名、清空和状态查看。
- SVG 波形编辑：拖拽控制点、方向键微调、数值输入、撤销/重做。
- 只读信号叠加：200ms 设备侧插值曲线、强度档预览和播放游标。
- 实时数据面板：当前槽位统计、JSON 预览、导入/导出校验结果。
- 文件操作：JSON 文件导入、拖拽导入、粘贴导入和 JSON 导出。
- 桌面应用：基于 Electron 打包为 macOS、Windows、Linux 应用。

## 技术栈

- Vue 3 + TypeScript
- Vite
- Electron + electron-builder
- 手写 SVG 波形画布
- 不依赖大型 UI 或图表库

## 环境要求

- Node.js 18 或更高版本
- npm 9 或更高版本
- 开发网页端不需要 Rust
- 构建桌面版需要 Electron 依赖；首次安装需要网络

## 网页端开发

安装依赖：

```bash
npm install
```

如果本机全局 npm 缓存存在权限问题，可以使用项目内缓存：

```bash
npm install --cache .npm-cache
```

启动开发服务器：

```bash
npm run dev
```

默认地址：<http://localhost:5173>

构建并预览生产版本：

```bash
npm run build
npm run preview
```

## 桌面版开发与打包

### 启动桌面版

```bash
npm run desktop:dev
```

该命令会先执行 Vite 构建，再由 Electron 加载 `dist/index.html`。

### 生成安装包

```bash
npm run desktop:build
```

electron-builder 会根据当前操作系统生成对应产物：

- macOS：`.dmg`、`.zip`
- Windows：NSIS 安装程序 `.exe`
- Linux：`.AppImage`

输出目录为：

```text
dist/
```

当前 macOS Apple Silicon 构建示例：

```text
dist/OMAO Wave Editor-0.1.0-arm64.dmg
dist/OMAO Wave Editor-0.1.0-arm64-mac.zip
```

在 Intel Mac 上构建：

```bash
npm run build
npx electron-builder --mac dmg zip --x64
```

### macOS 签名说明

当前打包默认关闭代码签名，适合本地测试。首次打开未签名应用时，macOS 可能提示“无法验证开发者”，可以右键应用并选择“打开”。

正式分发时，建议配置 Apple Developer ID、代码签名和公证流程。

### 自定义图标

当前使用 Electron 默认图标。后续可以在 `package.json` 的 `build.mac.icon`、`build.win.icon` 和 `build.linux.icon` 中配置平台图标。

## 功能说明

### 导入与新建

- 顶部「导入 JSON」选择 `.json` 或 `.txt` 文件。
- 直接将 JSON 文件拖入窗口。
- 使用「粘贴」导入 JSON 文本。
- 使用「新建」选择「摇摆 / 震动」和「空模板 / 内置预设」。
- 识别到双通道预设包时，会先选择要打开的通道。

### 波形编辑

- 每秒一个控制点。
- 每页 8 个控制点。
- 每个槽位最多 4 页，即 32 秒。
- 拖拽圆点修改数值。
- 使用方向键移动选中点，`Delete` / `Backspace` 将点清零。
- 右上角数值输入支持直接修改。
- 「新增页」和「删末页」只操作当前槽位。

### 导出校验

导出前会检查：

- 槽位名称是否重复。
- 名称是否超出长度限制。
- 槽位是否存在名称但没有数据。
- 控制点值是否超出范围。
- `optionalWaveformsData` 是否保持 12 项。

存在 error 级问题时会阻止导出。

### 强度预览

- 档位：关 / 弱 / 中 / 强（默认「弱」，即原样透传基准）。
- 弱：`sn`（原样透传）；中：`sn/2 + 30`；强：`(sn/4+10)×4 = sn + 40`（钳制 0–100）。
- 开启（弱/中/强）时画布叠加显示三条对比曲线，当前档高亮；「关」仅显示原始波形。
- 档位为视图级预览状态，不写入导出 JSON。

## 数据规则

- 每个文件对应一个通道：`dataType: swing | vibration`。
- `optionalWaveformsData` 固定为 12 项。
- 空槽导出为 `waveformName: ""` 与 `sliderValue: []`。
- `waveform1..N` 使用非空槽名称的紧凑序列，空槽不占键。
- 控制点合法值为 `0` 或 `15–100`。
- 编辑和保存时会归一化：`<=7 → 0`、`8–15 → 15`、`>100 → 100`。
- 导入既有数据时，`1–14` 会提示但不会自动改写。
- 名称最长 10 个字符，同一通道内不能重名。

## 测试与校验

类型检查和生产构建：

```bash
npm run build
```

领域层冒烟测试：

```bash
npm run smoke
npm run smoke:preset
npx tsx scripts/strength-smoke.ts
```

Store 层测试脚本：

```bash
npx tsx scripts/store-smoke.ts
```

测试覆盖导入、导出、预设包转换、元数据保留、空槽处理、校验和数据往返一致性。

## 项目结构

```text
src/
├── domain/                       # 波形解析、校验、插值、量化、预设
├── composables/                  # 文件状态和全局 store
├── features/
│   ├── file-bar/                 # 导入、新建、粘贴、导出
│   ├── slot-list/                # 12 个槽位
│   ├── waveform-editor/          # 波形画布和编辑交互
│   └── json-preview/             # JSON、统计和校验面板
└── style.css                     # 全局主题和终端视觉系统

electron/
└── main.cjs                      # Electron 主进程
```

## 样例与参考文档

- [`samples/摇摆波形信息json.txt`](samples/摇摆波形信息json.txt)：真实摇摆载荷和预设快照来源。
- [`samples/wave.json`](samples/wave.json)：基础 JSON 样例。
- [`samples/wave.txt`](samples/wave.txt)：文本格式样例。
- [`plans/波形可视化编辑器开发计划.md`](plans/波形可视化编辑器开发计划.md)：编辑器总开发计划。
- [`plans/强中弱强度预览开发计划.md`](plans/强中弱强度预览开发计划.md)：强度变换预览子计划（对齐参考 §6）。
- [`doc/波形可视化编辑器开发大纲.md`](doc/波形可视化编辑器开发大纲.md)：实现大纲。
- [`doc/OMAO波形配置_波形可视化编辑器参考.md`](doc/OMAO波形配置_波形可视化编辑器参考.md)：数据参考。

## 当前假设

1. 强度档预览已按《参考文档》§6「强/中/弱 变换」落地（见 [`plans/强中弱强度预览开发计划.md`](plans/强中弱强度预览开发计划.md)）：档 = 关/弱/中/强；弱=`sn` 透传、中=`sn/2+30`、强=`(sn/4+10)×4 = sn+40`，对每个 200ms 采样点独立作用并统一 `clamp(0–100)`；开启时画布同时叠加 弱/中/强 三条对比曲线、当前档高亮，「关」仅显示原始波形。实现见 [`src/domain/interpolation.ts`](src/domain/interpolation.ts)。
2. 控制点位于整数秒，相邻整秒点之间按 200ms 线性插值并取整裁剪。
3. 真实样例中的具名槽位通常以 0 值作为起始停位；震动转换模板默认不额外补充该占位。
