# 图标集 Wave 1 评审包 — STOP-2

- 日期：2026-10-31
- 范围：A 线全部产出 —— ADR-014 规则修订（A0）、`settings` 返修（A1）、6 个
  solid 变体（A2）、38 个 Wave 1 图标（A3）、15 个形变对（A4），以及 owner 决定
  后的 STOP-2 返修（link 重画、alert-triangle 补点、旋转门禁收窄，§9）
- 状态：**owner 已决定 §8 的七个问题，A 线按决定完成返修并停止**。ADR-016
  （旋转插值）已在 B 线合入（`efa3d45`）；STOP-2 后只有 `plus → close` 声明
  `rotation: "auto"`，两个 chevron 明确是平移而非旋转（§3.1、§9）
- 依据：[ADR-014](../../adr/014-icon-set.md)、[ADR-015](../../adr/015-explicit-contour-correspondence.md)、
  `docs/tasks/icon-set-plan-v3.md`（本地文档，不入库）
- 本包里的每张图都是引擎或写出的真实产物：总览来自 `packages/icons` 的 SVG，
  帧条来自 `createMorphPlan` 的 `sample(t)`，截图来自构建后的
  `apps/playground/icons.html`，没有一张是手绘或重画的

---

## 1. 总览：62 个 outline + 6 个 solid

outline 是 62 个：试点 24 个 + Wave 1 38 个。solid 是 6 个：`stop`、`bookmark`、
`heart`、`star` 各有一份 `-solid.svg`（4 个文件）；`play`、`pause` 本来就是实心
几何，在 manifest 里声明 `solidSameAsOutline: true`，**不复制 SVG 文件**。

**outline · 24 px · 浅色**（62 个）

![outline 24 light](wave1-overview-outline-24-light.png)

**outline · 16 px · 浅色**

![outline 16 light](wave1-overview-outline-16-light.png)

**outline · 24 px · 深色**

![outline 24 dark](wave1-overview-outline-24-dark.png)

**outline · 16 px · 深色**

![outline 16 dark](wave1-overview-outline-16-dark.png)

**solid · 24 px · 浅色**（4 个文件；play / pause 见下方声明）

![solid 24 light](wave1-overview-solid-24-light.png)

**solid · 16 px · 浅色**

![solid 16 light](wave1-overview-solid-16-light.png)

**solid · 24 px · 深色**

![solid 24 dark](wave1-overview-solid-24-dark.png)

**solid · 16 px · 深色**

![solid 16 dark](wave1-overview-solid-16-dark.png)

solid 变体与 outline 共用同一批锚点，只改变轮廓规则（框 → 实心圆角矩形、
环 → disc、闭合形状去掉洞、胶囊不变），**没有把描边加粗来冒充实心**。四个
solid 文件的真实覆盖面积：stop-solid 188.19、bookmark-solid 185.09、
star-solid 125.81、heart-solid 120.38；`play` / `pause` 与 outline 逐字节相同，
由 `catalog.test.ts` 断言。

---

## 2. `settings` 返修（A1）

**返修前**（`de7a3d6`）：实心齿轮，两个轮廓（齿轮实体 + r = 3 毂孔），
覆盖面积 **192.50**。在 24 px 下齿谷落在抗锯齿里，读成一块带扇贝边的墨团；
16 px 下更糊。这正是评审答案第 1、3 条指出的墨量异常。

**返修后**：描边齿轮，外齿廓 9.5 / 7.6 与内侧**真实内缩 2 单位**的齿廓洞
（`insetVertices`，不是按半径缩），覆盖面积 **105.44**，落在 80～110 的验收区间；
齿尖两侧各 0.5 圆角，齿谷保持尖锐。文件头注释里的 7.2 已修为 7.6。

![settings before and after](wave1-settings-compare.png)

上图中每组左边是 16 px（1×），右边是 64 px（4×）。16 px 下返修后已能数出齿谷：
背景从齿谷里透出来，而返修前是一个带缺口的实心块。校验结果：**0 error、
0 warning、0 waiver**（返修前的 `ink.outlier` 问题被几何本身消掉，没有用豁免）。

---

## 3. 形变对（15 对，420 帧全过）

15 个形变对 = 试点 6 对（保留）+ Wave 1 新增 9 对。每对都通过 ADR-014 的
质量门禁（inkRatio 0.80～1.15、自交 0、翻面 0、位移 ≤ 0.45），**没有放宽阈值，
也没有新增质量豁免**。逐帧明细见 [`quality.md`](quality.md)。

| 形变对 | inkRatio 最小 | inkRatio 最大 | 自交 | 翻面 | 位移 |
|---|---:|---:|---:|---:|---:|
| menu → close | 0.9098 | 1.0198 | 0 | 0 | 0.4162 |
| plus → minus | 0.8237 | 0.9391 | 0 | 0 | 0.3281 |
| plus → close | 0.9837 | 1.0015 | 0 | 0 | 0.2443 |
| play → pause | 0.9306 | 0.9698 | 0 | 0 | 0.2736 |
| eye → eye-off | 0.8988 | 0.9623 | 0 | 0 | 0.3975 |
| lock → unlock | 1.0092 | 1.0388 | 0 | 0 | 0.1832 |
| check-circle → x-circle | 0.9923 | 0.9972 | 0 | 0 | 0.1696 |
| plus-circle → minus-circle | 0.9613 | 0.9839 | 0 | 0 | 0.2005 |
| play → stop-solid | 0.9650 | 0.9896 | 0 | 0 | 0.1696 |
| volume → volume-off | 0.9007 | 0.9681 | 0 | 0 | 0.3036 |
| heart → heart-solid | 1.0248 | 1.0624 | 0 | 0 | 0.1329 |
| star → star-solid | 1.0442 | 1.1193 | 0 | 0 | 0.1838 |
| bookmark → bookmark-solid | 1.0481 | **1.1327** | 0 | 0 | 0.2330 |
| chevron-down → chevron-up | 0.9774 | 0.9848 | 0 | 0 | 0.2593 |
| chevron-right → chevron-left | 0.9789 | 0.9848 | 0 | 0 | 0.2552 |

全局最坏值：

| 规则 | 阈值 | 实测最坏 | 余量 |
|---|---:|---|---:|
| `quality.ink-ratio` 下限 | 0.80 | 0.8237（plus → minus，t = 0.625） | 2.9 % |
| `quality.ink-ratio` 上限 | 1.15 | 1.1327（bookmark → bookmark-solid，t = 0.375） | **1.5 %** |
| `quality.self-intersection` | 0 | 0 / 420 帧 | — |
| `quality.winding-flips` | 0 | 0 / 420 帧 | — |
| `quality.point-travel` | 0.45 | 0.4162（menu → close，t = 0.875） | 8.1 % |

帧条（每张两行：上排是 ADR-015 之前的自动匹配，下排是现在出货的显式对应表；
t = 0 / 0.25 / 0.5 / 0.75 / 1）：

| 形变对 | 帧条 |
|---|---|
| menu → close | ![menu to close](wave1-morph-menu-to-close.png) |
| plus → minus | ![plus to minus](wave1-morph-plus-to-minus.png) |
| plus → close | ![plus to close](wave1-morph-plus-to-close.png) |
| play → pause | ![play to pause](wave1-morph-play-to-pause.png) |
| eye → eye-off | ![eye to eye-off](wave1-morph-eye-to-eye-off.png) |
| lock → unlock | ![lock to unlock](wave1-morph-lock-to-unlock.png) |
| check-circle → x-circle | ![check-circle to x-circle](wave1-morph-check-circle-to-x-circle.png) |
| plus-circle → minus-circle | ![plus-circle to minus-circle](wave1-morph-plus-circle-to-minus-circle.png) |
| play → stop-solid | ![play to stop-solid](wave1-morph-play-to-stop-solid.png) |
| volume → volume-off | ![volume to volume-off](wave1-morph-volume-to-volume-off.png) |
| heart → heart-solid | ![heart to heart-solid](wave1-morph-heart-to-heart-solid.png) |
| star → star-solid | ![star to star-solid](wave1-morph-star-to-star-solid.png) |
| bookmark → bookmark-solid | ![bookmark to bookmark-solid](wave1-morph-bookmark-to-bookmark-solid.png) |
| chevron-down → chevron-up | ![chevron-down to chevron-up](wave1-morph-chevron-down-to-chevron-up.png) |
| chevron-right → chevron-left | ![chevron-right to chevron-left](wave1-morph-chevron-right-to-chevron-left.png) |

### 3.1 汇合后的旋转范围（STOP-2 收窄）

ADR-016 合入 `efa3d45` 后，A5 曾给三个探针声明 `rotation: "auto"`。owner 在
STOP-2 决定第 5 条把范围收窄到唯一真正受益的一对：

1. `plus → close` 保留 `rotation: "auto"`。它是唯一真正旋转的探针：
   θ = −44.7096°，角度误差 0.0000°、全程单调；inkRatio 1.0376–1.1081 →
   **0.9837–1.0015**，那个 +10 % 的变胖消失了。
2. `chevron-down → chevron-up` 与 `chevron-right → chevron-left` **移除**
   `rotation: "auto"`，只保留显式对应表。两枚 chevron 是**平移，不是旋转**；
   ADR-016 的 auto 在这两张表下本来就是 no-op（θ 只有 0.77° / 0.00°，低于
   20° 阈值），而把整个 V 翻半圈需要以后支持显式声明角度，不是靠这张表
   「制造」一次半圈旋转。两者的质量数据不受影响，仍是 0.9774–0.9848 与
   0.9789–0.9848。
3. `angularMonotonicity` 门禁随之只覆盖 `plus → close` 的 2 条配对轮廓；
   其余 4 个质量指标仍覆盖全部 15 对 × 4 模式 × 7 帧 = 420 帧。

| 形变对 | link | 期望角（旋转最优） | 实测角 | 误差 | 单调 |
|---|---:|---:|---:|---:|---|
| plus → close | 0 | −44.7096° | −44.7096° | 0.0000° | 是 |
| plus → close | 1 | −44.7096° | −44.7096° | 0.0000° | 是 |

`plus → close` 的帧条现在有三行：自动匹配（ADR-015 前）/ 显式表 + 线性
（ADR-016 前）/ 显式表 + rotation auto（现在出货）。第三行能直接看到臂在转，
而第二行在 t = 0.5 变胖：

![plus to close with rotation](wave1-morph-plus-to-close.png)

### 与计划不一致、需要 owner 知情的三处

1. **`play ↔ stop` 用的是 `stop-solid`，不是 `stop`。** 计划的 A4 表写
   「1 → 1，三角变方」，但 A3 的 `stop` 是描边方框（frame，2 条轮廓），
   1 → 2 在 t = 0.5 的 inkRatio 是 **1.236**（超 1.15），过不了门禁；
   实心 `stop-solid` 才是计划描述的 1 → 1，实测 0.9650～0.9896，全过。
2. **`chevron-right ↔ chevron-left` 用恒等对应（0→0、1→1），不是互换。**
   两枚 chevron 是镜像关系，互换表会 28 帧超限、inkRatio 最高 **1.5426**；
   恒等对应 0.9789～0.9848 全过。它是「翻过去」，不是「转过去」；STOP-2 已把
   两对 chevron 的 `rotation: "auto"` 移除（§3.1）。要看到真正的半圈旋转还需要
   ADR-016 Future work 里的「声明式角度」。
3. **`refresh ↔ check` 移出 Wave 1。** 结构差异太大（圆弧 + 双倒钩 vs 两笔），
   三种对应全部失败：arc → long 18 帧违例、2 次自交；arc → short（最好）
   8 帧违例、1 次自交、位移 0.4668；arc → null 下限 0.7013。等 `refresh`
   重新设计或 ADR-016 合入后再说，本轮不硬塞。

---

## 4. 校验汇总与豁免增量

### 4.1 汇总

| 项 | 结果 |
|---|---|
| outline 图标 | **62**（试点 24 + Wave 1 38） |
| solid 变体 | **6**（4 个 `-solid.svg` + play/pause 两条 `solidSameAsOutline` 声明） |
| 校验 | **0 error、0 个未豁免 warning** |
| 被豁免 findings | **53**（试点 18 + Wave 1 30 + STOP-2 5；每条都带理由，报告里仍以 info 出现） |
| 豁免条目 | **39** 条 `waivers`（一条规则级豁免可覆盖多条 finding） |
| 新规则 | `corner.radius-range`、`ink.outlier` 均无未豁免 warning |
| 旋转门禁 | **1 个探针、2 条配对轮廓**：全部单调、角度误差 0.0000°（阈值 5°） |
| `ink.outlier` | outline 中位数 **88.94**，最大 plus-circle **145.63（1.64×）**；solid 中位数 **155.42**，最大 stop-solid **188.19（1.21×）**；全部在 2× 线下 |
| 轮廓预算 | 全部 ≤ 6 条轮廓；每轮廓 cubic ≤ 12；总段数 ≤ 60 |
| 段数最紧的图标 | `sort` 6 条轮廓、48 段；`external-link` / `help-circle` / `alert-triangle` 5 条轮廓 |

### 4.2 豁免增量（Wave 1 新增 30 条，STOP-2 新增 5 条）

| 图标 | 规则 | 条数 | 理由（摘要） |
|---|---|---:|---|
| chevron-up | start.canonical | 1 | 由 chevron-down 镜像，起点留在旧端帽 |
| arrow-left | start.canonical | 3 | arrow-right 旋转 180°，三个笔画起点都到对面 |
| arrow-up | start.canonical | 2 | arrow-right 旋转 −90°，起点继承 |
| arrow-down | start.canonical | 1 | arrow-right 旋转 +90°，起点继承 |
| upload | start.canonical | 3 | download 镜像，三个笔画起点继承 |
| redo | start.canonical | 2 | undo 镜像，倒钩与转弧起点继承 |
| skip-back | start.canonical | 1 | skip-forward 镜像，三角起点继承 |
| external-link | start.canonical | 2 | 斜杆与水平倒钩从盒角/箭头处起笔 |
| share | start.canonical | 1 | 上链从共享节点起笔 |
| sort | start.canonical | 3 | 箭头从关节起笔（四个倒钩与下行杆） |
| undo | start.canonical | 1 | 上倒钩从共享箭尖起笔 |
| alert-triangle | start.canonical | 2 | 两条长边从底角向顶点绘制 |
| check-circle | start.canonical | 1 | 长笔画从与短笔画的关节起笔 |
| help-circle | start.canonical | 1 | 钩形弧带从 180° 起笔 |
| mail | start.canonical | 1 | 右折从 V 的关节起笔 |
| skip-forward | start.canonical | 1 | 实心三角从第一个多边形的圆角切点起笔 |
| pencil | start.canonical | 1 | 45° 笔杆从端帽切点起笔 |
| pencil | detail.minimum | 1 | 笔尖是锐角（实测 0.99），磨圆到 2 就不是笔尖了 |
| refresh | start.canonical | 1 | 弧带从 30° 起笔，倒钩从自由端起笔 |
| refresh | detail.minimum | 1 | 2 单位带在 64 点法线探针下读 1.98（0.02 容差边界） |
| **link** | **start.canonical** | **1** | 上方开口弧带从缺口的南端起笔，不在弧带最高点（STOP-2） |
| **alert-triangle** | **spacing.minimum** | **4** | 没有点的感叹号读成竖线；竖与点、点与底边、竖与两侧内边各 1.5 单位（STOP-2） |

合计 **35** 条新增、**19** 个图标（Wave 1 30 + STOP-2 5），加试点 18 条
共 **53** 条 finding、**39** 条豁免条目。`settings` 返修后 **0 waiver**；
试点原有的 18 条（16 条 start.canonical + 2 条 eye 瞳孔间距）保持不变。

### 4.3 两条新规则在 Wave 1 的结果

- `corner.radius-range`：没有产生 warning。多边形的尖角 / 圆瓣 / 反射角分档
  与 `insetVertices` 的 2 单位真内缩配合正常；`settings` 齿尖 0.5、齿谷 0、
  内齿廓 0.5 都落在范围里；`heart-solid` 的 2.6 瓣降到 2.5、`image` 的山峰
  用 2.5 实心上限。
- `ink.outlier`：没有产生 warning。`image` 第一版（frame 18×16 + 实心山）
  实测 **175.59**，按当时的 82.80 中位数报警（2.12×）；改成 16×14 frame +
  较小山形后降到 **142.28（1.60×）**。这条规则在真实设计过程里拦下了一个图，
  说明阈值不是摆设。STOP-2 的两个新面积（link 100.53、alert-triangle 122.34）
  也在 2× 线内，见 §9。

---

## 5. 浏览器验证

构建后的 `apps/playground/icons.html`（`npm run build -w @fluxionkine/playground`
+ `vite preview`）实测：

| 宽度 | 横向溢出 | 控制台 | 说明 |
|---|---|---|---|
| 390 px | 无（scrollWidth = clientWidth = 375） | 0 条 | 单列卡片，统计区换行正常 |
| 768 px | 无（753 = 753） | 0 条 | 两列卡片 |
| 1440 px | 无（1425 = 1425） | 0 条 | 三列卡片，morph bench 正常 |

交互与状态：
- 页面显示 **66 个图标 / 528 个真实尺寸渲染 / 15 个形变对 / 0E · 0W · 142I**
  （info 含 53 条 waived、并集提示与安全区提示）；
- Construction overlay 打开后 **66 个构造视图全部可见**，网格、安全区、锚点、
  起点与方向都有；
- morph bench 的 Plan 三档 `auto / table / table + rotation` 已验证：
  `plus → close` 默认落在 `table + rotation`，t = 0.5 时主画布与 0.5 缩略图的
  `d` 完全相同（都是旋转帧），pair validation 0 err / 0 warn；两个 chevron
  默认落在 `table`（它们不声明 rotation），pair validation 同样 0 err / 0 warn；
- morph bench 切换到 `play → stop-solid`、t = 0.5，帧正常渲染（1 → 1 轮廓）；
- `frontend_design_gate`（62 条规则）在 **1440×900 与 390×844** 两个视口对该
  URL 均判定 **clean**（0 primary、0 advisory）；
- 浏览器控制台 **0 条 error**（Chromium，三个视口各自 `page.on("console")`
  收集）。

![bench play to stop](wave1-bench-play-stop.png)

![bench plus to close with rotation](wave1-bench-rotation.png)

![390](wave1-browser-390.png)
![768](wave1-browser-768.png)
![1440](wave1-browser-1440-top.png)

未验证：真实 Safari / Firefox、触屏手势、`prefers-reduced-motion` 下的形变台
逐帧行为（页面代码里有 reduced-motion 分支，本轮没有在浏览器里强制模拟）。
16 px 的 link / alert-triangle 可读性通过 16×16 光栅放大图判断（§9），没有做
真人可用性测试。

---

## 6. 本轮新增的尺寸 / 规则决策

- `settings` 覆盖面积 105.44，齿谷 16 px 可分辨（§2）；
- `ink.outlier` 因子 2：settings 返修前 2.45× 是唯一超线者；按当前 outline
  中位数，全套最大是 plus-circle 的 1.64×；
- `corner.radius-range` 分档：框 {1,2}、尖角 ≤1（内角 < 60°）、圆瓣 ≤2.6、
  反射角 0、实心多边形 ≤2.5、洞按墨的凹边界（≤2.6）；见 ADR-014 规则 17；
- `play` / `pause` 不生成 solid 副本（几何相同），manifest 用
  `solidSameAsOutline` 表达；
- `image` 因 `ink.outlier` 实际改小了一版（§4.3）。
- `link` 从闭合 stadium 改成两段 270° 开口弧带；覆盖面积 80.94 → **100.53**，
  仍是 outline 中位数（88.94）的 1.13×（§9）。
- `alert-triangle` 补回感叹号点；覆盖面积 120.09 → **122.34**，点与竖 / 底边 /
  两侧内边各 1.5 单位，靠图标级 `spacing.minimum` 豁免记录，**全局间距规则未动**
  （§9）。
- 旋转声明只保留 `plus → close`；两个 chevron 回到显式表，明确按平移处理（§3.1）。

---

## 7. B 线与汇合状态

- ADR-016 已经由 B 线合入：`62a4504`（B0/B1 原型与角度度量）、
  `efa3d45`（`rotation: "auto"` 实现）。A 线在 `e98f3c2` 之后按计划 §3 完成汇合
  （`angularMonotonicity` 进 `quality.ts`、形变台三档、重测）。
- STOP-2 前汇合结果：三个探针都声明 `rotation: "auto"`；`plus → close` 真的转
  （0.9837–1.0015，角度误差 0），两个 chevron 是 no-op。owner 在 STOP-2 决定
  第 5 条把两个 chevron 的声明移除，只保留 `plus → close`（§3.1、§9）；默认路径
  （不传 rotation）与 ADR-016 前的黄金摘要一致，两个 chevron 的质量值不变。
- 汇合没有改 `packages/morph/**`、`benchmarks/**`、`ARCHITECTURE.md`；A 线的
  写入范围仍限于 `packages/icons/**`、`apps/playground/src/icons-page/**`、
  `apps/playground/icons.html`、`docs/evidence/icons/**`、`docs/adr/014-*`、
  `ROADMAP.md`。
- 下一步：ADR-016 的「声明式角度」才能让对称的 chevron 真正转半圈；`refresh ↔
  check` 仍移出 Wave 1（§3）。

---

## 8. 交给 owner 的问题

**状态：七个问题都已由 owner 在 2026-10-31 决定。** 决定原文与落地结果见 §9；
本节保留原始问题上下文。

1. **`link`**：描边集里无法画两个互扣的链环（第二个环的带会穿过第一个环的洞，
   ADR-014 D-01 禁止）。现在是一枚横向的闭合链环；16 px 下更接近「空心胶囊」。
   接受吗？还是要换一个「link」概念（例如断开一处的链环）？
2. **`alert-triangle`**：2 单位描边 + 2 单位净距下，三角形内部放不下「一竖 + 一点」
   的感叹号（竖与点的净距、点与底边的净距至少差 0.1～1 单位）。现在只有一竖。
   接受这个紧凑形，还是允许把净距降为 1.5 换回带点的感叹号？
3. **`play ↔ stop` 用实心 stop**（§3）：如果 owner 要的是「描边播放键 → 描边停止键」，
   那么这一对应 1→2，需要接受更高的 inkRatio，或者用旋转/其他引擎手段；
   目前按计划里的「1→1」选了实心变体。
4. **`refresh ↔ check` 移出 Wave 1**：是否接受这个退出？若要求保留，需要重新设计
   `refresh` 的轮廓数（例如让圆弧与倒钩合并成 2 条轮廓）或等 ADR-016。
5. **`chevron-right ↔ chevron-left` 的恒等对应**：它是镜像关系，不是两臂互换；
   当前 table 在门禁里全过，但中间帧是「翻」不是「转」。等 ADR-016 切旋转后
   是否仍保留这张表作为 `rotation: "none"` 的回退？
6. **solid 范围**：本轮只做 6 个（play/pause 不复制文件），`stop` 的实心版是
   实心方；是否在 Wave 2 扩到别的族（例如 status 的 *-circle）？
7. **`corner.radius-range` 的「洞按墨的凹边界，尖角 ≤2.6」**：这是为了不改写
   已评审的 `star` 内星尖（1.3）而定的；如果 owner 认为洞的尖角也该 ≤1，
   需要改 `star` 的几何并重跑评审。

---

## 9. owner 对 STOP-2 的七个决定与落地

| # | 问题 | 决定 | 落地 |
|---|---|---|---|
| 1 | `link` 的读法 | 改成两段错开的开口弧带（`arcBand`，各约 3/4 圈、圆帽，对角错开、互相重叠）；不带洞，不做互扣；覆盖面积不超过 outline 中位数的 2 倍；16 px 读得出是链接；补 4× 放大的前后对比图 | `link.ts` 重画为两段 270° 弧带，见 §9.1 |
| 2 | `alert-triangle` 的感叹号 | 加回点；**只对这个图标**的 `spacing.minimum` 加豁免，允许最小间距 1.5，理由写「没有点的感叹号读成竖线」；不改全局间距规则 | 点补回，1.5 净距用图标级豁免记录，见 §9.2 |
| 3 | `play ↔ stop` 用实心 stop | **保持现状**（`play → stop-solid`） | 无代码改动 |
| 4 | `refresh ↔ check` 移出 Wave 1 | **保持现状**（移出） | 无代码改动 |
| 5 | 两个 chevron 的 `rotation: "auto"` | 从 `chevron-down → chevron-up`、`chevron-right → chevron-left` 移除，只保留 `plus → close`；`angularMonotonicity` 门禁只覆盖 `plus → close`；评审包写明 chevron 是平移，不是旋转；整个 V 翻半圈等以后支持显式声明角度 | manifest、门禁、形变台文案与评审包同步，见 §9.3 |
| 6 | solid 范围 | **保持现状**（6 个） | 无代码改动 |
| 7 | `corner.radius-range` 的洞/圆瓣上限 | **保持现状**（0.8/2.6 分档） | 无代码改动 |

### 9.1 `link`：闭合链环 → 两段开口弧带

- 几何：两段 `arcBand`，半径 5、weight 2，各扫 270°、两端圆帽。上方弧带圆心
  (8, 8)，缺口为 0°→90°（朝东南），弧带从 90° 扫到 360°；下方弧带圆心
  (16, 16)，缺口为 180°→270°（朝西北），弧带从 270° 扫到 540°。两段沿 45°
  对角错开，缺口相对，带在中腰重叠；没有洞，也没有互扣。外包络在 2..22 安全区
  （浮点边界产生一条 info，见下）。
- **覆盖面积：80.94 → 100.53**（+24.2 %）。按本包当前的 outline 中位数
  **88.94** 计算是 **1.13×**，2× 线是 **177.88**；上限没有放宽。
- 校验：**0 error、0 未豁免 warning**；1 条被豁免的 `start.canonical`（上方弧带
  从缺口南端起笔）、1 条 `bounds.safe-area` info（弧带外包络的浮点边界落进
  0.5 容差）。2 条轮廓、24 段、每轮廓 10 个 cubic，均在预算内。
- 16 px：16×16 光栅放大图里能读出两个相连的环，不再是一个空心胶囊。

![link before and after](wave1-link-compare.png)

上图中每组左边是 16 px（1×），右边是 64 px（4×）；左边是旧版闭合 stadium，
右边是新版两段开口弧带。16 px 原尺寸也用于本包的总览网格。

真实 16 px 光栅的最近邻放大（左列 16 px ×8，第二列 24 px ×6；上两块是 link
的改后 / 改前，下两块是 alert-triangle 的改后 / 改前）：

![16 px raster check](wave1-stop2-16px-raster.png)

### 9.2 `alert-triangle`：补回感叹号的点

- 几何：竖线缩短并上移到 (12, 11.5)–(12, 14)，点是以 (12, 17.5) 为圆心、
  半径 1 的 `disc`。竖与点、点与底边、竖与两侧内边的实测净距分别是
  **1.50 / 1.50 / 1.51** 单位。
- **覆盖面积：120.09 → 122.34**（+1.9 %）。按当前 outline 中位数 88.94 是
  **1.38×**，同样在 2× 线内。
- 校验：**0 error、0 未豁免 warning**；被豁免 finding 从 2 条（两条长边的
  `start.canonical`）变成 **6 条**（再加 4 条 `spacing.minimum`）。豁免条目只增加
  一条：图标级 `spacing.minimum`，理由「没有点的感叹号读成竖线；竖与点、点与
  底边、竖与两侧内边各 1.5 单位」。**`MINIMUM_SPACING` 仍是 2，全局规则没有任何
  改动**；1.5 只是这个图标带理由的、可复核的偏差。5 条轮廓、38 段。
- 16 px：点的 2 单位直径在 16 px 下约 1.3 px，光栅放大图里可见；不带点时同一
  尺寸读作一条竖线。

![alert-triangle before and after](wave1-alert-triangle-compare.png)

### 9.3 旋转范围：只保留 `plus → close`

- manifest：`chevron-down → chevron-up`、`chevron-right → chevron-left` 删除
  `"rotation": "auto"`；只有 `plus → close` 保留。
- 门禁：`angularMonotonicity` 现在只判 `plus → close` 的 2 条配对轮廓，
  θ = −44.7096°、误差 **0.0000°**、单调；两个 chevron 不再被当作旋转探针，
  而是**平移**。把整个 V 翻半圈需要 ADR-016 Future work 的「声明式角度」，不是
  当前显式表能做到的事。
- 质量：15 对 × 4 模式 × 7 帧 = **420 帧**仍全部过门禁；移除两个 chevron 的
  `auto` 后，它们的质量值与 §3 相同（原本就是低于 20° 阈值的 no-op）。

全局最坏值（15 对，420 帧）：

| 规则 | 阈值 | 实测最坏 | 余量 |
|---|---:|---|---:|
| `quality.ink-ratio` 下限 | 0.80 | 0.8237（plus → minus，t = 0.625） | 2.9 % |
| `quality.ink-ratio` 上限 | 1.15 | 1.1327（bookmark → bookmark-solid，t = 0.375） | 1.5 % |
| `quality.self-intersection` | 0 | 0 / 420 帧 | — |
| `quality.winding-flips` | 0 | 0 / 420 帧 | — |
| `quality.point-travel` | 0.45 | 0.4162（menu → close，t = 0.875） | 8.1 % |
| `quality.angular-monotonicity` | 5° | 0.0000°（plus → close，link 0 / 1） | 100 % |

### 9.4 集合级数字的变化

- 被豁免 findings **48 → 53**（link +1、alert-triangle +4）；豁免条目
  **37 → 39**。
- outline 中位数 **82.80 → 88.94**：两个新几何进入了同一批 outline 面积，
  分位数随数据移动；`ink.outlier` 的 **2× 因子没变**，有效 2× 线从 165.60
  变为 **177.88**。这是集合统计的移动，不是规则放宽；没有任何质量阈值被改。
- 0 error / 0 未豁免 warning 保持不变。

## 10. 复现

```powershell
$env:PATH="C:\Program Files\nodejs;$env:PATH"
npm run check                                  # 类型 + 测试 + 依赖规则
npm run size                                   # 体积预算（morph 仍在 10 kB 内）

npm run evidence -w @fluxionkine/icons         # 重写 overview.html 与 morph-*.html
$env:FLUXIONKINE_WRITE_QUALITY_EVIDENCE="1"
npx vitest run packages/icons/test/quality.test.ts   # 重写 quality.md

npm run build -w @fluxionkine/playground       # dist/（vite preview 可起）
```

本包的 PNG 由 `overview.html` / `morph-*.html` 的对应元素截图，以及 390 / 768 /
1440 下的 `icons.html` 截图得到；构建产物与截图命令记录在
`docs/evidence/icons/README.md`。
