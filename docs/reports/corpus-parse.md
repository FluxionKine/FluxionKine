# 语料解析报告（M2-11）

> 本报告只包含**计数**与**分类**，不包含任何来自 `references/icon300/` 的路径数据、坐标或文件名。
> 语料本身按 [references/README.md](../../references/README.md) 的规则本地使用、不入库。

- 语料：`references/icon300/`，6953 个 SVG，21 个分类目录
- 运行方式：opt-in，设置 `FLUXIONKINE_REFERENCE_CORPUS` 后才执行；CI 中跳过
- 代码：`tooling/corpus/extract.ts`（正则扫描，不使用 DOM）、`tooling/corpus/load.ts`（读 manifest，容忍 UTF-8 BOM）
- 被测对象：`packages/geometry` 的 `parsePathData` / `resampleContour`

## 1. 复现命令

```powershell
$env:PATH = "C:\Program Files\nodejs;" + $env:PATH
$env:FLUXIONKINE_REFERENCE_CORPUS = "F:\Code\15_Front\FluxionKine\references\icon300"
npm test -- packages/geometry/test/corpus.test.ts
```

本地耗时约 9–12 s（两次全量遍历）。

## 2. 解析结果

| 项 | 数量 | 说明 |
|---|---:|---|
| 语料文件总数 | 6953 | 与 `manifest.json` 的 `count` 一致 |
| **纳入范围并成功解析** | **6545** | 无抛错 |
| 排除：描边（stroke） | 407 | ADR-005 只覆盖闭合填充轮廓，描边图标的几何语义不同 |
| 排除：间接几何（`<use>` / `<clipPath>`） | 1 | geometry 不展开引用 |
| 无法读取 | 0 | — |
| **解析失败** | **0** | — |

即便把排除项也算进来（6953 个文件全量解析），失败数仍为 **0**，共 56 307 条轮廓。

## 3. 元素普查（与 manifest 交叉校验）

| 元素 | 扫描计数 | manifest 合计 |
|---|---:|---:|
| `<path>` | 23 967 | 23 967 |
| `<polygon>` | 320 | 320 |
| `<circle>` | 241 | 241 |
| `<ellipse>` | 46 | 46 |
| `<line>` | 44 | 44 |
| `<rect>` | 41 | 41 |
| `<polyline>` | 5 | 5 |
| 图元合计 | 697 | 697 |

两者完全一致，测试中以断言固定，防止扫描器与 manifest 悄悄漂移。

## 4. 几何统计

| 项 | 全量 | 范围内 |
|---|---:|---:|
| 轮廓数 | 56 307 | 53 069 |
| 采样点数（默认 64） | 1 698 208 坐标 | — |
| 非有限值（NaN / ±Infinity） | **0** | **0** |
| 退化轮廓 | 5 | 2 |
| 未闭合轮廓 | 78 | 7 |

未闭合的 78 条可分解为：**29** 个路径子路径未写 `Z`、**44** 条 `<line>`、**5** 条 `<polyline>`。
前 29 条是真实语料特征（填充图形隐式闭合），后两类是本来就开放的元素。
退化轮廓 5 条中，4 个文件的整条路径只有一个 `M`（与 manifest 的 `degenerate-path: 4` 一致），
第 5 条是某个正常路径内部的孤立 `M`。

## 5. 语料形态画像（决定 ADR-005 是否成立）

| 维度 | 实测 |
|---|---|
| 路径命令字母 | 只出现 `M L H V C S Z`（大小写均出现）；**没有 `A/a`、`Q/q`、`T/t`** |
| 相对/绝对 | 相对命令占绝对多数（`c` ≈ 232k 次 vs `C` ≈ 43.8k 次），规范化器是主要工作量 |
| `transform` 属性 | **0** 处 |
| 分组 | 5911 个文件用 `<g>` 包裹（元素总数 6194） |
| viewBox | `0 0 48 48` 6713、`0 0 49 49` 234、`-475 477 48 48` 5、`0 0 760 800` 1 |
| 子形状数 | 中位 7、p95 17、最大 37 |
| 每文件 `<path>` 数 | 中位 2、最大 30 |
| 内联样式 | 2988 个文件含 `style=`，497 个文件含 `<style>` 块 |
| manifest 标记 | `css-class` 497、`stroke` 408、`degenerate-path` 4、`nonstandard-viewbox` 240、`use-or-clip` 1 |

结论：语料是 Illustrator 导出的**填充复合路径**，无弧、无变换、无渐变——ADR-005 的假设成立。
`<line>` / `<polyline>` / 描边 / `<use>` 属于范围外，M2 的处理是显式排除而不是解析失败。

## 6. 对后续里程碑的影响

1. **M2-01 的 `A/a` 拒绝分支在本语料上永远不会被触发**，只能用手写用例覆盖；"Illustrator 级健壮性"的真正战场是紧凑数字写法与 `<g>` 嵌套。
2. **29 个未闭合子路径**：`parsePathData` 必须按填充语义隐式闭合，而不是抛错或丢弃。
3. **M3 的语料形变扫描（M3-04）**应当在 48×48 的同 viewBox 子集内取样；`-475 477` 那 5 个文件的坐标系量级完全不同，混入会污染耗时与视觉统计。
4. **描边类 407 个文件**不得进入形变语料，否则会得到"轮廓正确但视觉缺失"的假象。

## 7. 合规声明

- 语料目录 `references/icon300/` 与 `.tmp/` 均在 `.gitignore` 内，未进入版本库、未进入任何构建产物。
- 本报告中不含任何路径数据、坐标、参考文件名或编号。
- 夹具与快照全部手写（`packages/geometry/test/fixtures/`），未从语料转换、简化或重绘生成。
