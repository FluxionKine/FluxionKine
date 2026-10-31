# 形变质量实测（Q2 门禁 + Wave 1）

全部数字由 `packages/icons/src/quality.ts` 在真实规划器产出的帧上测得：
15 个形变对 × 4 种模式 × t ∈ {0.125, 0.25, …, 0.875}，共 420 帧。
形变使用 manifest 的**显式对应表**（ADR-015），即预览页与 Demo 实际渲染的
路径；没有手写数字，也没有目测。

## 复现

PowerShell，仓库根目录（写盘是 opt-in 的，`npm test` 不会写这个文件）：

```powershell
$env:FLUXIONKINE_WRITE_QUALITY_EVIDENCE="1"
npx vitest run packages/icons/test/quality.test.ts
```

## 指标定义

| 指标 | 规则 id | 定义 |
|---|---|---|
| `inkRatio` | `quality.ink-ratio` | 中间帧**真实覆盖面积** ÷ 两端覆盖面积的线性插值。24×24 画布按 8× 超采样成 192×192 子像素，逐扫描行按 **nonzero** 填充规则累计，面积 = 覆盖子像素数 / 64；两端面积由同一光栅器测得。1 = 不胖不瘦 |
| `selfIntersections` | `quality.self-intersection` | 单个轮廓内部**非相邻**线段的相交次数（64 点重采样，与校验器规则 7 同采样；零长边跳过） |
| `windingFlips` | `quality.winding-flips` | 中间帧 `signedArea` 符号与两端（两端均非零）都不一致的轮廓数 |
| `maxPointTravel` | `quality.point-travel` | 单个采样点相对其 t = 0 位置的最大位移 ÷ 24（画布比例） |
| `angularMonotonicity` | `quality.angular-monotonicity` | 每条配对轮廓的 Procrustes 角随 t 展开后不得反向，且 t = 1 的角度与两端**旋转最优**拟合角相差 ≤ 5°（ADR-016 B1；只判声明了 `rotation: "auto"` 的探针） |

## 阈值与实测余量（ADR-014 Revision log）

| 规则 id | 阈值 | 实测最坏值 | 余量 |
|---|---:|---|---:|
| `quality.ink-ratio` | 0.80 ≤ x ≤ 1.15 | 下限 0.8237（plus → minus，fixed/polyline，t = 0.625）；上限 1.1327（bookmark → bookmark-solid，fixed/bezier，t = 0.375） | 下限 2.9 %；上限 1.5 % |
| `quality.self-intersection` | = 0 | 0（全部 420 帧） | 无容差：整数计数，出现即回归 |
| `quality.winding-flips` | = 0 | 0（全部 420 帧） | 无容差：整数计数，出现即回归 |
| `quality.point-travel` | ≤ 0.45 | 0.4162（menu → close，adaptive/polyline，t = 0.875） | 8.1 % |
| `quality.angular-monotonicity` | 角度误差 ≤ 5°，单调 | 0.0000（plus → close，link 0） | 100.0 % |

## 总览（每对的最坏帧）

| 形变对 | inkRatio 最小 | inkRatio 最大 | 自交最大 | 翻面最大 | 位移最大 |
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
| bookmark → bookmark-solid | 1.0481 | 1.1327 | 0 | 0 | 0.2330 |
| chevron-down → chevron-up | 0.9774 | 0.9848 | 0 | 0 | 0.2593 |
| chevron-right → chevron-left | 0.9789 | 0.9848 | 0 | 0 | 0.2552 |

## 旋转探针的角度（ADR-016 B1）

| 形变对 | link | 期望角（旋转最优） | 实测角 | 误差 | 单调 |
|---|---:|---:|---:|---:|---|
| plus → close | 0 | -44.7096° | -44.7096° | 0.0000° | 是 |
| plus → close | 1 | -44.7096° | -44.7096° | 0.0000° | 是 |
| chevron-down → chevron-up | 0 | 0.7670° | 0.7670° | 0.0000° | 是 |
| chevron-down → chevron-up | 1 | 0.7670° | 0.7670° | 0.0000° | 是 |
| chevron-right → chevron-left | 0 | 0.0000° | 0.0000° | 0.0000° | 是 |
| chevron-right → chevron-left | 1 | 0.0000° | 0.0000° | 0.0000° | 是 |


## 逐对逐帧

### menu → close

| 模式 | t | inkRatio | selfIntersections | windingFlips | maxPointTravel |
|---|---:|---:|---:|---:|---:|
| fixed/polyline | 0.125 | 1.0035 | 0 | 0 | 0.0594 |
| fixed/polyline | 0.25 | 1.0091 | 0 | 0 | 0.1189 |
| fixed/polyline | 0.375 | 1.0139 | 0 | 0 | 0.1782 |
| fixed/polyline | 0.5 | 0.9767 | 0 | 0 | 0.2377 |
| fixed/polyline | 0.625 | 0.9098 | 0 | 0 | 0.2971 |
| fixed/polyline | 0.75 | 0.9377 | 0 | 0 | 0.3565 |
| fixed/polyline | 0.875 | 0.9606 | 0 | 0 | 0.4159 |
| fixed/bezier | 0.125 | 1.0008 | 0 | 0 | 0.0594 |
| fixed/bezier | 0.25 | 1.0063 | 0 | 0 | 0.1189 |
| fixed/bezier | 0.375 | 1.0115 | 0 | 0 | 0.1782 |
| fixed/bezier | 0.5 | 0.9728 | 0 | 0 | 0.2377 |
| fixed/bezier | 0.625 | 0.9101 | 0 | 0 | 0.2971 |
| fixed/bezier | 0.75 | 0.9352 | 0 | 0 | 0.3565 |
| fixed/bezier | 0.875 | 0.9597 | 0 | 0 | 0.4159 |
| adaptive/polyline | 0.125 | 1.0034 | 0 | 0 | 0.0595 |
| adaptive/polyline | 0.25 | 1.0112 | 0 | 0 | 0.1189 |
| adaptive/polyline | 0.375 | 1.0193 | 0 | 0 | 0.1784 |
| adaptive/polyline | 0.5 | 0.9801 | 0 | 0 | 0.2378 |
| adaptive/polyline | 0.625 | 0.9147 | 0 | 0 | 0.2973 |
| adaptive/polyline | 0.75 | 0.9335 | 0 | 0 | 0.3567 |
| adaptive/polyline | 0.875 | 0.9620 | 0 | 0 | 0.4162 |
| adaptive/bezier | 0.125 | 1.0035 | 0 | 0 | 0.0595 |
| adaptive/bezier | 0.25 | 1.0121 | 0 | 0 | 0.1189 |
| adaptive/bezier | 0.375 | 1.0198 | 0 | 0 | 0.1784 |
| adaptive/bezier | 0.5 | 0.9785 | 0 | 0 | 0.2378 |
| adaptive/bezier | 0.625 | 0.9152 | 0 | 0 | 0.2973 |
| adaptive/bezier | 0.75 | 0.9348 | 0 | 0 | 0.3567 |
| adaptive/bezier | 0.875 | 0.9627 | 0 | 0 | 0.4162 |

### plus → minus

| 模式 | t | inkRatio | selfIntersections | windingFlips | maxPointTravel |
|---|---:|---:|---:|---:|---:|
| fixed/polyline | 0.125 | 0.9391 | 0 | 0 | 0.0468 |
| fixed/polyline | 0.25 | 0.8884 | 0 | 0 | 0.0935 |
| fixed/polyline | 0.375 | 0.8494 | 0 | 0 | 0.1403 |
| fixed/polyline | 0.5 | 0.8280 | 0 | 0 | 0.1870 |
| fixed/polyline | 0.625 | 0.8237 | 0 | 0 | 0.2338 |
| fixed/polyline | 0.75 | 0.8465 | 0 | 0 | 0.2805 |
| fixed/polyline | 0.875 | 0.9019 | 0 | 0 | 0.3273 |
| fixed/bezier | 0.125 | 0.9370 | 0 | 0 | 0.0468 |
| fixed/bezier | 0.25 | 0.8863 | 0 | 0 | 0.0935 |
| fixed/bezier | 0.375 | 0.8490 | 0 | 0 | 0.1403 |
| fixed/bezier | 0.5 | 0.8269 | 0 | 0 | 0.1870 |
| fixed/bezier | 0.625 | 0.8251 | 0 | 0 | 0.2338 |
| fixed/bezier | 0.75 | 0.8462 | 0 | 0 | 0.2805 |
| fixed/bezier | 0.875 | 0.9018 | 0 | 0 | 0.3273 |
| adaptive/polyline | 0.125 | 0.9379 | 0 | 0 | 0.0469 |
| adaptive/polyline | 0.25 | 0.8873 | 0 | 0 | 0.0938 |
| adaptive/polyline | 0.375 | 0.8490 | 0 | 0 | 0.1406 |
| adaptive/polyline | 0.5 | 0.8277 | 0 | 0 | 0.1875 |
| adaptive/polyline | 0.625 | 0.8242 | 0 | 0 | 0.2344 |
| adaptive/polyline | 0.75 | 0.8464 | 0 | 0 | 0.2813 |
| adaptive/polyline | 0.875 | 0.9019 | 0 | 0 | 0.3281 |
| adaptive/bezier | 0.125 | 0.9375 | 0 | 0 | 0.0469 |
| adaptive/bezier | 0.25 | 0.8863 | 0 | 0 | 0.0938 |
| adaptive/bezier | 0.375 | 0.8490 | 0 | 0 | 0.1406 |
| adaptive/bezier | 0.5 | 0.8269 | 0 | 0 | 0.1875 |
| adaptive/bezier | 0.625 | 0.8251 | 0 | 0 | 0.2344 |
| adaptive/bezier | 0.75 | 0.8462 | 0 | 0 | 0.2813 |
| adaptive/bezier | 0.875 | 0.9018 | 0 | 0 | 0.3281 |

### plus → close

| 模式 | t | inkRatio | selfIntersections | windingFlips | maxPointTravel |
|---|---:|---:|---:|---:|---:|
| fixed/polyline | 0.125 | 1.0015 | 0 | 0 | 0.0362 |
| fixed/polyline | 0.25 | 0.9916 | 0 | 0 | 0.0722 |
| fixed/polyline | 0.375 | 0.9941 | 0 | 0 | 0.1077 |
| fixed/polyline | 0.5 | 0.9908 | 0 | 0 | 0.1427 |
| fixed/polyline | 0.625 | 0.9913 | 0 | 0 | 0.1771 |
| fixed/polyline | 0.75 | 0.9929 | 0 | 0 | 0.2109 |
| fixed/polyline | 0.875 | 0.9865 | 0 | 0 | 0.2439 |
| fixed/bezier | 0.125 | 0.9961 | 0 | 0 | 0.0362 |
| fixed/bezier | 0.25 | 0.9931 | 0 | 0 | 0.0722 |
| fixed/bezier | 0.375 | 0.9939 | 0 | 0 | 0.1077 |
| fixed/bezier | 0.5 | 0.9928 | 0 | 0 | 0.1427 |
| fixed/bezier | 0.625 | 0.9887 | 0 | 0 | 0.1771 |
| fixed/bezier | 0.75 | 0.9944 | 0 | 0 | 0.2109 |
| fixed/bezier | 0.875 | 0.9883 | 0 | 0 | 0.2439 |
| adaptive/polyline | 0.125 | 0.9960 | 0 | 0 | 0.0363 |
| adaptive/polyline | 0.25 | 0.9909 | 0 | 0 | 0.0724 |
| adaptive/polyline | 0.375 | 0.9921 | 0 | 0 | 0.1079 |
| adaptive/polyline | 0.5 | 0.9884 | 0 | 0 | 0.1430 |
| adaptive/polyline | 0.625 | 0.9885 | 0 | 0 | 0.1775 |
| adaptive/polyline | 0.75 | 0.9912 | 0 | 0 | 0.2113 |
| adaptive/polyline | 0.875 | 0.9837 | 0 | 0 | 0.2443 |
| adaptive/bezier | 0.125 | 0.9961 | 0 | 0 | 0.0363 |
| adaptive/bezier | 0.25 | 0.9926 | 0 | 0 | 0.0724 |
| adaptive/bezier | 0.375 | 0.9939 | 0 | 0 | 0.1079 |
| adaptive/bezier | 0.5 | 0.9903 | 0 | 0 | 0.1430 |
| adaptive/bezier | 0.625 | 0.9882 | 0 | 0 | 0.1775 |
| adaptive/bezier | 0.75 | 0.9944 | 0 | 0 | 0.2113 |
| adaptive/bezier | 0.875 | 0.9868 | 0 | 0 | 0.2443 |

### play → pause

| 模式 | t | inkRatio | selfIntersections | windingFlips | maxPointTravel |
|---|---:|---:|---:|---:|---:|
| fixed/polyline | 0.125 | 0.9695 | 0 | 0 | 0.0391 |
| fixed/polyline | 0.25 | 0.9329 | 0 | 0 | 0.0781 |
| fixed/polyline | 0.375 | 0.9394 | 0 | 0 | 0.1172 |
| fixed/polyline | 0.5 | 0.9348 | 0 | 0 | 0.1563 |
| fixed/polyline | 0.625 | 0.9327 | 0 | 0 | 0.1953 |
| fixed/polyline | 0.75 | 0.9438 | 0 | 0 | 0.2344 |
| fixed/polyline | 0.875 | 0.9620 | 0 | 0 | 0.2735 |
| fixed/bezier | 0.125 | 0.9685 | 0 | 0 | 0.0391 |
| fixed/bezier | 0.25 | 0.9325 | 0 | 0 | 0.0781 |
| fixed/bezier | 0.375 | 0.9389 | 0 | 0 | 0.1172 |
| fixed/bezier | 0.5 | 0.9333 | 0 | 0 | 0.1563 |
| fixed/bezier | 0.625 | 0.9306 | 0 | 0 | 0.1953 |
| fixed/bezier | 0.75 | 0.9412 | 0 | 0 | 0.2344 |
| fixed/bezier | 0.875 | 0.9615 | 0 | 0 | 0.2735 |
| adaptive/polyline | 0.125 | 0.9698 | 0 | 0 | 0.0391 |
| adaptive/polyline | 0.25 | 0.9331 | 0 | 0 | 0.0782 |
| adaptive/polyline | 0.375 | 0.9402 | 0 | 0 | 0.1172 |
| adaptive/polyline | 0.5 | 0.9353 | 0 | 0 | 0.1563 |
| adaptive/polyline | 0.625 | 0.9330 | 0 | 0 | 0.1954 |
| adaptive/polyline | 0.75 | 0.9450 | 0 | 0 | 0.2345 |
| adaptive/polyline | 0.875 | 0.9633 | 0 | 0 | 0.2736 |
| adaptive/bezier | 0.125 | 0.9688 | 0 | 0 | 0.0391 |
| adaptive/bezier | 0.25 | 0.9325 | 0 | 0 | 0.0782 |
| adaptive/bezier | 0.375 | 0.9393 | 0 | 0 | 0.1172 |
| adaptive/bezier | 0.5 | 0.9332 | 0 | 0 | 0.1563 |
| adaptive/bezier | 0.625 | 0.9309 | 0 | 0 | 0.1954 |
| adaptive/bezier | 0.75 | 0.9421 | 0 | 0 | 0.2345 |
| adaptive/bezier | 0.875 | 0.9615 | 0 | 0 | 0.2736 |

### eye → eye-off

| 模式 | t | inkRatio | selfIntersections | windingFlips | maxPointTravel |
|---|---:|---:|---:|---:|---:|
| fixed/polyline | 0.125 | 0.9623 | 0 | 0 | 0.0567 |
| fixed/polyline | 0.25 | 0.9348 | 0 | 0 | 0.1135 |
| fixed/polyline | 0.375 | 0.9243 | 0 | 0 | 0.1702 |
| fixed/polyline | 0.5 | 0.9000 | 0 | 0 | 0.2269 |
| fixed/polyline | 0.625 | 0.9017 | 0 | 0 | 0.2837 |
| fixed/polyline | 0.75 | 0.9205 | 0 | 0 | 0.3404 |
| fixed/polyline | 0.875 | 0.9474 | 0 | 0 | 0.3971 |
| fixed/bezier | 0.125 | 0.9620 | 0 | 0 | 0.0567 |
| fixed/bezier | 0.25 | 0.9342 | 0 | 0 | 0.1135 |
| fixed/bezier | 0.375 | 0.9238 | 0 | 0 | 0.1702 |
| fixed/bezier | 0.5 | 0.8989 | 0 | 0 | 0.2269 |
| fixed/bezier | 0.625 | 0.9013 | 0 | 0 | 0.2837 |
| fixed/bezier | 0.75 | 0.9198 | 0 | 0 | 0.3404 |
| fixed/bezier | 0.875 | 0.9477 | 0 | 0 | 0.3971 |
| adaptive/polyline | 0.125 | 0.9621 | 0 | 0 | 0.0568 |
| adaptive/polyline | 0.25 | 0.9344 | 0 | 0 | 0.1136 |
| adaptive/polyline | 0.375 | 0.9246 | 0 | 0 | 0.1704 |
| adaptive/polyline | 0.5 | 0.8999 | 0 | 0 | 0.2272 |
| adaptive/polyline | 0.625 | 0.9026 | 0 | 0 | 0.2839 |
| adaptive/polyline | 0.75 | 0.9214 | 0 | 0 | 0.3407 |
| adaptive/polyline | 0.875 | 0.9478 | 0 | 0 | 0.3975 |
| adaptive/bezier | 0.125 | 0.9620 | 0 | 0 | 0.0568 |
| adaptive/bezier | 0.25 | 0.9342 | 0 | 0 | 0.1136 |
| adaptive/bezier | 0.375 | 0.9237 | 0 | 0 | 0.1704 |
| adaptive/bezier | 0.5 | 0.8988 | 0 | 0 | 0.2272 |
| adaptive/bezier | 0.625 | 0.9012 | 0 | 0 | 0.2839 |
| adaptive/bezier | 0.75 | 0.9197 | 0 | 0 | 0.3407 |
| adaptive/bezier | 0.875 | 0.9473 | 0 | 0 | 0.3975 |

### lock → unlock

| 模式 | t | inkRatio | selfIntersections | windingFlips | maxPointTravel |
|---|---:|---:|---:|---:|---:|
| fixed/polyline | 0.125 | 1.0117 | 0 | 0 | 0.0251 |
| fixed/polyline | 0.25 | 1.0234 | 0 | 0 | 0.0501 |
| fixed/polyline | 0.375 | 1.0311 | 0 | 0 | 0.0752 |
| fixed/polyline | 0.5 | 1.0308 | 0 | 0 | 0.1003 |
| fixed/polyline | 0.625 | 1.0253 | 0 | 0 | 0.1253 |
| fixed/polyline | 0.75 | 1.0170 | 0 | 0 | 0.1504 |
| fixed/polyline | 0.875 | 1.0092 | 0 | 0 | 0.1755 |
| fixed/bezier | 0.125 | 1.0122 | 0 | 0 | 0.0251 |
| fixed/bezier | 0.25 | 1.0241 | 0 | 0 | 0.0501 |
| fixed/bezier | 0.375 | 1.0313 | 0 | 0 | 0.0752 |
| fixed/bezier | 0.5 | 1.0320 | 0 | 0 | 0.1003 |
| fixed/bezier | 0.625 | 1.0262 | 0 | 0 | 0.1253 |
| fixed/bezier | 0.75 | 1.0176 | 0 | 0 | 0.1504 |
| fixed/bezier | 0.875 | 1.0098 | 0 | 0 | 0.1755 |
| adaptive/polyline | 0.125 | 1.0146 | 0 | 0 | 0.0262 |
| adaptive/polyline | 0.25 | 1.0279 | 0 | 0 | 0.0524 |
| adaptive/polyline | 0.375 | 1.0375 | 0 | 0 | 0.0785 |
| adaptive/polyline | 0.5 | 1.0376 | 0 | 0 | 0.1047 |
| adaptive/polyline | 0.625 | 1.0327 | 0 | 0 | 0.1309 |
| adaptive/polyline | 0.75 | 1.0227 | 0 | 0 | 0.1571 |
| adaptive/polyline | 0.875 | 1.0130 | 0 | 0 | 0.1832 |
| adaptive/bezier | 0.125 | 1.0155 | 0 | 0 | 0.0262 |
| adaptive/bezier | 0.25 | 1.0291 | 0 | 0 | 0.0524 |
| adaptive/bezier | 0.375 | 1.0385 | 0 | 0 | 0.0785 |
| adaptive/bezier | 0.5 | 1.0388 | 0 | 0 | 0.1047 |
| adaptive/bezier | 0.625 | 1.0331 | 0 | 0 | 0.1309 |
| adaptive/bezier | 0.75 | 1.0233 | 0 | 0 | 0.1571 |
| adaptive/bezier | 0.875 | 1.0128 | 0 | 0 | 0.1832 |

### check-circle → x-circle

| 模式 | t | inkRatio | selfIntersections | windingFlips | maxPointTravel |
|---|---:|---:|---:|---:|---:|
| fixed/polyline | 0.125 | 0.9937 | 0 | 0 | 0.0240 |
| fixed/polyline | 0.25 | 0.9942 | 0 | 0 | 0.0480 |
| fixed/polyline | 0.375 | 0.9929 | 0 | 0 | 0.0720 |
| fixed/polyline | 0.5 | 0.9945 | 0 | 0 | 0.0960 |
| fixed/polyline | 0.625 | 0.9940 | 0 | 0 | 0.1200 |
| fixed/polyline | 0.75 | 0.9968 | 0 | 0 | 0.1439 |
| fixed/polyline | 0.875 | 0.9956 | 0 | 0 | 0.1680 |
| fixed/bezier | 0.125 | 0.9934 | 0 | 0 | 0.0240 |
| fixed/bezier | 0.25 | 0.9947 | 0 | 0 | 0.0480 |
| fixed/bezier | 0.375 | 0.9923 | 0 | 0 | 0.0720 |
| fixed/bezier | 0.5 | 0.9954 | 0 | 0 | 0.0960 |
| fixed/bezier | 0.625 | 0.9934 | 0 | 0 | 0.1200 |
| fixed/bezier | 0.75 | 0.9969 | 0 | 0 | 0.1439 |
| fixed/bezier | 0.875 | 0.9946 | 0 | 0 | 0.1680 |
| adaptive/polyline | 0.125 | 0.9939 | 0 | 0 | 0.0243 |
| adaptive/polyline | 0.25 | 0.9937 | 0 | 0 | 0.0485 |
| adaptive/polyline | 0.375 | 0.9931 | 0 | 0 | 0.0727 |
| adaptive/polyline | 0.5 | 0.9944 | 0 | 0 | 0.0969 |
| adaptive/polyline | 0.625 | 0.9952 | 0 | 0 | 0.1212 |
| adaptive/polyline | 0.75 | 0.9966 | 0 | 0 | 0.1454 |
| adaptive/polyline | 0.875 | 0.9972 | 0 | 0 | 0.1696 |
| adaptive/bezier | 0.125 | 0.9933 | 0 | 0 | 0.0243 |
| adaptive/bezier | 0.25 | 0.9942 | 0 | 0 | 0.0485 |
| adaptive/bezier | 0.375 | 0.9927 | 0 | 0 | 0.0727 |
| adaptive/bezier | 0.5 | 0.9950 | 0 | 0 | 0.0969 |
| adaptive/bezier | 0.625 | 0.9938 | 0 | 0 | 0.1212 |
| adaptive/bezier | 0.75 | 0.9966 | 0 | 0 | 0.1454 |
| adaptive/bezier | 0.875 | 0.9946 | 0 | 0 | 0.1696 |

### plus-circle → minus-circle

| 模式 | t | inkRatio | selfIntersections | windingFlips | maxPointTravel |
|---|---:|---:|---:|---:|---:|
| fixed/polyline | 0.125 | 0.9839 | 0 | 0 | 0.0287 |
| fixed/polyline | 0.25 | 0.9722 | 0 | 0 | 0.0573 |
| fixed/polyline | 0.375 | 0.9646 | 0 | 0 | 0.0859 |
| fixed/polyline | 0.5 | 0.9618 | 0 | 0 | 0.1146 |
| fixed/polyline | 0.625 | 0.9631 | 0 | 0 | 0.1432 |
| fixed/polyline | 0.75 | 0.9702 | 0 | 0 | 0.1718 |
| fixed/polyline | 0.875 | 0.9836 | 0 | 0 | 0.2005 |
| fixed/bezier | 0.125 | 0.9832 | 0 | 0 | 0.0287 |
| fixed/bezier | 0.25 | 0.9713 | 0 | 0 | 0.0573 |
| fixed/bezier | 0.375 | 0.9639 | 0 | 0 | 0.0859 |
| fixed/bezier | 0.5 | 0.9613 | 0 | 0 | 0.1146 |
| fixed/bezier | 0.625 | 0.9627 | 0 | 0 | 0.1432 |
| fixed/bezier | 0.75 | 0.9699 | 0 | 0 | 0.1718 |
| fixed/bezier | 0.875 | 0.9835 | 0 | 0 | 0.2005 |
| adaptive/polyline | 0.125 | 0.9832 | 0 | 0 | 0.0287 |
| adaptive/polyline | 0.25 | 0.9721 | 0 | 0 | 0.0573 |
| adaptive/polyline | 0.375 | 0.9640 | 0 | 0 | 0.0860 |
| adaptive/polyline | 0.5 | 0.9617 | 0 | 0 | 0.1146 |
| adaptive/polyline | 0.625 | 0.9630 | 0 | 0 | 0.1433 |
| adaptive/polyline | 0.75 | 0.9700 | 0 | 0 | 0.1719 |
| adaptive/polyline | 0.875 | 0.9836 | 0 | 0 | 0.2005 |
| adaptive/bezier | 0.125 | 0.9834 | 0 | 0 | 0.0287 |
| adaptive/bezier | 0.25 | 0.9714 | 0 | 0 | 0.0573 |
| adaptive/bezier | 0.375 | 0.9640 | 0 | 0 | 0.0860 |
| adaptive/bezier | 0.5 | 0.9614 | 0 | 0 | 0.1146 |
| adaptive/bezier | 0.625 | 0.9628 | 0 | 0 | 0.1433 |
| adaptive/bezier | 0.75 | 0.9699 | 0 | 0 | 0.1719 |
| adaptive/bezier | 0.875 | 0.9835 | 0 | 0 | 0.2005 |

### play → stop-solid

| 模式 | t | inkRatio | selfIntersections | windingFlips | maxPointTravel |
|---|---:|---:|---:|---:|---:|
| fixed/polyline | 0.125 | 0.9803 | 0 | 0 | 0.0240 |
| fixed/polyline | 0.25 | 0.9712 | 0 | 0 | 0.0481 |
| fixed/polyline | 0.375 | 0.9660 | 0 | 0 | 0.0722 |
| fixed/polyline | 0.5 | 0.9689 | 0 | 0 | 0.0962 |
| fixed/polyline | 0.625 | 0.9727 | 0 | 0 | 0.1202 |
| fixed/polyline | 0.75 | 0.9796 | 0 | 0 | 0.1443 |
| fixed/polyline | 0.875 | 0.9888 | 0 | 0 | 0.1684 |
| fixed/bezier | 0.125 | 0.9807 | 0 | 0 | 0.0240 |
| fixed/bezier | 0.25 | 0.9711 | 0 | 0 | 0.0481 |
| fixed/bezier | 0.375 | 0.9663 | 0 | 0 | 0.0722 |
| fixed/bezier | 0.5 | 0.9686 | 0 | 0 | 0.0962 |
| fixed/bezier | 0.625 | 0.9726 | 0 | 0 | 0.1202 |
| fixed/bezier | 0.75 | 0.9796 | 0 | 0 | 0.1443 |
| fixed/bezier | 0.875 | 0.9894 | 0 | 0 | 0.1684 |
| adaptive/polyline | 0.125 | 0.9797 | 0 | 0 | 0.0242 |
| adaptive/polyline | 0.25 | 0.9697 | 0 | 0 | 0.0485 |
| adaptive/polyline | 0.375 | 0.9650 | 0 | 0 | 0.0727 |
| adaptive/polyline | 0.5 | 0.9676 | 0 | 0 | 0.0969 |
| adaptive/polyline | 0.625 | 0.9721 | 0 | 0 | 0.1212 |
| adaptive/polyline | 0.75 | 0.9788 | 0 | 0 | 0.1454 |
| adaptive/polyline | 0.875 | 0.9885 | 0 | 0 | 0.1696 |
| adaptive/bezier | 0.125 | 0.9802 | 0 | 0 | 0.0242 |
| adaptive/bezier | 0.25 | 0.9708 | 0 | 0 | 0.0485 |
| adaptive/bezier | 0.375 | 0.9657 | 0 | 0 | 0.0727 |
| adaptive/bezier | 0.5 | 0.9683 | 0 | 0 | 0.0969 |
| adaptive/bezier | 0.625 | 0.9725 | 0 | 0 | 0.1212 |
| adaptive/bezier | 0.75 | 0.9799 | 0 | 0 | 0.1454 |
| adaptive/bezier | 0.875 | 0.9896 | 0 | 0 | 0.1696 |

### volume → volume-off

| 模式 | t | inkRatio | selfIntersections | windingFlips | maxPointTravel |
|---|---:|---:|---:|---:|---:|
| fixed/polyline | 0.125 | 0.9676 | 0 | 0 | 0.0433 |
| fixed/polyline | 0.25 | 0.9373 | 0 | 0 | 0.0866 |
| fixed/polyline | 0.375 | 0.9079 | 0 | 0 | 0.1299 |
| fixed/polyline | 0.5 | 0.9026 | 0 | 0 | 0.1732 |
| fixed/polyline | 0.625 | 0.9115 | 0 | 0 | 0.2165 |
| fixed/polyline | 0.75 | 0.9298 | 0 | 0 | 0.2598 |
| fixed/polyline | 0.875 | 0.9609 | 0 | 0 | 0.3031 |
| fixed/bezier | 0.125 | 0.9672 | 0 | 0 | 0.0433 |
| fixed/bezier | 0.25 | 0.9367 | 0 | 0 | 0.0866 |
| fixed/bezier | 0.375 | 0.9067 | 0 | 0 | 0.1299 |
| fixed/bezier | 0.5 | 0.9007 | 0 | 0 | 0.1732 |
| fixed/bezier | 0.625 | 0.9100 | 0 | 0 | 0.2165 |
| fixed/bezier | 0.75 | 0.9302 | 0 | 0 | 0.2598 |
| fixed/bezier | 0.875 | 0.9597 | 0 | 0 | 0.3031 |
| adaptive/polyline | 0.125 | 0.9681 | 0 | 0 | 0.0434 |
| adaptive/polyline | 0.25 | 0.9377 | 0 | 0 | 0.0868 |
| adaptive/polyline | 0.375 | 0.9074 | 0 | 0 | 0.1301 |
| adaptive/polyline | 0.5 | 0.9027 | 0 | 0 | 0.1735 |
| adaptive/polyline | 0.625 | 0.9117 | 0 | 0 | 0.2169 |
| adaptive/polyline | 0.75 | 0.9308 | 0 | 0 | 0.2602 |
| adaptive/polyline | 0.875 | 0.9611 | 0 | 0 | 0.3036 |
| adaptive/bezier | 0.125 | 0.9679 | 0 | 0 | 0.0434 |
| adaptive/bezier | 0.25 | 0.9369 | 0 | 0 | 0.0868 |
| adaptive/bezier | 0.375 | 0.9073 | 0 | 0 | 0.1301 |
| adaptive/bezier | 0.5 | 0.9011 | 0 | 0 | 0.1735 |
| adaptive/bezier | 0.625 | 0.9102 | 0 | 0 | 0.2169 |
| adaptive/bezier | 0.75 | 0.9299 | 0 | 0 | 0.2602 |
| adaptive/bezier | 0.875 | 0.9602 | 0 | 0 | 0.3036 |

### heart → heart-solid

| 模式 | t | inkRatio | selfIntersections | windingFlips | maxPointTravel |
|---|---:|---:|---:|---:|---:|
| fixed/polyline | 0.125 | 1.0313 | 0 | 0 | 0.0190 |
| fixed/polyline | 0.25 | 1.0489 | 0 | 0 | 0.0380 |
| fixed/polyline | 0.375 | 1.0596 | 0 | 0 | 0.0570 |
| fixed/polyline | 0.5 | 1.0618 | 0 | 0 | 0.0759 |
| fixed/polyline | 0.625 | 1.0561 | 0 | 0 | 0.0949 |
| fixed/polyline | 0.75 | 1.0438 | 0 | 0 | 0.1139 |
| fixed/polyline | 0.875 | 1.0248 | 0 | 0 | 0.1329 |
| fixed/bezier | 0.125 | 1.0312 | 0 | 0 | 0.0190 |
| fixed/bezier | 0.25 | 1.0484 | 0 | 0 | 0.0380 |
| fixed/bezier | 0.375 | 1.0593 | 0 | 0 | 0.0570 |
| fixed/bezier | 0.5 | 1.0617 | 0 | 0 | 0.0759 |
| fixed/bezier | 0.625 | 1.0562 | 0 | 0 | 0.0949 |
| fixed/bezier | 0.75 | 1.0440 | 0 | 0 | 0.1139 |
| fixed/bezier | 0.875 | 1.0248 | 0 | 0 | 0.1329 |
| adaptive/polyline | 0.125 | 1.0316 | 0 | 0 | 0.0188 |
| adaptive/polyline | 0.25 | 1.0502 | 0 | 0 | 0.0376 |
| adaptive/polyline | 0.375 | 1.0600 | 0 | 0 | 0.0564 |
| adaptive/polyline | 0.5 | 1.0624 | 0 | 0 | 0.0752 |
| adaptive/polyline | 0.625 | 1.0566 | 0 | 0 | 0.0940 |
| adaptive/polyline | 0.75 | 1.0440 | 0 | 0 | 0.1128 |
| adaptive/polyline | 0.875 | 1.0249 | 0 | 0 | 0.1316 |
| adaptive/bezier | 0.125 | 1.0307 | 0 | 0 | 0.0188 |
| adaptive/bezier | 0.25 | 1.0487 | 0 | 0 | 0.0376 |
| adaptive/bezier | 0.375 | 1.0596 | 0 | 0 | 0.0564 |
| adaptive/bezier | 0.5 | 1.0618 | 0 | 0 | 0.0752 |
| adaptive/bezier | 0.625 | 1.0561 | 0 | 0 | 0.0940 |
| adaptive/bezier | 0.75 | 1.0440 | 0 | 0 | 0.1128 |
| adaptive/bezier | 0.875 | 1.0250 | 0 | 0 | 0.1316 |

### star → star-solid

| 模式 | t | inkRatio | selfIntersections | windingFlips | maxPointTravel |
|---|---:|---:|---:|---:|---:|
| fixed/polyline | 0.125 | 1.0624 | 0 | 0 | 0.0263 |
| fixed/polyline | 0.25 | 1.1012 | 0 | 0 | 0.0525 |
| fixed/polyline | 0.375 | 1.1183 | 0 | 0 | 0.0788 |
| fixed/polyline | 0.5 | 1.1193 | 0 | 0 | 0.1050 |
| fixed/polyline | 0.625 | 1.1059 | 0 | 0 | 0.1313 |
| fixed/polyline | 0.75 | 1.0801 | 0 | 0 | 0.1576 |
| fixed/polyline | 0.875 | 1.0443 | 0 | 0 | 0.1838 |
| fixed/bezier | 0.125 | 1.0614 | 0 | 0 | 0.0263 |
| fixed/bezier | 0.25 | 1.1014 | 0 | 0 | 0.0525 |
| fixed/bezier | 0.375 | 1.1183 | 0 | 0 | 0.0788 |
| fixed/bezier | 0.5 | 1.1187 | 0 | 0 | 0.1050 |
| fixed/bezier | 0.625 | 1.1053 | 0 | 0 | 0.1313 |
| fixed/bezier | 0.75 | 1.0803 | 0 | 0 | 0.1576 |
| fixed/bezier | 0.875 | 1.0443 | 0 | 0 | 0.1838 |
| adaptive/polyline | 0.125 | 1.0627 | 0 | 0 | 0.0263 |
| adaptive/polyline | 0.25 | 1.1005 | 0 | 0 | 0.0525 |
| adaptive/polyline | 0.375 | 1.1179 | 0 | 0 | 0.0788 |
| adaptive/polyline | 0.5 | 1.1187 | 0 | 0 | 0.1050 |
| adaptive/polyline | 0.625 | 1.1053 | 0 | 0 | 0.1313 |
| adaptive/polyline | 0.75 | 1.0797 | 0 | 0 | 0.1576 |
| adaptive/polyline | 0.875 | 1.0442 | 0 | 0 | 0.1838 |
| adaptive/bezier | 0.125 | 1.0620 | 0 | 0 | 0.0263 |
| adaptive/bezier | 0.25 | 1.1015 | 0 | 0 | 0.0525 |
| adaptive/bezier | 0.375 | 1.1186 | 0 | 0 | 0.0788 |
| adaptive/bezier | 0.5 | 1.1189 | 0 | 0 | 0.1050 |
| adaptive/bezier | 0.625 | 1.1053 | 0 | 0 | 0.1313 |
| adaptive/bezier | 0.75 | 1.0804 | 0 | 0 | 0.1576 |
| adaptive/bezier | 0.875 | 1.0444 | 0 | 0 | 0.1838 |

### bookmark → bookmark-solid

| 模式 | t | inkRatio | selfIntersections | windingFlips | maxPointTravel |
|---|---:|---:|---:|---:|---:|
| fixed/polyline | 0.125 | 1.0722 | 0 | 0 | 0.0333 |
| fixed/polyline | 0.25 | 1.1142 | 0 | 0 | 0.0666 |
| fixed/polyline | 0.375 | 1.1327 | 0 | 0 | 0.0999 |
| fixed/polyline | 0.5 | 1.1320 | 0 | 0 | 0.1331 |
| fixed/polyline | 0.625 | 1.1159 | 0 | 0 | 0.1664 |
| fixed/polyline | 0.75 | 1.0873 | 0 | 0 | 0.1997 |
| fixed/polyline | 0.875 | 1.0482 | 0 | 0 | 0.2330 |
| fixed/bezier | 0.125 | 1.0721 | 0 | 0 | 0.0333 |
| fixed/bezier | 0.25 | 1.1141 | 0 | 0 | 0.0666 |
| fixed/bezier | 0.375 | 1.1327 | 0 | 0 | 0.0999 |
| fixed/bezier | 0.5 | 1.1315 | 0 | 0 | 0.1331 |
| fixed/bezier | 0.625 | 1.1160 | 0 | 0 | 0.1664 |
| fixed/bezier | 0.75 | 1.0874 | 0 | 0 | 0.1997 |
| fixed/bezier | 0.875 | 1.0482 | 0 | 0 | 0.2330 |
| adaptive/polyline | 0.125 | 1.0714 | 0 | 0 | 0.0332 |
| adaptive/polyline | 0.25 | 1.1135 | 0 | 0 | 0.0664 |
| adaptive/polyline | 0.375 | 1.1319 | 0 | 0 | 0.0995 |
| adaptive/polyline | 0.5 | 1.1312 | 0 | 0 | 0.1327 |
| adaptive/polyline | 0.625 | 1.1155 | 0 | 0 | 0.1659 |
| adaptive/polyline | 0.75 | 1.0871 | 0 | 0 | 0.1991 |
| adaptive/polyline | 0.875 | 1.0481 | 0 | 0 | 0.2323 |
| adaptive/bezier | 0.125 | 1.0720 | 0 | 0 | 0.0332 |
| adaptive/bezier | 0.25 | 1.1139 | 0 | 0 | 0.0664 |
| adaptive/bezier | 0.375 | 1.1324 | 0 | 0 | 0.0995 |
| adaptive/bezier | 0.5 | 1.1315 | 0 | 0 | 0.1327 |
| adaptive/bezier | 0.625 | 1.1158 | 0 | 0 | 0.1659 |
| adaptive/bezier | 0.75 | 1.0872 | 0 | 0 | 0.1991 |
| adaptive/bezier | 0.875 | 1.0482 | 0 | 0 | 0.2323 |

### chevron-down → chevron-up

| 模式 | t | inkRatio | selfIntersections | windingFlips | maxPointTravel |
|---|---:|---:|---:|---:|---:|
| fixed/polyline | 0.125 | 0.9804 | 0 | 0 | 0.0370 |
| fixed/polyline | 0.25 | 0.9790 | 0 | 0 | 0.0741 |
| fixed/polyline | 0.375 | 0.9804 | 0 | 0 | 0.1111 |
| fixed/polyline | 0.5 | 0.9804 | 0 | 0 | 0.1482 |
| fixed/polyline | 0.625 | 0.9804 | 0 | 0 | 0.1852 |
| fixed/polyline | 0.75 | 0.9790 | 0 | 0 | 0.2223 |
| fixed/polyline | 0.875 | 0.9804 | 0 | 0 | 0.2593 |
| fixed/bezier | 0.125 | 0.9848 | 0 | 0 | 0.0370 |
| fixed/bezier | 0.25 | 0.9848 | 0 | 0 | 0.0741 |
| fixed/bezier | 0.375 | 0.9848 | 0 | 0 | 0.1111 |
| fixed/bezier | 0.5 | 0.9848 | 0 | 0 | 0.1482 |
| fixed/bezier | 0.625 | 0.9848 | 0 | 0 | 0.1852 |
| fixed/bezier | 0.75 | 0.9848 | 0 | 0 | 0.2223 |
| fixed/bezier | 0.875 | 0.9848 | 0 | 0 | 0.2593 |
| adaptive/polyline | 0.125 | 0.9774 | 0 | 0 | 0.0367 |
| adaptive/polyline | 0.25 | 0.9774 | 0 | 0 | 0.0734 |
| adaptive/polyline | 0.375 | 0.9774 | 0 | 0 | 0.1101 |
| adaptive/polyline | 0.5 | 0.9774 | 0 | 0 | 0.1468 |
| adaptive/polyline | 0.625 | 0.9774 | 0 | 0 | 0.1835 |
| adaptive/polyline | 0.75 | 0.9774 | 0 | 0 | 0.2201 |
| adaptive/polyline | 0.875 | 0.9774 | 0 | 0 | 0.2568 |
| adaptive/bezier | 0.125 | 0.9848 | 0 | 0 | 0.0367 |
| adaptive/bezier | 0.25 | 0.9848 | 0 | 0 | 0.0734 |
| adaptive/bezier | 0.375 | 0.9848 | 0 | 0 | 0.1101 |
| adaptive/bezier | 0.5 | 0.9848 | 0 | 0 | 0.1468 |
| adaptive/bezier | 0.625 | 0.9848 | 0 | 0 | 0.1835 |
| adaptive/bezier | 0.75 | 0.9848 | 0 | 0 | 0.2201 |
| adaptive/bezier | 0.875 | 0.9848 | 0 | 0 | 0.2568 |

### chevron-right → chevron-left

| 模式 | t | inkRatio | selfIntersections | windingFlips | maxPointTravel |
|---|---:|---:|---:|---:|---:|
| fixed/polyline | 0.125 | 0.9819 | 0 | 0 | 0.0365 |
| fixed/polyline | 0.25 | 0.9819 | 0 | 0 | 0.0729 |
| fixed/polyline | 0.375 | 0.9819 | 0 | 0 | 0.1094 |
| fixed/polyline | 0.5 | 0.9819 | 0 | 0 | 0.1458 |
| fixed/polyline | 0.625 | 0.9819 | 0 | 0 | 0.1823 |
| fixed/polyline | 0.75 | 0.9819 | 0 | 0 | 0.2188 |
| fixed/polyline | 0.875 | 0.9819 | 0 | 0 | 0.2552 |
| fixed/bezier | 0.125 | 0.9848 | 0 | 0 | 0.0365 |
| fixed/bezier | 0.25 | 0.9848 | 0 | 0 | 0.0729 |
| fixed/bezier | 0.375 | 0.9848 | 0 | 0 | 0.1094 |
| fixed/bezier | 0.5 | 0.9848 | 0 | 0 | 0.1458 |
| fixed/bezier | 0.625 | 0.9848 | 0 | 0 | 0.1823 |
| fixed/bezier | 0.75 | 0.9848 | 0 | 0 | 0.2188 |
| fixed/bezier | 0.875 | 0.9848 | 0 | 0 | 0.2552 |
| adaptive/polyline | 0.125 | 0.9789 | 0 | 0 | 0.0365 |
| adaptive/polyline | 0.25 | 0.9789 | 0 | 0 | 0.0729 |
| adaptive/polyline | 0.375 | 0.9789 | 0 | 0 | 0.1094 |
| adaptive/polyline | 0.5 | 0.9789 | 0 | 0 | 0.1458 |
| adaptive/polyline | 0.625 | 0.9789 | 0 | 0 | 0.1823 |
| adaptive/polyline | 0.75 | 0.9789 | 0 | 0 | 0.2188 |
| adaptive/polyline | 0.875 | 0.9789 | 0 | 0 | 0.2552 |
| adaptive/bezier | 0.125 | 0.9848 | 0 | 0 | 0.0365 |
| adaptive/bezier | 0.25 | 0.9848 | 0 | 0 | 0.0729 |
| adaptive/bezier | 0.375 | 0.9848 | 0 | 0 | 0.1094 |
| adaptive/bezier | 0.5 | 0.9848 | 0 | 0 | 0.1458 |
| adaptive/bezier | 0.625 | 0.9848 | 0 | 0 | 0.1823 |
| adaptive/bezier | 0.75 | 0.9848 | 0 | 0 | 0.2188 |
| adaptive/bezier | 0.875 | 0.9848 | 0 | 0 | 0.2552 |

## 门禁状态

- 违例：**0 / 420 帧**（阈值见上表）。
- 例外清单 `QUALITY_WAIVERS`：空。将来出现超阈值的形变对时，条目写进这张表
  （形变对 + 规则 + 理由，与 ADR-014 §9 的图标级豁免同一格式），**不放宽阈值**；
  「每条豁免必须对应一个真实违例」由测试反向断言，过期豁免会失败。

## 已知限制（不是缺陷，已记录）

- `plus → close` 的中间帧变胖已被 ADR-016 的 `rotation: "auto"` 消除：
  inkRatio 1.0376–1.1081 → **0.9837–1.0015**（角度误差 0.0000°，单调）。
  当前上限变成 `bookmark → bookmark-solid` 的 1.1327，余量只有 1.5 %。
- `plus → minus` 的下限（0.8237）：消失轮廓按 ADR-015 §3 塌缩到自身质心，
  面积按 (1-t)² 收缩，而门禁按面积线性插值比较，这段损失是机制固有的。
- 三个旋转探针自 A5 起声明 `rotation: "auto"`：`plus → close` 真的转了
  （θ ≈ −44.7°，角度误差 < 0.001°，inkRatio 1.0325–1.0994 → 0.9813–0.9943）；
  两个 chevron 是 **no-op**（θ ≈ 0.77°，低于 20° 阈值；两条臂全等且平行，
  几何上无法区分「滑过去」与「转过去」，ADR-016 §5），仍用显式表。
- `refresh ↔ check` **移出 Wave 1**：三种对应都过不了门禁。最好的
  arc → short 仍有 8 帧违例（1 次自交、位移 0.4668）；arc → long 有 18 帧、
  2 次自交；arc → null 掉到 inkRatio 0.7013。等 refresh 重新设计或 ADR-016 后再进。
- `play ↔ stop` 用 `stop-solid`：描边版 stop 是 2 条轮廓，1 → 2 在 t = 0.5 的
  inkRatio 是 1.236（超 1.15）；计划里的「1 → 1，三角变方」只有实心变体成立。
