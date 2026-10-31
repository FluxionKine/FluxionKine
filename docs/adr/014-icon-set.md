# ADR-014: 图标集——构件模型、包位置与校验规则

- Status: Accepted
- Date: 2026-10-31
- 兑现任务卡：图标试点 P0（内部计划 `docs/tasks/icon-set-plan.md`，本地文档，不入库）
- 上位文档：ADR-004（包边界）、ADR-005（形变范围）、ADR-010（数字序列化）

## Context

v0.1 只有两个图标（☰ / ×），由一个一次性脚本
`tooling/icons/generate-demo-icons.mjs` 生成，生成器里的几何是手写的浮点运算。
实现图标集时暴露出两个问题：

1. **图标规范（内部设计文档）是先于图标写的，与实际实现有四处对不上。**
   规范要求轮廓之间至少间隔 2 单位、禁止自相交，而 `close.svg` 的两条胶囊
   在中心互相重叠，靠 nonzero 填充取并集；规范允许 `H` / `V`，生成器只写
   `M L C Z`；规范要求坐标优先取 0.5 的倍数，而胶囊端帽的控制点由
   `κ = 0.5522847498` 算出，必然是 `20.55` 这类派生值；规范要求起点取最上
   最左点，而斜向胶囊的起点必须落在端帽切点上。这些不是实现写错了，而是
   规范没有区分「设计约束」与「序列化约束」。不先定下来，校验器无法实现。
2. **图标没有归属的包。** 现在放在 `apps/playground/src/icons/`，是 Demo D
   的私有资源，其他包不能引用，也无法单独测试。

本 ADR 只记录工程决策：构件模型、包位置、依赖方向、校验规则。**不记录任何
造型参考**——所有几何都来自构件参数，见 §7。

## Decision

### 1. D-01 同向重叠的轮廓 = 并集，允许

- 两个**同向**（同为顺时针）的轮廓可以相交或包含。填充规则固定为 nonzero，
  重叠区域只填一次，视觉上就是并集。
- **最小间距 2 单位**只约束**边界不相交**的轮廓对。相交的轮廓对不适用间距
  规则（它们本来就是同一个连通区域）。
- 「禁止自相交」只约束**单个轮廓自身**，不约束轮廓之间。
- **反向（洞）轮廓不得与其他任何轮廓部分重叠**：洞必须严格位于某个外轮廓
  内部。部分重叠的洞在 nonzero 下会产生不可预测的填充，等于错误。
- 构件因此可以自由堆叠：✕ 的两条臂、＋ 的两条臂、☰ 的三条横条都是同向
  外轮廓。

校验器据此把「轮廓角色」作为**构件的输出元数据**，而不是靠几何反推：
`classifyContours` 用嵌套深度判断洞，遇到重叠并集会把一条臂判成洞
（它的代表点在另一条臂内部）。角色由构件声明，几何只用来自查
（声明为外轮廓就必须 `signedArea > 0`；声明为洞就必须 `signedArea < 0`
且被父轮廓包含）。

### 2. D-02 写出器只产出 `M L C Z`

- 写出器只产出 `M`、`L`、`C`、`Z` 四种命令，全部绝对坐标。
- 不产出 `H` / `V`（省下的字节不值得让校验器多一条分支），不产出
  `S` / `Q` / `T` / `A`。
- 内部设计文档里「允许 `H` / `V`」的条款改为「写出器只产出这四种；输入侧
  仍接受全部已支持命令」。

### 3. D-03 0.5 网格约束锚点，不约束控制点

- **锚点**：构件的设计参数——圆心、胶囊两端点、框角、弧带端点、多边形顶点。
  这些必须是 0.5 的整数倍。构件把锚点作为元数据返回，校验器据此检查。
- **派生锚点**：当锚点是由极坐标算出来的（45° 斜向胶囊的端帽中心、星形顶点），
  作者实际放的是**圆心**和角度，构件因此允许显式声明锚点集合。斜向胶囊声明
  圆心，星形声明圆心，心形声明圆心。
- **控制点**：由 `κ`、圆弧分段、旋转矩阵算出的派生值。它们只受「最多 2 位
  小数」约束。要求控制点落在 0.5 网格上等于禁止圆。
- 网格违约是 **warning**（不阻塞），精度违约是 **error**：前者是设计纪律，
  后者会破坏 ADR-010 的往返契约。

### 4. D-04 起点规范化降为 warning

- 外轮廓与洞都**优先**从最上、最左点开始，但这是约定不是约束。
- 斜向胶囊为了不把端帽四分之一圆切成两段，起点落在切点而不是最上点。
  对齐算法（`alignContours`）本身会枚举循环偏移和两种绕向，非规范起点只
  多花规划时间，不影响正确性。
- 校验器把它降为 **warning** 并输出实测起点与规范起点的距离。
- 构件自己决定起点，规则写进构件文档：胶囊从起端切点开始，圆环从顶点开始，
  框从左上圆角起点开始，弧带从起始角开始。

### 5. D-05 包位置：可发布的 `@fluxionkine/icons`

`packages/icons` 是图标集的唯一真源，也是本仓库第一个发布包：**`@fluxionkine/icons@0.1.0`，
MIT，`publishConfig.access: "public"`**。发布物由 `tsdown` 生成到 `dist/`，根导出与
`manifest.json` / `svg/*` 子路径都指向发布物；`files` 只带 `dist`、`svg`、`manifest.json`、
`README.md`、`PROVENANCE.md`、`LICENSE`。

`geometry` / `morph` 在源码里仍是依赖（依赖规则不变），但**构建时打进 icons 的
`dist`**，因此 npm 消费者只装一个包，不会去解析两个未发布的工作区包。`package.json`
把这两个包放在 `devDependencies`（本地构建/类型检查用），运行时不安装它们。

发布包纳入尺寸预算：`@fluxionkine/icons (bundled)` 26 KB gzip。实际发布仍要求
npm 账号拥有 `@fluxionkine` scope；ADR 只记录包形态，不记录上传动作。

### 6. 包结构与依赖规则

```text
packages/icons/                   publishable, version 0.1.0, MIT
├── package.json                  源码依赖 geometry / morph；两者构建时打包
├── tsdown.config.ts              dist 构建（ESM + d.ts，bundle 工作区依赖）
├── README.md / LICENSE           发布页与许可证
├── tsconfig.json                 lib: ES2022（无 DOM）
├── src/
│   ├── construct/                纯函数构件库：无 fs、无 DOM、无时间、无随机
│   │   ├── types.ts              ContourSpec / IconDefinition / CornerSpec / Variant
│   │   ├── points.ts             向量、极坐标、κ 弧、旋转与镜像
│   │   ├── contour.ts            闭合、反向
│   │   ├── pill.ts               胶囊：两端点 + 粗细 → 1 个闭合轮廓
│   │   ├── arc-band.ts           弧带：圆心、半径、起止角 / 两端点，两端圆帽
│   │   ├── ring.ts               圆环：外圆 + 反向内圆（洞）；`disc` 为实心圆
│   │   ├── frame.ts              圆角框：中心线框 + 反向内框；`solid` 时只返回实心外框
│   │   ├── polygon.ts            圆角多边形（播放三角、星形、心形、齿轮）
│   │   ├── compose.ts            旋转 / 镜像 / 平移，作用在坐标上
│   │   └── index.ts
│   ├── icons/<id>.ts             每个图标一个定义：调用构件 + 一句 concept
│   ├── write.ts                  IconShape → 规范化 d / SVG，precision 2
│   ├── validate.ts               本 ADR §8 的全部自动检查
│   ├── quality.ts                形变质量指标与门禁（ADR-014 Q2）
│   ├── catalog.ts                纯函数：文件名 → 内容（SVG + manifest.json）
│   └── index.ts                  导出构件、写出器、校验器、目录
├── svg/<id>.svg                  outline 生成物，入库，唯一真源
├── svg/<id>-solid.svg            solid 变体生成物（与 outline 同目录、同格式）
├── manifest.json                生成物，入库；条目带 variant / baseId 分组
├── PROVENANCE.md                 来源与偏差记录
├── dist/                         发布物：index.js + index.d.ts（git-ignored）
└── test/                         vitest
```

**variant 模型（A2）**：`IconDefinition.variant` 为 `"outline" | "solid"`，默认
outline。solid 变体有自己的 id `<base>-solid`，`baseId` 指回 outline，manifest
按 base id 相邻排列。solid 与 outline **共用同一批锚点与设计参数**，只改变轮廓
规则（框 → 实心圆角矩形、环 → disc、闭合形状去掉洞、胶囊保持不变）；**不允许
把描边加粗来冒充实心**。若 solid 与 outline 几何完全相同（play、pause 本来
就是实心），outline 条目声明 `solidSameAsOutline: true`，不生成第二份 SVG。
`ink.outlier`（§8 规则 18）按 variant 分组各算中位数，实心变体不与描边图标
混在一起比较。

依赖方向（写进 `.dependency-cruiser.cjs`）：

| 规则 | 内容 |
|---|---|
| `icons-allowed-deps` | `icons` 只能依赖 `geometry` 和 `morph`，不得依赖 `core` / `dom` |
| `engine-does-not-depend-on-icons` | `core` / `geometry` / `morph` / `dom` 不得依赖 `icons` |
| 既有 `no-node-builtins-in-src` | `src/` 不碰 Node 内置模块；写盘只发生在 `test/generate.test.ts` |

`catalog.ts` 只返回字符串。写盘、读盘、`process.env` 都留在测试里，这样
预览页可以在浏览器里直接调用构件、写出器与校验器。

生成与比对都通过 vitest 跑（工作区 `exports` 指向 `src/index.ts`，裸跑 `node`
会报 `ERR_MODULE_NOT_FOUND`；仓库里没有 tsx / vite-node，也不为此新增依赖）：

```sh
npm run generate -w @fluxionkine/icons     # 写盘
npx vitest run packages/icons/test/generate.test.ts   # 防漂移比对
```

### 7. 几何来源：只有构件参数

- 每个图标的坐标只能由 `src/construct/` 的构件按参数生成。图标文件里出现的
  数字是**设计参数**（端点、圆心、半径、角度、粗细），不是从别处抄来的坐标。
- 不读取、不复制任何第三方图标集的坐标，包括 MIT / ISC 许可的集合；
  设计参考只用于确定题材与细节层级（`references/README.md` 的 clean-room 规则）。
- 构件内不得使用 `Math.random`，不得依赖时间、时区、locale、`Object.keys`
  顺序以外的环境状态。同样的参数必须产出逐字节相同的 SVG。
- 旋转在 90° 的整数倍上使用精确的 `cos` / `sin` 值（0 / ±1），避免
  `Math.cos(Math.PI / 2) = 6.12e-17` 这类噪声进入坐标。

### 8. 校验规则（`validate.ts`）

对每个图标输出 `error` / `warning` / `info` 三级结构化结果。级别与阈值：

| # | 规则 | 级别 |
|---|---|---|
| 1 | 根元素 `svg`、`xmlns`、`viewBox="0 0 24 24"`，只有一个 `<path fill="currentColor">`，无 `<title>` 以外的子元素 | error |
| 2 | `d` 只含 `M L C Z`，全部绝对坐标 | error |
| 3 | 每个坐标解析后与写出值往返一致；小数位 ≤ 2 | error |
| 4 | 构件声明的锚点全部落在 0.5 网格上 | warning |
| 5 | 每个子路径以 `M` 开始、以 `Z` 结束；无长度为 0 的段；无相邻重复点 | error |
| 6 | 声明为外轮廓的 `signedArea > 0`，声明为洞的 `signedArea < 0` | error |
| 7 | 单个轮廓不自相交（64 点重采样后做线段相交检测） | error |
| 8 | 洞严格位于某个外轮廓内部，且不与任何轮廓部分重叠 | error |
| 9 | 同向轮廓相交 → 记为并集关系 | info |
| 10 | 边界不相交的轮廓对的最小距离 ≥ 2 | warning |
| 11 | 每个轮廓的最小特征宽度 ≥ 2 | warning |
| 12 | 轮廓数 ≤ 6 / ≤ 10；每个轮廓三次段数 ≤ 12 / ≤ 24；总段数 ≤ 60 / ≤ 120 | 超目标 warning，超上限 error |
| 13 | 包围盒在 `[0, 24]` 内；主体在安全区 `[2, 22]` 内（尖角容差 0.5） | 出画布 error，出安全区 warning |
| 14 | 起点距最上、最左点不超过一个线重（2 单位） | warning |
| 15 | 形变对 `contourMap` 完整（**两侧**：每个 `from` 恰好一次，每个 `to` 恰好一次；出现用 `to`、消失用 `from: null`） | error |
| 16 | `contourMap` 与 `matchContours` 的结果一致 | info（ADR-015 起表是权威，匹配结果只作参考） |
| 17 | 圆角半径按构件类型检查：框 ∈ {1, 2}；多边形外轮廓尖角（内角 < 60°）≤ 1、圆瓣 ≤ 2.6、反射角必须是 0；实心多边形 ≤ 2.5；洞按墨的凹边界处理，尖角按圆瓣上限 2.6 | warning（A0 新增） |
| 18 | `ink.outlier`：outline 图标的真实覆盖面积超过本 variant 中位数的 2 倍 | warning（A0 新增，集合级） |

规则 17 的范围不是拍脑袋定的，它由试点集实测反推（见 Revision log 的 A0 条）：
`heart` 的瓣 2.2–2.6、尖 1.2（内角 76°）、`star` 外层尖 0.7（内角约 50°）与内星
尖 1.3（洞）、`play` 2.5（实心）、`settings` 齿尖 0.5（内角约 99°）。把它们放进
同一个 {1, 2} 会同时逼钝星形、逼方心形；按构件类型 + 顶点角度分档才能既约束
新图标、又不改写已评审的几何。多边形顶点在构造时把内角写入 `CornerSpec`，
校验器不靠几何反推构件类型（与 D-01 的轮廓角色同一原则）。

规则 18 是**集合级**规则：一个图标不知道同伴，所以 `validateIcon(icon)` 单独
调用时不跑它；`validateSet` 按 variant 分组算中位数，再带 median 调用
`validateIcon(icon, { inkMedian })`。outline 与 solid 各自计算，不混排。

三处需要精确定义，否则规则无法复核：

- **最小特征宽度**：在每个轮廓的 64 点采样上，沿**内向法线**找第一个自交点的
  距离，取全部采样点的最小值。它就是「该点的局部厚度」：2 单位描边的值恰为
  2，细条会小于 2，实心大块会远大于 2。锐利凸角会天然测出小值——那正是规范
  §2.2 所说的「小于 2 的凸起」，按轮廓报告一次并写明实测值。环的壁厚由规则
  10 兜住（内圆与外圆之间的距离）。
- **最小距离**：两条轮廓的 64 点折线之间的最小点—线段距离。相交的轮廓对
  （规则 9 已记为并集）不参与。**另有两条例外**，都是「描边用外轮廓 + 洞表示」
  带来的必然结果：

  1. 若一条轮廓已经与某个「外轮廓 + 洞」组的**外轮廓相交**（被并进了那条描边），
     它与该洞之间的距离不计——描边厚度本身由外轮廓与洞的那一对来量。
  2. 若两条轮廓**都**与第三条轮廓相交（它们已经通过某段描边连成一体），它们
     之间的距离不计。`trash` 的提手 → 盖板 → 桶身、`bell` 的铃身 → 底边 → 铃舌
     都是这种串联结构，跨过连接段量出来的只是那段描边的厚度。

  没有这两条例外，任何贴着框体边缘的构件（锁梁、桶盖、屋顶、提手）都会因为它
  落在 2 单位描边带内而被误报。
- **起点**：规范 §4.6 的最上/最左是**约定**。允许起点偏离一个线重（2 单位）
  以内，因为构件的起笔点在端帽切点或弧的起始角上，这些位置离极值点本来就
  不超过一个线重；超过一个线重说明起点落在了轮廓的另一处，才值得报告。

规则 11 / 12 / 14 的 warning 不阻塞发布，但必须在评审包中逐条写明理由。

### 9. D-06 显式豁免：warning 可以豁免，error 不可以

试点收尾时 24 个图标共 18 条 warning：16 条 `start.canonical`（构件起笔点的约定，
D-04）、2 条 `eye` 的 `spacing.minimum`（试点收尾第 3 项）。它们都有书面理由，却
每次都出现在报告里，会把真正新出现的 warning 淹没。所以图标定义可以带一张豁免表：

```ts
waivers: [
  { rule: "start.canonical", contour: "falling stroke", reason: "…" },
  { rule: "spacing.minimum", contour: "pupil", reason: "…" },
]
```

规则：

- **只有 advisory 规则可以豁免**（`WAIVABLE_RULES`）：`grid.anchors`、
  `spacing.minimum`、`detail.minimum`、`bounds.safe-area`、`start.canonical`、
  `corner.radius-range`、`ink.outlier`。
  这七条在 §8 里**永远**是 warning，从不升为 error。`complexity.*`、
  `bounds.canvas`、`svg.*`、`path.*`、`winding.role`、`hole.containment`、
  `morph.contour-map` 都可能在硬上限处变成 error，因此不开放。
- **豁免不能作用于 error**：即使有人手写一条命中 error 规则的豁免，严重级别
  也不会改变；豁免定义本身报 `waiver.rule` 错误。
- 定义校验：`reason` 不能为空（`waiver.reason` 错误）；`contour` 必须是该图标的
  轮廓名（`waiver.contour` 错误）；命中不到任何 finding 的豁免报 `waiver.unused`
  warning —— 过期豁免本身是噪音，必须删掉。
- 被豁免的 finding **保留在报告里**：级别降为 `info`，消息追加 `[waived: 理由]`，
  `Finding.waiver` 带上规则与理由，`IconReport.waived` 计数。评审包仍然能看到
  「这里有一条被接受的偏差」，而 warning 计数归零。
- 目标：**0 个未豁免 warning**。此后报告里出现的任何 warning 都是新问题。
- 图标级的间距偏差也走这条通道：例如 `alert-triangle` 为了放下感叹号点，允许
  竖、点、底边之间的净距降到 1.5 单位，就在该图标定义里写一条
  `spacing.minimum` 豁免并给出理由。**`MINIMUM_SPACING` 仍是 2**，这不是全局
  阈值改动，也不会为别的图标放行。

## Consequences

- 校验器可以独立运行在浏览器里：`validateIcon(definition)` 只吃构造结果，
  `validateSvg(text)` 只吃字符串，两者都不碰文件系统。
- `packages/icons` 成为 SVG 的唯一真源；本地评审工作台（`apps/playground`，
  不入库、不是 workspace）通过 `@fluxionkine/icons` 的 `catalog()` 取内容，
  不再有第二份 SVG 副本。
- `tooling/icons/generate-demo-icons.mjs` 退役，它的 `pill` 逻辑由
  `construct/pill.ts` 承接；menu / close 的生成结果必须与已入库文件逐字节
  一致（由 `test/generate.test.ts` 守住）。
- 试点时 icons 不进 `.size-limit.json`；2026-10-31 打包后以 26 KB gzip 进入
  预算表（`@fluxionkine/icons (bundled)`）。
- 完整图标集已通过 Wave 1 与 STOP-2 评审；本 ADR 记录的 24 个试点图标、6 个
  形变对和后续 66 个 mark 都以 `packages/icons` 为唯一真源。

## 试点收尾时由实现方定下的问题

P4 结束时暴露出来的七个选择，owner 授权实现方决定。结论与理由：

| # | 问题 | 决定 | 理由 |
|---|---|---|---|
| 1 | ADR-014 是否转 Accepted | **Accepted** | 五条冲突决策都已实现并被测试钉住；「风格是否成立」是视觉评审的问题，与本 ADR 的工程决策无关，不因此挂起 |
| 2 | menu → close 的对应表跟随意图还是跟随匹配器 | **保持意图** | 规范 §5.1 把该字段定义为设计意图，并要求冲突「在审查中指出」；改成跟随匹配器会删掉这个信号。表与渲染的差异写在 `packages/icons/PROVENANCE.md`，帧条里也能直接看到 |
| 3 | eye / eye-off 的瞳孔是否缩小以消掉 2 条 warning | **不缩小，保留 r = 2.2** | 2 单位描边 + 2 单位净空在任何杏仁开口里都放不下瞳孔；把瞳孔缩到 r = 1 会让它在 16 px 下消失，等于为了让校验器闭嘴而牺牲可读性。与齿轮锐齿、星形尖角同一条原则：几何服从设计，规则负责报告 |
| 4 | 起点规则（规则 14）是否继续放宽 | **不动** | 阈值 2 单位已经只对「起点落在轮廓另一端」的情况报警；端帽顶点那类偏移（≤ 2 单位）不会再报。其余 16 条是真实偏差，按计划「warning 逐条写理由」处理，不放宽上限 |
| 5 | `frame` 的框体语义 | **中心线框**（边框厚 = weight） | 与 `ring` 的半径同构；P4 修掉的「边框只有 1 单位」是缺陷不是风格。已写进 `frame.ts` 与本 ADR §6 |
| 6 | 斜向胶囊把圆心作为锚点 | **接受** | 45° 端帽中心是无理数，作者真正放的是圆心与角度；构件允许显式声明锚点集合（规则 4 的「派生锚点」），斜向胶囊、星形、心形、需要旋转的弧带都这样声明 |
| 7 | 是否发布成包 | 试点保持 private；**2026-10-31 改为可发布** | 试点没有发布产物；完成 Wave 1 + STOP-2 后 owner 决定作为 `@fluxionkine/icons@0.1.0` 打包（见 Revision log） |

## Open questions carried over (不阻塞)

| ID | 问题 | 本 ADR 采取 |
|---|---|---|
| I-01 | 基础粗细 2 是否适用于所有族 | 全局统一 2；族级覆盖需要新 ADR |
| I-02 | 轮廓数目标 ≤ 6 | 采用，试点数据用于 v0.4 复核 |
| I-03 | 是否允许内部岛 | 试点不用；校验器按声明角色放行 |
| I-04 | 尖角形变是否需要专门规则 | 暂不加，由形变不变量测试与视觉评审决定 |
| I-05 | 16 px 独立变体 | 试点不做；评审包只标出 16 px 变淡的图标 |

## Alternatives rejected

- **改规范让重叠合法、但不改校验器**：校验器仍会按嵌套深度判洞，重叠并集
  会被误报成「洞的绕向错误」。必须同时改角色的来源。
- **用布尔运算求并集后再写出**：需要引入多边形布尔库（新运行时依赖），
  且并集结果会把两条胶囊合并成一条 8 段以上的外轮廓，形变时轮廓数变化，
  与 ADR-005 的「轮廓数相等或显式声明对应」相冲突。
- **把图标放进 `apps/playground`**：无法被其他包引用，也无法在 Node 里测试
  校验器；且 Demo D 与预览页会各存一份 SVG。
- **给 icons 加 tsdown 构建产物并纳入体积极限**（试点阶段的判断）：当时没有
  发布产物，预算只会变成噪音。2026-10-31 打包后已加 tsdown 与 26 KB gzip
  预算，见 Revision log。

## Revision log

- 2026-10-31: 初稿（Proposed）。记录 D-01 ～ D-05 的决策、包结构与依赖
  规则、校验器 16 条规则及其阈值。
- 2026-10-31（P1～P4 收尾）：转 Accepted，并按实现结果修订：

  - §6 文件树补上 `contour.ts`、`ring.ts` 的 `disc`、`arc-band.ts` 的
    `arcBandThrough`；`frame` 明确为中心线框。
  - §8 规则 4：允许构件声明锚点集合（派生锚点）。
  - §8 规则 10：增加「已并入描边带内的轮廓，与那条描边的洞之间不计间距」
    的例外，并把间距容差提到 0.05（64 点折线对 2 单位间距的低估）。
  - §8 规则 14：容差定为一个线重（2 单位）；起点检查改用 256 点重采样，
    因为答案是极值点而不是顶点。
  - 新增「试点收尾时由实现方定下的问题」，记录 owner 授权的七项决定。
  - `lock` → `unlock` 改为同一段拱形绕铰链旋转 32°：四分之一弧的中间帧
    会把锁梁缩进桶身，并集变糊。
- 2026-10-31（Q1，[ADR-015](015-explicit-contour-correspondence.md)）：
  - §8 规则 15 改为检查**两侧**完整性；新增「目标侧轮廓没有条目」的错误。
  - §8 规则 16 由 warning 降为 info：对应表现在是引擎的输入，自动匹配只是参考。
  - manifest 的 `contourMap` 改为三态（配对 / `to: null` 消失 / `from: null`
    出现），`play → pause` 补 `{ from: null, to: 1 }`、`eye → eye-off` 补
    `{ from: null, to: 3 }`。图标几何与 24 个 SVG 字节未变。
- 2026-10-31（Q3，与 Q2 并行执行；Q2 的阈值修订见下一条）：新增 D-06 显式豁免
  （§9）。18 条 warning 全部转为带理由的豁免 —— 16 条 `start.canonical`（14 个
  图标）、`eye` 的 2 条 `spacing.minimum` —— 于是校验报告里 **0 个未豁免
  warning**，被豁免的条目仍以 `info` 出现并写明理由。新增 `waiver.rule` /
  `waiver.reason` / `waiver.contour` 三个 error 与 `waiver.unused` 一个 warning
  来校验豁免表本身。图标几何与 24 个 SVG 字节未变。
- 2026-10-31（Q2，形变质量门禁）：新增 `packages/icons/src/quality.ts`（纯函数）
  与 `test/quality.test.ts`，把「好看」变成四个可测指标；阈值由 6 个形变对 ×
  4 种模式 × t ∈ {0.125, …, 0.875} 的 **168 帧实测值**标定（使用 manifest 的
  显式对应表，完整明细见 `docs/evidence/icons/quality.md`）：

  - `quality.ink-ratio` ∈ [0.80, 1.15]：中间帧真实覆盖面积 ÷ 两端覆盖面积的
    线性插值。24×24 画布按 8× 超采样成 192×192 子像素，逐扫描行按 **nonzero**
    填充规则累计，面积 = 覆盖子像素数 / 64；两端面积由同一光栅器测得。**不能**
    用有向面积之和，否则同向重叠（✕ 的两条臂）会被重复计算。实测下限
    `plus → minus` t = 0.625 的 0.8237（余量 2.9 %）：消失的垂直条按 ADR-015 §3
    塌缩到自身质心，面积按 (1-t)² 收缩，而门禁按面积线性插值比较，这段损失是
    塌缩机制的固有结果。实测上限 `plus → close` t = 0.5 的 1.1081（余量 3.8 %）：
    逐点线性插值不是刚体旋转，45° 旋转的中间帧必然变胖。上限取 1.15 而不是
    建议起点的 1.2，因为现有最差帧只到 1.1081，1.2 等于允许「变胖 20 %」通过；
    下限 0.80 沿用计划起点，比实测最差值再低 2.9 %。
  - `quality.self-intersection` = 0、`quality.winding-flips` = 0：168 帧实测
    全为 0。两者是整数计数、没有测量噪声，因此不设容差；一旦非零即回归
    （打结或翻面），直接失败，不需要豁免。
  - `quality.point-travel` ≤ 0.45：单个采样点（每轮廓的 `M` 点 + 所有 `L` / `C`
    的端点）相对其 t = 0 位置的最大位移 ÷ 24。实测最大 `menu → close`
    adaptive 模式 t = 0.875 的 0.4162（polyline 与 bezier 同值；≈ 10.0 用户单位，
    45° 臂交换不可避免，余量 8.1 %）。0.45 ≈ 10.8 单位，仍能拦住「采样点滑过
    半个画布」这类回归。
  - 门禁结构：`QUALITY_THRESHOLDS` 是硬阈值，`qualityViolations()` 按
    pair → mode → t → rule 的固定顺序产出违例；测试用 `QUALITY_WAIVERS`
    （rule id + 形变对 + 理由）做数据化例外清单，断言「未豁免违例 = 0」，并
    反向断言「每条豁免都对应真实违例」（过期豁免失败）。现状 168 帧 0 违例，
    豁免表为空；将来若出现超阈值的形变对，条目写进这张表（形变对 + 规则 +
    理由，与 §9 的图标级豁免同一格式），而不是放宽阈值。
  - 已知限制（不是缺陷）：逐点线性插值对大于 90° 的旋转（如未来的
    `chevron-down ↔ chevron-up`）会让中间帧塌向中心，`inkRatio` 会远低于 0.80；
    这类形变需要旋转插值，本阶段不做，列为 ADR-015 Future work 的候选问题。
    `plus → close` 的变胖与 `plus → minus` 的收缩损失属于同一类限制，已在
    `quality.md` 的「已知限制」里写明。
- 2026-10-31（Wave 1 · A0，规则修订与 variant 模型）：按 `de7a3d6` 的评审答案与
  实测数据修订两条规则、定义 variant：

  - **规则 17 `corner.radius-range`（warning）**：圆角不再用全局 `{1, 2}`，改按
    构件类型分档：框 ∈ {1, 2}；多边形外轮廓尖角（内角 < 60°）≤ 1、圆瓣 ≤ 2.6、
    反射角 = 0；实心多边形 ≤ 2.5；洞是墨的凹边界，尖角按圆瓣上限 2.6。依据是
    试点几何实测：`star` 外层尖 0.7（内角约 50°）与内星尖 1.3（洞）、
    `heart` 瓣 2.2–2.6 与尖 1.2（内角 76°）、`play` 2.5（实心）、`settings`
    齿尖 0.5（内角约 99°）。内角由 `polygon` 在构造时写入 `CornerSpec`，校验器
    按声明检查，不从几何反推。该规则加入 `WAIVABLE_RULES`（永远 warning）。
  - **规则 18 `ink.outlier`（warning，集合级）**：outline 图标的真实覆盖面积
    （8× 超采样 nonzero，与 `quality.ts` 同一个光栅器）超过本 variant 中位数的
    **2 倍**即报警。标定依据：`settings` 的实心齿轮实测 192.50，是当时中位数
    78.62 的 2.45 倍，也是唯一超过 2 倍的图标；第二名 `home` 128.06（1.63 倍）。
    2 是能标出已确认异常的最小整数倍，且全套已评审图标都在线下。solid 变体
    单独算中位数，不与 outline 混排。规则由 `validateSet` 传入 median 触发；
    `validateIcon(icon)` 单独调用不跑它。该规则加入 `WAIVABLE_RULES`。
  - **variant 模型**写进 §6：`variant?: "outline" | "solid"`（默认 outline）、
    solid 文件 `svg/<base>-solid.svg`、`baseId` 分组、`solidSameAsOutline`
    声明；solid 与 outline 共用锚点，只换轮廓规则，禁止加粗描边冒充实心。
  - `frame` / `ring` 构件相应增加 `solid` 选项（框 → 实心圆角矩形、环 → disc），
    `polygon` 增加 `solid` 标记（供规则 17 的 2.5 档使用），`frame` 增加
    `anchors` 覆盖（旋转放置时以中心为设计键）。试点 24 个图标的几何未改，
    只是 `play` 的三角形声明为 solid；`menu` / `close` 字节不变。
- 2026-10-31（Wave 1 · A5，与 ADR-016 汇合）：B 线合入 `rotation: "auto"`
  之后，A 线把三个旋转探针（`plus → close`、`chevron-down ↔ chevron-up`、
  `chevron-right ↔ chevron-left`）在 manifest 里声明 `"rotation": "auto"`，
  `MorphPair` 增加同名字段，manifest、形变台与评审包都把它传给
  `createMorphPlan`。`quality.ts` 新增第五个指标 `angularMonotonicity`
  （Procrustes 角随 t 展开后不得反向，t = 1 与两端旋转最优拟合角的误差 ≤ 5°；
  规则 id `quality.angular-monotonicity`，只判声明了 rotation 的配对；配对
  轮廓按 ADR-015 的输出顺序取，收缩/出现链接跳过）。实测：`plus → close`
  θ = −44.7096°，角度误差 0.0000°、全程单调，inkRatio 1.0376–1.1081 →
  **0.9837–1.0015**；两个 chevron 的 θ 只有 0.77° / 0.00°，低于 ADR-016 的
  20° 阈值，`auto` 是 no-op（两条臂全等且平行，最短运动规则选择不转，
  ADR-016 §5），显式表继续作为回退。15 对 × 4 模式 × 7 帧 = 420 帧仍为
  0 违例；默认路径（不传 rotation）的 pilot 黄金摘要与 Wave 1 摘要均逐字节
  通过。
- 2026-10-31（Wave 1 · STOP-2，owner 决定后的收尾）：七个问题的决定见
  `docs/evidence/icons/wave1-review.md` §9，其中三处改变了实现：

  - **`link` 重画为两段 270° 开口弧带**（半径 5、weight 2、圆帽，圆心 (8, 8) /
    (16, 16)、缺口相对并沿对角错开，带在中腰重叠）。没有洞、没有互扣；覆盖
    面积 80.94 → **100.53**，为本包 outline 中位数 88.94 的 1.13×（2× 线
    177.88）。新增 1 条 `start.canonical` 豁免（上方弧带从缺口南端起笔）。
  - **`alert-triangle` 补回感叹号点**：竖线缩短上移为 (12, 11.5)–(12, 14)，
    点为 (12, 17.5)、r = 1 的 `disc`。竖/点/底边与竖/两侧内边净距 1.50 / 1.50 /
    1.51，按 §9 的图标级 `spacing.minimum` 豁免记录，理由「没有点的感叹号读成
    竖线」；`MINIMUM_SPACING` 仍为 2。覆盖面积 120.09 → **122.34**，新增 4 条
    被豁免 finding。集合的被豁免 findings 48 → **53**，豁免条目 37 → **39**；
    0 error、0 未豁免 warning。
  - **旋转范围收窄**：`chevron-down → chevron-up` 与
    `chevron-right → chevron-left` 删除 `rotation: "auto"`，只保留
    `plus → close`（θ = −44.7096°、误差 0.0000°）。`angularMonotonicity` 门禁
    随之只覆盖 **1 个探针、2 条配对轮廓**；两个 chevron 是**平移，不是旋转**，
    整个 V 翻半圈要等 ADR-016 Future work 的显式角度。15 对 × 4 模式 × 7 帧
    = 420 帧仍 0 违例，各质量阈值未改。
  - 集合的 outline 覆盖面积中位数随两个新几何变为 **88.94**（原 82.80）；
    `ink.outlier` 的 2× 因子不变。这是集合统计的移动，不是阈值放宽。
- 2026-10-31（打包 `@fluxionkine/icons@0.1.0`，发布准备）：owner 决定把图标集
  作为 npm 包发布，D-05 从「私有工作区」改为「可发布包」。决定与落地：

  - **包身份**：`@fluxionkine/icons`、`0.1.0`、MIT（许可证文件放在
    `packages/icons/LICENSE`，不改变仓库里仍未授权引擎包的许可状态）、
    `publishConfig.access: "public"`、仓库/主页/issue 字段。
  - **构建**：`tsdown` 生成 `dist/index.js` + `dist/index.d.ts`；根导出和
    `manifest.json` / `svg/*` / `package.json` 子路径都指向发布物，`prepack`
    先构建。
  - **自包含**：`geometry` / `morph` 的源码依赖不变，但 `deps.alwaysBundle`
    把工作区依赖打进 icons 的 `dist`；发布包的 `devDependencies` 只服务本地
    构建，npm 消费者不需要另外安装两个未发布包。
  - **发布内容**：`dist`、66 个 `svg/*.svg`、`manifest.json`、`README.md`、
    `PROVENANCE.md`、`LICENSE`。`npm pack` 共 73 个文件、84.3 kB tarball。
  - **尺寸预算**：`@fluxionkine/icons (bundled)` 26 KB gzip（实测 23.85 kB）。
  - **本地评审工作台**：`apps/playground` 不再入库、不再是 workspace；它只
    作为本地消费方保留在磁盘上。发布包不依赖它。
  - 实际 `npm publish` 仍需 npm 账号拥有 `@fluxionkine` scope；本轮只做
    package 形态与 `npm pack` 验证，不执行上传。
