# M1 Gate 报告

- 里程碑：M1 — Core + 最小 DOM 绑定 + Demo A
- 日期：2026-10-30
- 结论：**通过**（6 项检查全绿，无未通过项，1 项偏差已记录）

## 检查项

| # | 检查 | 结果 | 证据 |
|---|---|---|---|
| 1 | `npm run check`（typecheck + test + depcheck） | ✅ | typecheck 5/5 工作区；`vitest` 25 个测试文件 / **295 通过 + 2 跳过**（语料用例按设计 opt-in）；depcheck 77 modules、0 违规 |
| 2 | `npm run size` 通过，实测值写入 `.size-limit.json` | ✅ | core **3.08 kB** / limit 3.5 kB；dom **311 B** / limit 4 kB；geometry 6.98 kB / 7.5 kB；morph 0 B / 10 kB |
| 3 | ADR-006 / 007 / 008 已写入 `docs/adr/` | ✅ | [006-scheduler](../adr/006-scheduler.md)、[007-spring](../adr/007-spring.md)、[008-easing](../adr/008-easing.md)（另加 [010](../adr/010-number-serialization.md) 序列化契约） |
| 4 | ARCHITECTURE.md 与实际公共 API 一致 | ✅ | 新增「Public API (v0.1)」小节、`onComplete` 语义、`types.ts` 叶子模块规则；与实现逐条核对 |
| 5 | Demo A 在浏览器中可用（M1-12 证据） | ✅ | 见下节；截图在 `docs/evidence/m1/` |
| 6 | API 与依赖审查 | ✅ | 见「API 审查」小节 |

## M1-12 浏览器验证（Demo A）

构建产物由 `vite preview` 在 `http://localhost:4173/` 提供，Chrome DevTools 协议驱动。

### 视口与布局

| 视口 | `scrollWidth === innerWidth` | 溢出元素 | 文本裁切 | h1 字号 |
|---|---|---|---|---|
| 390 × 844 (DPR 2, mobile) | ✅ 390 | 0 | 0 | 32 px |
| 768 × 1024 | ✅ 768 | 0 | 0 | 41.5 px |
| 1440 × 900 | ✅ 1440 | 0 | 0 | 56 px |

唯一的 `left: -1px` 元素是 `.sr-only` 状态播报（屏幕阅读器专用，视觉隐藏是预期行为）。

### 控制台

`list_console_messages` → **0 条消息**（连 warning 都没有）。

### 交互（点击 → 飞行中打断）

| 观测 | 值 |
|---|---|
| 打断时的值 | 193.6 px（第 134 ms，`driver = SPRING`） |
| 打断后头几帧 | 202.0 → 197.0 → 186.3 → 172.2 → 156.4 → 140.3 → 124.5 → 109.4 |
| 方向反转次数 | 1（先顺惯性越过 202 再折返，**没有**瞬间反向） |
| 单帧最大位移 | 23.5 px（无跳变） |
| 最终状态 | 0.0 px，`driver = IDLE` |
| 数值读数 vs 圆点 `left` | 一致（`|v - left| < 0.6 px`） |

第一段 193.6 → 202.0 的"惯性前冲"正是 ADR-003 速度继承的可见证据：新弹簧继承了被打断瞬间的速度，所以是弯折而不是重启。

### 对比度（computed style 实测）

| 元素 | 字号 | 对比度 |
|---|---:|---:|
| h1 | 32 px | 16.68:1 |
| 导语 | 14 px | 7.04:1 |
| 阶段标题 / 提示 / 标签 / note | 11 px | 6.64:1 |
| 读数数值 | 18 px | 15.72:1 |
| colophon | 11 px | 7.04:1 |

全部 ≥ 4.5:1（AA 正文要求）。最小功能性字号 11 px；仅剩的 2 处 10 px 是 `aria-hidden` 的 A/B 轨道端点标记（纯装饰）。

### 确定性设计门禁

`frontend_design_gate`（62 条规则，不使用模型）：

| 视口 | verdict | primary | advisory |
|---|---|---:|---:|
| 390×844 | **clean** | 0 | 0 |
| 768×1024 | **clean** | 0 | 0 |
| 1440×900 | **clean** | 0 | 0 |

## API 审查

导出面（`npm run build` 后 `dist/index.d.ts` 与快照测试共同锁定）：

| 包 | 运行时导出 |
|---|---|
| `@fluxionkine/core` | `motionValue`、`spring`、`tween`、`createNumberPlan`、`bind`、`getDefaultScheduler`、`ManualScheduler`、`BrowserScheduler`（8 个）+ 12 个类型 |
| `@fluxionkine/dom` | `bindStyle`(+`BindStyle`、`BindStyleOptions`、`BindAttribute`) |
| `@fluxionkine/geometry` | `parsePathData`、primitive→path、`resampleContour`、measure / match / align / fallback 系列 |

依赖方向核验：

- core / geometry / morph 的 `tsconfig` 只有 `lib: ["ES2022"]`，编译期无 DOM；
- `requestAnimationFrame` 只出现在 `packages/core/src/scheduler/browser.ts`（通过 `globalThis` + 局部类型）；
- 源码里没有 `document.` / `window.` / `navigator.` / `localStorage` 访问；
- `dom` 不依赖 `morph`（depcheck 通过，源码仅注释提及）；
- 运行时第三方依赖为零（`dependencies` 只有 workspace 互引）。

## 偏差记录

1. **`.size-limit.json` 采用棘轮式 limit**（core 3.5 kB / geometry 7.5 kB），而 ARCHITECTURE 表格保留 5 / 8 KB 作为架构上限。理由与规则写进 ARCHITECTURE「Packages」小节与 CONTRIBUTING 规则 6：调高 limit 需要在 PR 说明理由，改造架构上限需要 ADR。
2. **tween 默认缓动为 `ease-out`**（任务卡未规定默认曲线）——记录在 ADR-008 §3。
3. **`onComplete` 定义在 `DriverOptions` 上**（原卡要求"扩展并说明"）——已更新 ARCHITECTURE。
4. **M1-08 的生产分支未做单元测试**：`DEV` 是模块级常量，vitest 以 `NODE_ENV=test` 运行，只能覆盖开发分支；生产分支（返回 `NaN`）通过代码审查 + ADR-006 附录 A 记录，未产出 `NODE_ENV=production` 的构建。**如实标注为未验证。**
5. **真实 `requestAnimationFrame` 未在浏览器中直接验证**：`BrowserScheduler` 的测试用计数假 RAF；浏览器侧只验证了 Demo A 的整体行为（其中确实跑了真 RAF，但没有独立的调度器级断言）。
6. **仅 Chrome**，未验证 Firefox / Safari；减动效通过 Playwright 媒体模拟验证，未在真机 iOS/Android 上验证。

## 未纳入本 Gate

- M4 才要求的 attribute / transform 绑定、Demo B/C/D；
- 手势、拖拽、滚动（ROADMAP「Not in v0.1」）。
