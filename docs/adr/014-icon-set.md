# ADR-014: 图标集——构件模型、包位置与校验规则

- Status: Proposed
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

### 5. D-05 包位置：私有工作区 `packages/icons`

`packages/icons` 是 private 工作区（`private: true`、`version 0.0.0`），没有
发布产物，因此**不进 `.size-limit.json`**、不参与 `npm run size` 的预算。
完整图标集是否发布成包，等试点通过 owner 视觉评审后另行决定。

### 6. 包结构与依赖规则

```text
packages/icons/                   private: true, version 0.0.0
├── package.json                  依赖: @fluxionkine/geometry, @fluxionkine/morph
├── tsconfig.json                 lib: ES2022（无 DOM）
├── src/
│   ├── construct/                纯函数构件库：无 fs、无 DOM、无时间、无随机
│   │   ├── types.ts              ContourSpec / IconShape / Anchor 元数据
│   │   ├── points.ts             向量、极坐标、κ 弧、旋转移镜
│   │   ├── pill.ts               胶囊：两端点 + 粗细 → 1 个闭合轮廓
│   │   ├── arc-band.ts           弧带：圆心、半径、起止角、粗细，两端圆帽
│   │   ├── ring.ts               圆环：外圆 + 反向内圆（洞）
│   │   ├── frame.ts              圆角框：外圆角矩形 + 反向内圆角矩形
│   │   ├── polygon.ts            圆角多边形（播放三角、星形、心形）
│   │   ├── compose.ts            旋转 / 镜像 / 平移，作用在坐标上
│   │   └── index.ts
│   ├── icons/<id>.ts             每个图标一个定义：调用构件 + 一句 concept
│   ├── write.ts                  IconShape → 规范化 d / SVG，precision 2
│   ├── validate.ts               本 ADR §8 的全部自动检查
│   ├── catalog.ts                纯函数：文件名 → 内容（SVG + manifest.json）
│   └── index.ts                  导出构件、写出器、校验器、目录
├── svg/<id>.svg                  生成物，入库，唯一真源
├── manifest.json                 生成物，入库
├── PROVENANCE.md                 来源与偏差记录
└── test/                         vitest
```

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
| 14 | 起点 = 最上、最左点 | warning |
| 15 | 形变对 `contourMap` 完整（每个 `from` 恰好一次，非空 `to` 不重复、不越界） | error |
| 16 | `contourMap` 与 `matchContours` 的结果一致 | warning |

两处需要精确定义，否则规则无法复核：

- **最小特征宽度**：`2 · |signedArea| / perimeter`。细长条的宽度、环的壁厚
  都能被它抓住；它不会把「实心大三角」误判成细节不足。环的壁厚由规则 10
  兜住（内圆与外圆之间的距离）。
- **最小距离**：两条轮廓的 64 点折线之间的最小点—线段距离。相交的轮廓对
  （规则 9 已记为并集）不参与。

规则 11 / 12 / 14 的 warning 不阻塞发布，但必须在评审包中逐条写明理由。

## Consequences

- 校验器可以独立运行在浏览器里：`validateIcon(definition)` 只吃构造结果，
  `validateSvg(text)` 只吃字符串，两者都不碰文件系统。
- `packages/icons` 成为 SVG 的唯一真源；playground 通过 `@fluxionkine/icons`
  的 `catalog()` 取内容，不再有第二份 SVG 副本。
- `tooling/icons/generate-demo-icons.mjs` 退役，它的 `pill` 逻辑由
  `construct/pill.ts` 承接；menu / close 的生成结果必须与已入库文件逐字节
  一致（由 `test/generate.test.ts` 守住）。
- 因为 icons 不进 `.size-limit.json`，`npm run size` 的预算表不变。
- 完整图标集仍待 owner 视觉评审；本 ADR 只覆盖 24 个试点图标与 6 个形变对。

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
- **给 icons 加 tsdown 构建产物并纳入体积极限**：试点阶段没有发布产物，
  预算只会变成噪音；等图标集定型再决定发布形态。

## Revision log

- 2026-10-31: 初稿（Proposed）。记录 D-01 ～ D-05 的决策、包结构与依赖
  规则、校验器 16 条规则及其阈值。
