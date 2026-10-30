# M2 Gate 报告

- 里程碑：M2 — Geometry（纯数学）
- 日期：2026-10-30
- 结论：**通过**（4 项检查全绿，无未通过项；2 项可选任务已明确取舍）

## 检查项

| # | 检查 | 结果 | 证据 |
|---|---|---|---|
| 1 | `npm run check` 通过 | ✅ | typecheck 干净；geometry 13 个测试文件 / **186 通过 + 2 跳过**；depcheck 77 modules、0 违规 |
| 2 | 语料解析报告存在，失败项全部有解释 | ✅ | [corpus-parse.md](corpus-parse.md)：6953 个文件，6545 纳入范围且 0 失败，407 个描边 + 1 个间接几何按 ADR-005 显式排除 |
| 3 | `npm run size` 中 geometry 实测值写入 `.size-limit.json`，不超过 8 KB | ✅ | 实测 **6.98 kB**（min+gzip），limit 棘轮至 7.5 kB，架构上限 8 kB |
| 4 | geometry 无 DOM 依赖，depcheck 通过 | ✅ | `tsconfig` 仅 `lib: ["ES2022"]`；源码无 DOM 全局；`dependencies` 为空 |

## 交付内容（M2-01 ～ M2-12）

| 任务 | 模块 | 说明 |
|---|---|---|
| M2-01 | `path/lexer.ts` | `M m L l H h V v C c S s Q q T t Z z`；粘性正则数字扫描器，Illustrator 紧凑写法（`-0.4-0.2`、`0.4.5`、`1e-3`）正确分列；`A/a` 抛 `UnsupportedPathCommandError`（带命令与偏移） |
| M2-02 | `path/normalize.ts` | 相对→绝对、`H/V→L`、`S` 反射、`Q` 精确升阶、`T` 链式、`Z` 闭合；孤立 `M` → 空轮廓 + `degenerate`，不抛错 |
| M2-03 | `primitives.ts` | `rect`（含圆角）、`circle`、`ellipse`（四段三次贝塞尔，κ=0.5522847498，顶点起、顺时针）、`polygon`、`polyline`、`line` |
| M2-04 | `shape.ts` | `parsePathData(d): Shape`，只接收几何，不碰 fill/stroke/transform |
| M2-05 | `measure/area.ts`、`measure/nesting.ts` | 三次曲线**精确**有符号面积（绿色定理闭式）；嵌套判定用边界内偏代表点（质心会把甜甜圈判反）；深度为奇 = 洞，与绕向互校，冲突标 `ambiguous` |
| M2-06 | `sample/resample.ts` | 定点弧长采样，`Float64Array` 交错 + `signedArea` + `arcLength`；误差上界 `Σ(控制多边形−弦) ≤ 1e-4 × 周长`，即 **0.01%**（卡要求 0.1%） |
| M2-07 | `measure/{bounds,perimeter,centroid}.ts` | 包围盒解析求三次极值；质心用 Gauss–Legendre 精确积分（扁平化版本在圆上漂移 1e-5）；周长与采样复用同一条折线 |
| M2-08 | `match/match.ts` | 外↔外、洞↔洞，不交叉；N ≤ 40 匈牙利算法，超出退化贪心并标记策略；代价 = 归一化质心距离 + 归一化面积差 |
| M2-09 | `align/align.ts` | 循环偏移 × 绕向搜索，最小平方距离和；搜索约束在**可容许**绕向，避免对称图形打平后绕向不一致 |
| M2-10 | `align/fallback.ts` | 多余轮廓收缩到最近已匹配轮廓的质心；无匹配目标时原地淡出（不瞬移到原点）；确定性、无 NaN |
| M2-11 | `tooling/corpus/` + `test/corpus.test.ts` | 正则扫描（不用 DOM）、manifest 容忍 BOM；语料用例通过 `FLUXIONKINE_REFERENCE_CORPUS` opt-in，CI 跳过；只输出计数，不落盘 |
| M2-12 | `test/fixtures/pairs.ts` | 六组手写夹具：圆↔方、三角↔五角星、甜甜圈、多↔多（同数量）、多↔少、退化；全部被测试实际使用 |

## 语料实测（详见 [corpus-parse.md](corpus-parse.md)）

- 6953 个 SVG；**6545** 纳入范围并成功解析；407 排除（描边，ADR-005 范围外）、1 排除（`<use>`/`<clipPath>`）；**失败 0**。
- 全量解析（含排除项）：56 307 条轮廓、1 698 208 个采样坐标，**非有限值 0**。
- 元素普查与 `manifest.json` 完全一致（path 23 967、图元 697）。
- 语料没有任何 `A/a`、`Q/q`、`T/t` 命令，也没有 `transform` 属性 —— ADR-005 的假设成立。

## 可选任务的取舍

- **M2-13 属性测试（fast-check）**：未采用。理由：定点采样、对齐幂等、面积符号这三类不变量已被确定性夹具 + 全量语料（56 307 条轮廓）覆盖，随机化测试的边际收益不足以引入一个新的 devDependency。若后续出现真实回归再引入。
- **对齐/匹配基准测试**：按卡要求留给 M3-07（规划成本 vs 帧成本），本里程碑不设阈值门禁。

## 未验证项（如实标注）

1. **对齐性能未计时**：`alignContours` 是 O(2·n²) 带早停，N=64 的实数留给 M3-07。
2. **超出 N=40 的贪心策略只做了正确性测试**，未做与匈牙利解的代价对比（大 N 下无参考最优解）。
3. **属性测试未做**（见上）。
4. **非 Chrome 浏览器**、真机性能未测（纯数学包，无 UI 面）。

## 与 M3 的衔接

- `MatchResult` 已返回 `fromNesting`/`toNesting`，M3 的规划流水线不需要重算洞判定。
- 采样输出与序列化契约（[ADR-010](../adr/010-number-serialization.md)）已对齐：M3-02 的运行时序列化器使用同一套「四舍五入 + 最短形式」规则，精度档位 3 位小数。
