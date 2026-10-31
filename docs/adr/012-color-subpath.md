# ADR-012: 颜色子系统独立成 `@fluxionkine/core/color`

- Status: Accepted
- Date: 2026-10-31
- 兑现任务卡：v0.2 开放项 6（决策项 B-08 的后续）

## Context

v0.1 的 `createColorPlan` 只解析 `#rgb/#rgba/#rrggbb/#rrggbbaa/rgb()/rgba()`，
B-08 明确把颜色名与 `hsl()` 排除在外，理由是"范围外"。v0.2 要求补上：

| 新增 | 大约体积（min+gzip 估算） |
|---|---:|
| CSS 颜色名 148 个 | 0.8 – 1.1 kB |
| `hsl()` / `hsla()`（deg/rad/grad/turn、百分比） | 0.5 – 0.8 kB |
| `oklch()` / `oklab()`（矩阵 + gamma） | 0.4 – 0.6 kB |

同时 ADR-011 又给 base 增加了 `getVelocity()` 与 `sampleInto`。base 当时实测
**3.62 kB / 3.8 kB**，ARCHITECTURE 的架构上限是 **5 kB**。三项相加必然撞上上限。

而且，**大多数使用方根本不动画颜色**。让每个用到弹簧的页面都背 1.5–2 kB 的颜色解析器，
是拿所有人的首屏换少数人的便利。

## Decision

颜色解析与插值搬到子路径入口 **`@fluxionkine/core/color`**：

```ts
import { createColorPlan } from "@fluxionkine/core/color";
```

- **从根入口移除** `createColorPlan`。这是 v0.1 之后唯一的破坏性变更，v0.2 允许
  （0.x 语义化版本，且本仓库尚未发布）。
- `packages/core/tsdown.config.ts` 变成两个 entry（`index`、`color`），
  `package.json` 的 `exports` 与 `publishConfig.exports` 同步增加 `"./color"`。
- `.size-limit.json` 增加一条独立条目，base 与 color 各自有预算，互不牵连：
  base 3.8 kB（不变），color **2.7 kB**（实测 2.62 kB；其中颜色名表 1.19 kB，占 45%）。
  初版预估写的是 2.4 kB，实测算上 hsl/oklch 的转换后超了 215 B，按"调 limit 需写理由"
  的规则上调；代价是三项已定义行为（`oklab()`、oklch 的百分比形式、类型化错误），不划算。
- ARCHITECTURE 的包预算表为 core 记录两个数字，并注明"架构上限 5 kB 指 base"。

## Consequences

- 不用颜色的项目，bundle 与 v0.1 持平（3.6 kB 量级），没有为别人的功能付费。
- 用颜色的项目多一条 import 路径；`import { createColorPlan } from "@fluxionkine/core"`
  会**报错**而不是静默变大 —— 这是有意的：错误信息比悄悄膨胀更容易发现。
- 两个 entry 各自打包，`color.js` 会把共用的 `internal/errors` 复制一份（几百字节）。
  接受：宁可重复 0.3 kB，也不要为了省它把 base 与 color 耦合回去。
- Playground 的 Demo B 改为从子路径导入，作为正确用法的示例。

## Alternatives rejected

- **提高架构上限到 6.5 kB**：让所有人付钱，且上限一旦为可选功能让步，就不再是上限。
- **只支持部分颜色名（如 30 个常用色）**：任意且反直觉 —— 用户看不出为什么 `tomato`
  可以而 `salmon` 不行。
- **把颜色拆成独立包 `@fluxionkine/color`**：为一个模块建一个包，发布、版本、文档成本
  都高于收益。子路径入口是 ESM 下同等效果的更轻做法。
- **用查找表压缩到 0.4 kB 以内**：需要额外解压逻辑，节省的部分被逻辑吃掉，且可读性归零。
