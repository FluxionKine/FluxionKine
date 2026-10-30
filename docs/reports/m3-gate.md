# M3 Gate 报告

- 里程碑：M3 — Morph、ColorPlan、TransformPlan
- 日期：2026-10-30
- 结论：**通过**（4 项检查全绿；1 项预算调整已记录理由）

## 检查项

| # | 检查 | 结果 | 证据 |
|---|---|---|---|
| 1 | `npm run check` 通过 | ✅ | typecheck 5/5 工作区；**406 通过 + 3 跳过**；depcheck 99 modules、0 违规 |
| 2 | `morph` 体积实测（排除 core、geometry）≤ 10 KB | ✅ | **1.56 kB** min+gzip（预算 10 kB） |
| 3 | 不变量测试全部通过；语料形变扫描报告存在 | ✅ | M3-03 用 6 组手写夹具、37 个不变量用例；语料扫描见 [morph-corpus.md](morph-corpus.md) |
| 4 | 依赖检查：morph 只依赖 core、geometry | ✅ | `.dependency-cruiser.cjs` 通过；`dependencies` 只有两个 workspace 引用；`lib` 仅 ES2022 |

## 交付内容

| 任务 | 模块 | 说明 |
|---|---|---|
| M3-01 | `morph/src/planner.ts`、`plan.ts`、`cache.ts` | 解析 → 采样 → 匹配 → 对齐 → 兜底的完整流水线；全部昂贵计算在规划期完成；64 项 LRU 缓存（键 = 两个输入串 + 解析后的选项），`Shape` 输入不缓存（按引用可变） |
| M3-02 | `morph/src/serialize.ts`、`format.ts` | 逐点 `from·(1-t) + to·t` 一次遍历完成插值与格式化；输出 `M x y L x y … Z`；格式化按 ADR-010（四舍五入 → 最短形式），确定性且可被 `parsePathData` 往返解析 |
| M3-03 | `morph/test/invariants.test.ts` | 37 个用例：精度 12 下端点误差 ≤ 1e-9、任意 `t` 输出合法且闭合、线性插值的包围盒性质、精度 3 的舍入精确 |
| M3-04 | `morph/test/corpus.test.ts` | opt-in 语料扫描：21 个分类、63 对、315 帧、**0 失败** |
| M3-05 | `core/src/plans/color.ts` | `#rgb/#rgba/#rrggbb/#rrggbbaa/rgb()/rgba()`；颜色名、`hsl()`、`oklch()` 类型化拒绝；gamma 编码 sRGB 线性插值；超界外推后钳制；输出 `rgba(r, g, b, a)` |
| M3-06 | `core/src/plans/transform.ts`、`types.ts` | `Transform2D` 逐分量线性插值，`scale` 钳制 ≥ 0，旋转**不做最短路径**（350°→10° 在 0.5 处经过 180°，由测试固定）；`toCssTransform` 输出固定格式 |
| M3-07 | `benchmarks/*.bench.ts`、`results.md` | 见下 |

## 基准（`benchmarks/results.md`）

| 项 | 中位数 | 备注 |
|---|---:|---|
| `createMorphPlan`（线边图标，7 轮廓 × 64 点） | 0.123 ms | 32 采样 0.102 ms |
| `createMorphPlan`（曲线型图标，7 × 48 三次段） | 2.663 ms | p99 4.708 ms —— 规划值得缓存 |
| 缓存命中 | 0.8 µs | — |
| `MorphPlan.sample(t)`（7 × 64 点） | 0.132 ms | p99 0.299 ms，约 **0.8%** 的 16.7 ms 帧 |
| `motionValue.set` / `NumberPlan.sample` | < 100 ns | **低于计时器分辨率**，`results.md` 如实写明而不是报一个 0 |

## 预算调整（需记录理由）

`core` 的 limit 由 **3.5 kB → 3.8 kB**。3.5 kB 是由 M1 切片（调度器 + 驱动 + 单个 Plan）
棘轮出来的；M3 增加了两个完整的 Plan 家族（含 CSS 颜色解析器与 CSS 序列化器），实测
**3.62 kB**，超出 115 B。可行的压缩手段实测只能回收 77 B（且要削减错误信息可读性），
因此提高 limit。ARCHITECTURE 中的 **5 kB 架构上限未动**，理由已同步写入 ARCHITECTURE。

## 未验证项（如实标注）

1. **生产构建下的基准数字**：全部计时在 Vitest 的模块运行器内完成，未在打包产物中复测。
2. **逐帧分配次数**：架构目标是"数字路径零分配"，但本次未可靠测量分配，`results.md` 标注为"未验证"。
3. **多种子/多次运行的误差棒**：未做。
4. **语料形变的视觉质量**：M3-04 只断言不变量（合法、闭合、端点、无 NaN），没有逐对人工目检 63 对中间帧。Demo D 目检了手写的一对。
5. **非 Chrome 浏览器**、真机性能未测。
