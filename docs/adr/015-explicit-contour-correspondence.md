# ADR-015: 显式轮廓对应——让设计意图控制形变

- Status: Proposed
- Date: 2026-10-31
- 兑现任务卡：内部计划 v2 §Q0（`docs/tasks/icon-set-plan-v2.md`，本地文档，不入库）
- 上位文档：ADR-004（包边界）、ADR-005（形变范围）、ADR-009（输出形态）、ADR-010（数字序列化）、ADR-014（图标集）

## Context

形变引擎一直是**全自动配对**的：

- `createMorphPlan` 只接受 `samples / precision / sampling / output`，完全不看调用方是否知道对应关系；
- `prepareMorph` 每次规划都调用 `matchContours`（`packages/morph/src/planner.ts:73`），按质心距离与面积差做指派，再把多余的轮廓交给 `collapseSurplus` 收缩；
- 图标侧的 `manifest.json` 里有 `contourMap`，但它**只被校验器拿去和匹配结果比对**，形变本身从不读它。

于是"设计意图"与"实际渲染"是两条互不相干的线。试点复核（v2 §0.1）把这一点量化为两个可见的坏帧：

- **menu → close**：意图是中间那条收缩消失，实际是底部那条收缩，中间帧能看到它拖过正在旋转的那条；
- **eye → eye-off**：瞳孔被 `classifyContours` 判成"洞组"成员（重叠并集里它的代表点落在别的轮廓内，ADR-014 D-01 已经记录过这个陷阱），于是瞳孔淡出，而意图是保持不动、让斜杠长出来。

同时 `contourMap` 的数据模型只写了"源轮廓去哪里"（`{ from, to }`），表达不了"目标侧新出现的轮廓"：`play → pause` 的第二条竖条、`eye → eye-off` 的斜杠都不在表里，校验器也没报——完整性规则只检查了源侧。

本 ADR 只做一件事：**给引擎加一个可选的对应表**，让调用方可以声明配对、消失、出现三种状态。不做旋转插值（见 Future work），不改 `core` / `geometry` / `dom` 的公开 API，不传这个字段时**行为与输出逐字节不变**。

## Decision

### 1. 新字段：`MorphOptions.correspondence`

在 `@fluxionkine/morph` 的 `MorphOptions` 上新增**一个**可选字段，除此之外公开 API 不变：

```ts
type ContourLink =
  | { readonly from: number; readonly to: number }   // 配对
  | { readonly from: number; readonly to: null }     // 源轮廓消失
  | { readonly from: null; readonly to: number };    // 目标轮廓出现

interface MorphOptions {
  // …既有字段…
  readonly correspondence?: readonly ContourLink[];
}
```

**三态链接**的语义：

| 状态 | 索引 | 形变表现 |
|---|---|---|
| 配对 | `from: i, to: j` | 两条真实轮廓互相插值，起点与绕向由 `alignContours` 对齐（`from` 作锚） |
| 消失 | `from: i, to: null` | 第 `i` 条轮廓收缩成一个点（§3），`t = 1` 时不可见 |
| 出现 | `from: null, to: j` | 第 `j` 条轮廓从一个点长出来（§3），`t = 0` 时不可见 |

### 2. 提供该字段时**完全跳过** `matchContours`

`prepareMorph` 看到 `correspondence` 就直接走显式分支：不调用 `matchContours`，也不调用 `classifyContours`。后者是 ADR-014 D-01 记录过的坑——重叠并集里的轮廓会被判成洞——显式路径干脆不需要它，因为"谁是洞"由图标侧的角色元数据决定，与形变配对无关。

不提供该字段时，规划路径与 ADR-015 之前**逐字节相同**（§6 的硬门禁）。

### 3. 塌缩目标：收缩到**自身质心**

消失 / 出现的轮廓沿用现有的回退原语 `collapseToPoint`（ADR-005 的 fallback 家族），目标点取**该轮廓自身的质心**。

评估过的另一种做法是"收缩到表里最近的同类伙伴"（即自动路径 `collapseSurplus` 的行为：同类 = outer/hole 分类相同）。用三个形变对在 `t = 0.5` 实测（8× 超采样 nonzero 覆盖面积、单位化最大点位移，量纲见 §7）：

| 形变对 | 方案 | 收缩目标 | 目标位移 | t=0.5 覆盖 | inkRatio |
|---|---|---|---:|---:|---:|
| menu → close | 自身质心 | (12.00, 12.00) | 0.00 | 81.89 | 0.9767 |
| menu → close | 最近同类伙伴 | (12.00, 12.00) | 0.00 | 81.89 | 0.9767 |
| eye → eye-off | 自身质心 | (12.00, 12.00) | 0.00 | 88.84 | 0.9000 |
| eye → eye-off | 最近同类伙伴 | (12.00, 12.00) | 0.00 | 88.84 | 0.9000 |
| play → pause | 自身质心 | (15.00, 12.00) | 0.00 | 64.86 | 0.9348 |
| play → pause | 最近同类伙伴 | (11.34, 12.00) | **3.66** | **60.45** | **0.8713** |

**实测结论**：计划点名的两个形变对**两种方案完全等价**——因为这 24 个图标都以 (12, 12) 为中心对称，消失/出现的轮廓自身质心恰好与"最近的同类伙伴"质心重合（menu 的中间条 (12,12) 与 close 两条斜杆的质心 (12,12)；斜杠 (12,12) 与瞳孔 (12,12)）。真正的区别只在非对称的情况出现，`play → pause` 就是：`partner` 方案把新长出来的右竖条拉向三角形的质心 (11.34, 12)，位移 3.66 单位，中间帧覆盖面积比线性插值低 13%（0.8713），并且右竖条在生长过程中明显脱离它的最终位置。

**选定"收缩到自身质心"**，理由：

1. 在两种方案**有别**的形变对上，自身质心明显更好：中间帧覆盖更接近线性插值，最大点位移更小。
2. 位置不变性：把图标的某个构件挪个位置，不会改变它"就地消失"这件事；也不会因为另一侧改了一行对应表就改变这一侧的目标点。
3. 不需要 outer/hole 分类，显式路径因此完全不碰 `classifyContours`（§2），少一个 ADR-014 D-01 记过的错误来源。
4. 复用 `collapseToPoint`，与自动路径共用同一个原语，行为可解释。

### 4. 表的完整性规则（违反时抛带类型的错误）

一张表必须**同时覆盖两侧**：源侧每个下标恰好出现一次（配对或消失），目标侧每个下标恰好出现一次（配对或出现）。违反时抛 `MorphCorrespondenceError`：

```ts
class MorphCorrespondenceError extends RangeError {
  readonly link: number;   // 出问题的链接下标；整表级错误为 -1
  name = "MorphCorrespondenceError";
}
```

它**不从 `index.ts` 导出**，与 `core` 的 `internal/errors.ts` 同一先例（ADR-014 §6 的 `src/` 边界、M1-09 固定公开面）。调用方这样识别：

```ts
try { createMorphPlan(a, b, { correspondence: table }); }
catch (error) {
  if (error instanceof RangeError && error.name === "MorphCorrespondenceError") { /* 表写错了 */ }
}
```

被拒绝的 7 种情况，每种一条消息（`link` 指出位置）：

| # | 情况 | 消息骨架 |
|---|---|---|
| 1 | 不是数组 | `correspondence must be an array of links, received <type>` |
| 2 | 链接不是对象 | `correspondence[i] must be an object with from and to` |
| 3 | `from` / `to` 既不是非负整数也不是 `null` | `correspondence[i].from must be a non-negative integer or null, received <v>` |
| 4 | 两侧都是 `null` | `correspondence[i] has neither a from nor a to index` |
| 5 | 下标越界 | `correspondence[i].from is 5, but the from shape has 3 contours` |
| 6 | 同侧下标重复 | `correspondence[i].from 1 is already mapped by correspondence[j]` |
| 7 | 有一侧的下标没出现在表里 | `the from shape has contours with no entry: 1, 3` |

规则 1～4 在**解析路径数据之前**检查（结构错误不需要几何），规则 5～7 在拿到两侧的轮廓数之后检查。两处都抛同一个类型。

### 5. 输出顺序

显式模式下，**一条链接输出一条轮廓，顺序就是表的顺序**。表是计划本身：

- 一个 `{from, to}` 输出一条 `M … L … Z`（折线）或 `M … C … Z`（贝塞尔）；
- 一个 `{from, to: null}` 输出一条"真实轮廓 → 退化点"的轮廓；
- 一个 `{from: null, to}` 输出一条"退化点 → 真实轮廓"的轮廓。

不排序、不按 from 下标重排、不把消失/出现挪到末尾。这样调用方既能控制消失发生的时刻，也能控制绘制顺序（nonzero 下同向重叠取并集，顺序本身不影响填充，但输出字符串稳定可预期）。

默认（不传表）路径的顺序保持不变，仍是"配对按 `from` 升序 → 源侧多余 → 目标侧多余"，`planner.ts` 的既有注释不动。

### 6. 默认路径逐字节不变（硬门禁）

新增两条黄金摘要测试，钉住 ADR-015 之前的输出：

| 测试 | 输入 | 帧数 | 摘要 |
|---|---|---:|---|
| `packages/morph/test/default-path-golden.test.ts` | 6 个语料夹具对 × 4 种模式 × 9 个进度 | 216 | `483fe188…47e4d` |
| 同上（最大精度档） | 6 个夹具 × 2 种模式 × 5 个进度，12 位小数 | 60 | `48ceb3a9…f0892` |
| `packages/icons/test/morph-default-path-golden.test.ts` | 6 个图标形变对 × 4 种模式 × 3～7 个进度 | 144 | `bea1f2fc…b32ab8` |

摘要由**改动前**的实现产生，改动后必须原样通过；`npm test` 每次都会重算。此外 `npm run check` 的 585 个既有测试全部原样通过。

### 7. 缓存

计划缓存是 64 条 LRU，键由"两个字符串 + 解析后的选项"组成。**表的规范形式进入键**：

```text
samples \0 precision \0 sampling \0 output \0 <correspondence> \0 from \0 to
```

`<correspondence>` 是 `from>to` 逐条用 `\u0001` 连接的注入式序列化（`null` 写作 `-`，顺序保留），不传表时写作 `-`。因此：

- 同一对路径数据配不同的表 → 不同的键 → 不同的缓存条目；
- 表的**顺序**不同也是不同的键（§5 决定了输出不同，缓存必须跟着不同）；
- 表非法时在解析之后立刻抛错，不会写入缓存。

### 8. 体积增量

morph 当前 2.06 kB（限额 10 KB，ADR-004 的架构上限）。本 ADR 的增量 = `correspondence` 的类型 + 两阶段校验（含诊断消息）+ 显式规划分支 + 缓存键：

| 项 | 实测（minified + gzip，`npm run size`） |
|---|---:|
| 改动前 | 2.06 kB |
| 改动后 | **2.93 kB** |
| 增量 | **+0.87 kB（+42%）** |

其余四个预算未变：core 3.49 kB、core/color 2.62 kB、geometry 7.35 kB、dom 541 B。morph 仍只用到限额的 29%，**不需要提额**（CONTRIBUTING 规则 6 要求提额写明理由；这里没有触发）。

增量的大头是诊断消息与两阶段校验：结构错误在解析路径数据之前报（`correspondence[i].from must be a non-negative integer or null, received …`），完整性问题在拿到轮廓数后报（`the from shape has contours with no entry: 1, 3`）。这些字符串在压缩后约占 0.3 kB，是"表写错必须可定位"的代价——静默回退到自动匹配会让本 ADR 要修的问题重新变得不可见。

## Consequences

- 图标侧可以把 `manifest.json` 的对应表直接交给引擎（Q1），评审包里的帧条第一次是"按意图"渲染的。
- `morph.match-agreement` 从 warning 降为 info（Q1）：显式表是权威，自动匹配只作参考。
- 自动匹配仍然是默认路径，第三方调用方什么都不用改；现有语料、基准与不变量测试原样通过。
- 显式模式的退化帧（`t = 0` 或 `t = 1` 时出现/消失的轮廓）是**数学上的一个点**，不是零长度的 `Z`——与自动路径的 fallback 一致，`path.closure` 一类校验规则不会因此误报。
- 表写错是**抛错**而不是静默回退到自动匹配：静默回退会让"意图没生效"这件事再次变得不可见，那正是本 ADR 要修的问题。

## Future work

- **旋转插值**：`plus → close` 名义上是旋转 45°，逐点线性插值不是刚体旋转，中间帧会变胖（v2 §0.3 的 1.14～1.15）。显式表改变的是"谁跟谁配对"，改变不了"两点之间怎么走"。本阶段**不做**，只在 Q2 的 `quality.md` 里如实记录这条限制；候选做法是把配对的两条轮廓做一次刚体分解（旋转 + 平移 + 缩放），在 `sample(t)` 里插值变换参数。
- **大于 90° 的旋转**：Q2 的实测把这条限制量化了——逐点线性插值在 >90° 的旋转里会让中间帧塌向中心，`inkRatio` 会远低于 0.80 的下限。Wave 1 的 `chevron-down ↔ chevron-up`（180°）就属于这一类，所以在它进入 Wave 1 之前，旋转插值是**前置条件**，不是优化项。
- 对应表的**推导**：Wave 1 大约 12 个形变对，逐个手写表可行；再多就需要一个"从构件角色 + 邻接关系推导初稿"的工具，仍然以人工确认为准。
- 洞的配对：显式表现在允许把洞配给外轮廓（引擎不拦），是否要在图标侧校验里禁止，等 Wave 1 的实际需求。

## Alternatives rejected

- **继续调自动匹配的权重**：`play → pause`、`plus → minus` 这类"数量不等 + 中心对称"的情况，任何权重都无法表达"中间那条该消失"。权重是全局的，意图是局部的。
- **只在校验器里比对、不接引擎**（试点现状）：表与渲染继续各自为政，评审包必须靠人眼记住"意图 vs 实际"的差异。
- **用 `{from, to: null}` 重复表达出现**（例如 `{from: 1, to: null}` 顺带表示目标侧第 1 条出现）：一对多、语义歧义，且无法表达"两侧数量都大于 1 时的自由配对"。
- **拆成 `pairs` / `vanishes` / `appears` 三个数组**：三份数据要各自保持完整性和互斥性，校验代码比单表复杂一倍，输出顺序还要再定一次。
- **让引擎自己"猜"意图**：例如把质心最近的轮廓优先配对。这正是当前行为，也正是坏帧的来源。

## Revision log

- 2026-10-31: 初稿（Proposed）。记录三态链接、完整性规则与错误类型、塌缩目标的实测比较与选择、输出顺序、缓存键、默认路径的黄金摘要，以及体积增量。
- 2026-10-31（Q0 实现完成）：§6 的三条摘要、§8 的体积（2.06 → 2.93 kB）均为实现后实测值；`npm run check` 通过（607 通过 / 6 跳过，依赖规则 218 模块无违规）。塌缩目标的对比表由一份一次性脚本测得（已删除），口径为 8× 超采样的 nonzero 覆盖面积与单位化最大点位移。
