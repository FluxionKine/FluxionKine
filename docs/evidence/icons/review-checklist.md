# 图标集评审包 — STOP-1（等 owner 回答后进入 Wave 1）

- 日期：2026-10-31
- 范围：24 个试点图标、6 个形变对、显式轮廓对应、质量门禁
- 状态：**五条风格问题已由实现方代为作答（§6，owner 委托）；Wave 1 仍不开始**，
  等你确认 §6 的五条答案，尤其是 §6.1 的旋转插值取舍与第 3 条里 `settings` 的返修
- 依据：[ADR-014](../../adr/014-icon-set.md)、[ADR-015](../../adr/015-explicit-contour-correspondence.md)、`docs/tasks/icon-set-plan-v2.md`（本地文档，不入库）

本包里的每一张图都是引擎的真实输出：帧来自 `createMorphPlan` 的 `sample(t)`，
总览来自 `packages/icons` 的 SVG 生成物，没有一张是手绘或重画的。

---

## 1. 24 px 总览

浅色背景与深色背景各一张，每个图标下标注 id。下面两张是 24 px（正式评审口径），
再下面两张是 16 px（回答第 3 个问题时用）。

**24 px · 浅色** — 24 个图标，2 单位线重，圆角半径 {1, 2}

![24 px overview on a light ground](overview-24-light.png)

**24 px · 深色**

![24 px overview on a dark ground](overview-24-dark.png)

**16 px · 浅色** — 2 单位线重在 16 px 上折成 1.33 px（规范 §6.1 接受这一点）

![16 px overview on a light ground](overview-16-light.png)

**16 px · 深色**

![16 px overview on a dark ground](overview-16-dark.png)

> 交互版：`apps/playground/icons.html`（`npm run build -w @fluxionkine/playground`
> 后 `vite preview`）。页面上每个图标都有 16 / 20 / 24 / 32 px × 浅/深共 8 个真实
> 尺寸的渲染、构造视图（网格、安全区、锚点、起点与方向）和校验结果。

---

## 2. 显式对应前后的帧条

六对形变，每张图**两行**：上排 `automatic matching (before ADR-015)`，是旧引擎
（纯自动配对）的渲染；下排 `declared correspondence (what ships)`，是 manifest 的
对应表交给引擎后的渲染。帧为 t = 0 / 0.25 / 0.5 / 0.75 / 1，fixed 采样 + 折线输出。

评审重点只有两个：

1. **menu → close**：现在收缩的是**中间**那条横条（旧行是底部那条，会在旋转的斜杆
   上拖出一道并集）。中间帧的客观证据：t = 0.5 时退化轮廓的质心 y = 12.0
   （中间条），旧行为 y = 15.0（底部条）。
2. **eye → eye-off**：现在瞳孔**不动**，斜杠从中心 (12, 12) 长出来；旧行会把瞳孔
   淡出（匹配器把瞳孔误判成"洞组"成员，ADR-014 §1 记录过这个坑）。

| 形变对 | 帧条（自动 → 显式） |
|---|---|
| menu → close | ![menu to close](morph-menu-to-close.png) |
| plus → minus | ![plus to minus](morph-plus-to-minus.png) |
| plus → close | ![plus to close](morph-plus-to-close.png) |
| play → pause | ![play to pause](morph-play-to-pause.png) |
| eye → eye-off | ![eye to eye-off](morph-eye-to-eye-off.png) |
| lock → unlock | ![lock to unlock](morph-lock-to-unlock.png) |

交互对比：`icons.html` 的形变台有 `Contours: table / auto` 开关，同一个 t 下可以
来回切换两种答案。

Demo D（真实页面，弹簧驱动）的中间帧：

![Demo D menu to close frames](demo-d-menu-close-frames.png)

---

## 3. 质量指标

指标定义与逐帧数据见 [`quality.md`](quality.md)（6 对 × 4 模式 × 7 帧 = 168 帧）。
阈值按**实测值**标定，写在 ADR-014 的修订里：

| 规则 | 阈值 | 实测最坏 | 余量 | 说明 |
|---|---:|---|---:|---|
| `quality.ink-ratio` | 0.80 ≤ x ≤ 1.15 | 0.8237（plus → minus，t = 0.625）<br>1.1081（plus → close，t = 0.5） | 2.9 % / 3.8 % | 中间帧真实覆盖面积 ÷ 两端面积线性插值；8× 超采样 + nonzero |
| `quality.self-intersection` | = 0 | 0 | — | 整数计数，出现即回归 |
| `quality.winding-flips` | = 0 | 0 | — | 整数计数，出现即回归 |
| `quality.point-travel` | ≤ 0.45 | 0.4162（menu → close，t = 0.875） | 8.1 % | 最大采样点位移 ÷ 24 |

每对的最坏帧：

| 形变对 | inkRatio 最小 | inkRatio 最大 | 自交 | 翻面 | 位移 |
|---|---:|---:|---:|---:|---:|
| menu → close | 0.9098 | 1.0198 | 0 | 0 | 0.4162 |
| plus → minus | 0.8237 | 0.9391 | 0 | 0 | 0.3281 |
| plus → close | 1.0376 | **1.1081** | 0 | 0 | 0.2082 |
| play → pause | 0.9306 | 0.9698 | 0 | 0 | 0.2736 |
| eye → eye-off | 0.8988 | 0.9623 | 0 | 0 | 0.3975 |
| lock → unlock | 1.0092 | 1.0388 | 0 | 0 | 0.1832 |

**当前 0 / 168 帧超阈值，没有需要豁免的形变对。**

### 仍然"不好看"的地方（在阈值内，但需要 owner 知情）

- **plus → close 的中间帧变胖**（1.1081）：逐点线性插值不是刚体旋转，45° 旋转的
  中间帧必然比两端"胖"。显式对应改变的是"谁跟谁配对"，改变不了"两点之间怎么走"。
  本阶段**没有**在引擎里加旋转插值；它是 ADR-015 的候选工作，也是 Wave 1 里
  `chevron-down ↔ chevron-up` 这类 >90° 旋转形变的前置条件。
- **plus → minus 的中间帧偏瘦**（0.8237）：消失的竖条按 ADR-015 §3 塌缩到自身质心，
  面积按 (1−t)² 收缩，而门禁按面积线性插值比较，这段损失是机制固有的。
- **menu → close 的并集**：收缩的中间条会经过正在旋转的两条斜杆，中间帧的轮廓是
  并集（ADR-005 用"描边 = 外轮廓 + 洞"表示的必然结果），没有布尔减法可消除。

---

## 4. 豁免清单（18 条，全部带理由）

18 条结构性 warning 已改为图标定义里的显式豁免（ADR-014 §9），报告里仍是 `info`
并标出理由，**未豁免 warning 计数现在是 0**——此后再出现 warning 就是新问题。

| 图标 | 轮廓 | 规则 | 理由（摘要） |
|---|---|---|---|
| close | falling stroke | start.canonical | 45° 胶囊的最上点与最左点分处两端，没有起点能同时满足 |
| check | long stroke | start.canonical | 长笔画从与短笔画的结合点起笔 |
| chevron-down | right arm | start.canonical | 右臂从两臂交点起笔 |
| chevron-right | left arm / right arm | start.canonical | 由 chevron-down 旋转九十度，起点随之继承（2 条） |
| user | shoulders | start.canonical | 肩带从 180° 处的左附着点起弧 |
| bell | body | start.canonical | 铃身弧带从 160° 起始角起笔 |
| star | star hole | start.canonical | 内星是同一顶点序列反向绘制，起点落在顶点 |
| play | triangle | start.canonical | 圆角三角形从第一个顶点（圆角后）起笔 |
| eye | upper lid | start.canonical | 眼睑弧带从左角扫到右角 |
| eye | pupil | spacing.minimum | 6 单位开口 + 2 单位描边后只剩 1.1 单位；清到 2 单位瞳孔会在 16 px 消失（2 条 finding） |
| eye-off | upper lid | start.canonical | 同上 |
| eye-off | slash | start.canonical | 45° 胶囊，最上/最左分处两端 |
| lock | shackle | start.canonical | 锁梁弧带从 180° 起笔 |
| unlock | shackle | start.canonical | lock 的锁梁绕铰链旋转 32°，起点继承 |
| trash | handle | start.canonical | 提手弧带从 180° 起笔 |
| download | right barb | start.canonical | 右倒钩从与杆端帽的交点起笔 |

---

## 5. 本阶段改了什么（供评审时对照）

| 阶段 | 内容 | 提交 |
|---|---|---|
| Q0 | ADR-015；`MorphOptions.correspondence`（可选、三态、默认路径逐字节不变） | `ee1a951` |
| Q1 | manifest 三态对应表并真正驱动引擎；校验器两侧完整性；`match-agreement` 降 info；形变台开关、评审帧条、Demo D | `469136c` |
| Q2 | `quality.ts` 四个指标 + 168 帧实测 + 阈值 + 门禁测试 | `10463d9` |
| Q3 | 显式豁免（ADR-014 §9）；18 条 warning 全部带理由豁免 | `bb6ec8f` |
| Q4 | ARCHITECTURE / ROADMAP 补齐；`dist` 预览验证；无障碍；`prefers-reduced-motion` | `e32512c` |

**图标几何一个字节都没改**：24 个 SVG 与试点时的 `da7ff6f..ec8961b` 完全一致
（`test/generate.test.ts` 与 `test/migration.test.ts` 守着）。本阶段改的是
"对应关系、度量、报告噪音"，不是造型。

---

## 6. 逐项回答（2026-10-31，owner 委托实现方作答）

判断依据：`overview-24-*.png` / `overview-16-*.png`（4× 矢量放大逐块核对）、
六个 `morph-*.png` 帧条、以及每个图标在 24×24 上的**真实覆盖面积**
（`quality.ts` 的同一光栅器测得，单位：用户单位²）。

> 这五条是**实现方的判断**，不是 owner 的风格定稿。owner 若不同意任意一条，
> 直接改这里的答案即可，几何改动都很小。

- [x] **1. 线重 2、全圆端点的风格是否成立？→ 成立。**
  - 23 个图标在 24 px 与 16 px 下都读得干净：`menu` / `close` / `plus` / `minus` /
    `check` / 两个 chevron / `arrow-right` 是教科书级的一致；`pause` 的两条 1.33 px
    细条在 16 px 仍分得开；端帽的圆头是这套图标可识别的性格。
  - 唯一的例外不是线重问题，而是**墨量**：`settings` 实测覆盖 192.50，是第二名
    `home`（128.06）的 1.5 倍、中位数（约 80）的 2.4 倍——因为它是**实心齿轮**
    （两个 contour：齿轮实体 + r=3 的毂孔），而不是 2 单位描边。24 px 下齿谷边界
    落在抗锯齿里，读起来像一块带扇贝边的墨团；16 px 下更糊。见第 3 条的处理建议。

- [x] **2. 圆角半径用 {1, 2} 是否合适？→ 作为"框/胶囊"的取值合适，但不能当全局规则。**
  - 框类（`home`、`lock`、`unlock`、`trash` 的桶身）用 2，是对的；胶囊与弧带本来就是
    全圆端，不涉及这个取值。
  - 但现有实现已经在用 {1, 2} 之外的圆角，而且都该保留：`star` 外层尖角 0.7 /
    内星 1.3（尖角必须小于 1，否则星形变钝）、`heart` 的瓣 2.2–2.6 与尖端 1.2
    （瓣要比 2 大才像心）、`play` 的三角 2.5、`settings` 的齿尖 0.5。
  - 建议把规范改成：**框与胶囊用 {1, 2}；多边形按顶点给圆角，尖角 ≤ 1、圆瓣可到 2.6**。
    强行把尖角提到 1 会让 `star` 变钝，把 `heart` 的瓣压到 2 会让它变方。

- [x] **3. 16 px 下哪些图标不可接受？→ 1 个不可接受、2 个临界。**
  - **不可接受：`settings`**。齿深只有 1.9（尖端 9.5 / 齿谷 7.6），16 px 下等于 1.27 px，
    而且它是实心填色，齿谷边界完全落在抗锯齿里。建议在 Wave 1 之前改成
    **描边齿轮**（外齿轮 + 内缩孔，线重 2，墨量会从 192 降到约 90），这同时会让它
    和整套图标的墨量节奏一致。
  - **临界：`eye`、`eye-off`**。瞳孔 r = 1.9（16 px 下直径 2.5 px），与眼睑只有 1.1
    单位（0.73 px）净空——这正是被豁免的那两条 `spacing.minimum`。24 px 下瞳孔清楚，
    16 px 下与睑线互相咬合；`eye-off` 还要再叠一条斜杠，是整套里最忙的一枚。
    结论：**可接受但偏软**，不为此缩小瞳孔（ADR-014 试点收尾第 3 项），也不做 16 px
    独立变体。
  - **可接受但吃紧**：`pause`（1.33 px 细条 + 2.67 px 间隙）、`bell`（铃舌 r=1.5）、
    `star`（尖角 0.47 px）、`heart`（16 px 下中间的空心几乎闭合，读成实心心形）。
  - 其余 17 个在 16 px 下无争议。

- [x] **4. Wave 1 的清单是否需要增删？→ 删 1、缓 1、增 4，本批 38 个。**
  - **删 `loader`**：静态圆弧读起来像"缺口圆"，只有动画时才有意义；它属于 v0.4 的
    `AnimatedIcon` 组件，不该作为静态图标进 Wave 1。
  - **缓 `globe`**：赤道 + 两条经线在 16 px 下必然糊，放到 Wave 2，等 16 px 方案定了再说。
  - **增 `plus-circle`、`minus-circle`**：补齐圆形徽章族（现有 `check-circle`、
    `x-circle`、`alert-circle`、`help-circle`），并给出干净的一对形变。
  - **增 `pencil`（编辑）、`copy`（复制）**：通用 UI 词汇里缺口最大的一对，构件都是
    现成的（胶囊 + 圆角框）。
  - **候选形变对**：`chevron-down ↔ chevron-up` 保留，但它是 180° 旋转，**依赖第 6 条
    的旋转插值决定**；`volume ↔ volume-off`、`check-circle ↔ x-circle`、
    `refresh ↔ check`、`play ↔ stop` 都可以做，其中 `play ↔ stop` 的形状差异大，
    大概率需要显式对应表（正好复用 ADR-015）；`bookmark` 空心 ↔ 实心取决于第 5 条。

- [x] **5. 是否需要实心变体？→ 需要，但只做 6 个，不做全量。**
  - 范围：`play`、`pause`、`stop`、`bookmark`、`heart`、`star`。
    理由：媒体控制在实心时才够重（描边播放键在深色背景上偏细），而
    bookmark / heart / star 的实心态就是"已收藏 / 已喜欢"的标准表达。
  - 形态：`IconDefinition` 增一个 `variant: "outline" | "solid"`（默认 outline），
    实心变体用同一批锚点重新生成轮廓（不是把描边加粗），manifest 与评审包按
    variant 分组。
  - 不做全量：24 个图标全做实心等于再调一遍 16 px，收益远小于成本；需要时按族扩展。
  - 因此 `bookmark` 空心 ↔ 实心这一对形变**进入 Wave 1**。

### 6.1 需要你表态的一项：`plus → close` 中间帧变胖要不要修？

**实现方建议：修，并且放在 Wave 1 之前，作为一项独立的引擎改动（ADR-016）。**

依据：

1. 帧条上能直接看到：t = 0.25 / 0.5 的两个中间帧明显比两端"胖"（实测 inkRatio
   1.1081，即 +10.8% 面积）。96 px 下是肉眼可见的"发胖"，48 px 下仍能察觉；
   这类形变恰好用在最常被放大的播放/关闭按钮上。
2. 更要命的是**大于 90° 的旋转**：逐点线性插值会让中间帧塌向中心，Q2 的记录是
   inkRatio 会远低于 0.80 下限。Wave 1 的 `chevron-down ↔ chevron-up` 是 180°，
   不修就过不了自己定的门禁；计划 §3 把它列进来，本来就是当"旋转类形变门禁"的探针。
3. 风险可控：做法与 ADR-015 同构——加一个可选字段（例如
   `rotation: "none" | "auto"`），默认路径必须**逐字节不变**，用同样的黄金摘要
   守住；显式表已经解决了"谁跟谁配对"，这一步只解决"两点之间怎么走"。
4. 成本：morph 大约 +0.5～1.5 kB（限额 10 kB，现 2.93 kB），一个新 ADR、一组
   黄金摘要、一次 quality 重测与阈值复核。规模与 Q0 + Q2 相当。

如果希望 Wave 1 立刻开始，替代方案是：**保留逐点插值，把 >90° 的旋转对
（`chevron-down ↔ chevron-up`、`volume ↔ volume-off` 若判定为大角度）移出 Wave 1**，
`plus → close` 作为已知限制写进评审包。代价是计划 §3 想要的"旋转门禁"这一项
在 Wave 1 里就没被验证，而它恰恰是最容易在 60 个图标里复现的问题。

### 另外三个需要 owner 知情的决定（不是问题，是实现方的判断）

- **menu → close 保持"中间条收缩"的设计意图**：如果 owner 认为视觉上应该换一条，
  改的是 `packages/icons/src/icons/index.ts` 里这一对的表。
- **瞳孔保持 r = 1.9，不为了消 warning 缩小**（ADR-014 试点收尾第 3 项）。
- **本阶段不加旋转插值**：`plus → close` 的中间帧变胖是已知限制，已列入 ADR-015
  Future work；如果 owner 认为这属于"必须修"，它会在 Wave 1 之前变成一项独立工作
  ——即上面 6.1 的建议。

---

## 7. 复现

```powershell
$env:PATH="C:\Program Files\nodejs;$env:PATH"
npm run check                                  # 类型 + 测试 + 依赖规则
npm run size                                   # 体积预算
npm run evidence -w @fluxionkine/icons         # 重写帧条与 overview.html
$env:FLUXIONKINE_WRITE_QUALITY_EVIDENCE="1"
npx vitest run packages/icons/test/quality.test.ts   # 重写 quality.md
npm run build -w @fluxionkine/playground       # dist/（vite preview 可起）
```
