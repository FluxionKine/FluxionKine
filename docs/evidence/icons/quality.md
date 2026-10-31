# 形变质量实测（Q2 门禁）

全部数字由 `packages/icons/src/quality.ts` 在真实规划器产出的帧上测得：
6 个形变对 × 4 种模式 × t ∈ {0.125, 0.25, …, 0.875}，共 168 帧。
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

## 阈值与实测余量（ADR-014 Revision log）

| 规则 id | 阈值 | 实测最坏值 | 余量 |
|---|---:|---|---:|
| `quality.ink-ratio` | 0.80 ≤ x ≤ 1.15 | 下限 0.8237（plus → minus，fixed/polyline，t = 0.625）；上限 1.1081（plus → close，adaptive/polyline，t = 0.5） | 下限 2.9 %；上限 3.8 % |
| `quality.self-intersection` | = 0 | 0（全部 168 帧） | 无容差：整数计数，出现即回归 |
| `quality.winding-flips` | = 0 | 0（全部 168 帧） | 无容差：整数计数，出现即回归 |
| `quality.point-travel` | ≤ 0.45 | 0.4162（menu → close，adaptive/polyline，t = 0.875） | 8.1 % |

## 总览（每对的最坏帧）

| 形变对 | inkRatio 最小 | inkRatio 最大 | 自交最大 | 翻面最大 | 位移最大 |
|---|---:|---:|---:|---:|---:|
| menu → close | 0.9098 | 1.0198 | 0 | 0 | 0.4162 |
| plus → minus | 0.8237 | 0.9391 | 0 | 0 | 0.3281 |
| plus → close | 1.0376 | 1.1081 | 0 | 0 | 0.2082 |
| play → pause | 0.9306 | 0.9698 | 0 | 0 | 0.2736 |
| eye → eye-off | 0.8988 | 0.9623 | 0 | 0 | 0.3975 |
| lock → unlock | 1.0092 | 1.0388 | 0 | 0 | 0.1832 |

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
| fixed/polyline | 0.125 | 1.0463 | 0 | 0 | 0.0298 |
| fixed/polyline | 0.25 | 1.0770 | 0 | 0 | 0.0595 |
| fixed/polyline | 0.375 | 1.1003 | 0 | 0 | 0.0893 |
| fixed/polyline | 0.5 | 1.1064 | 0 | 0 | 0.1190 |
| fixed/polyline | 0.625 | 1.0930 | 0 | 0 | 0.1488 |
| fixed/polyline | 0.75 | 1.0824 | 0 | 0 | 0.1785 |
| fixed/polyline | 0.875 | 1.0380 | 0 | 0 | 0.2082 |
| fixed/bezier | 0.125 | 1.0434 | 0 | 0 | 0.0298 |
| fixed/bezier | 0.25 | 1.0789 | 0 | 0 | 0.0595 |
| fixed/bezier | 0.375 | 1.0975 | 0 | 0 | 0.0893 |
| fixed/bezier | 0.5 | 1.1028 | 0 | 0 | 0.1190 |
| fixed/bezier | 0.625 | 1.0898 | 0 | 0 | 0.1488 |
| fixed/bezier | 0.75 | 1.0805 | 0 | 0 | 0.1785 |
| fixed/bezier | 0.875 | 1.0376 | 0 | 0 | 0.2082 |
| adaptive/polyline | 0.125 | 1.0464 | 0 | 0 | 0.0297 |
| adaptive/polyline | 0.25 | 1.0809 | 0 | 0 | 0.0594 |
| adaptive/polyline | 0.375 | 1.1019 | 0 | 0 | 0.0891 |
| adaptive/polyline | 0.5 | 1.1081 | 0 | 0 | 0.1188 |
| adaptive/polyline | 0.625 | 1.0993 | 0 | 0 | 0.1486 |
| adaptive/polyline | 0.75 | 1.0781 | 0 | 0 | 0.1782 |
| adaptive/polyline | 0.875 | 1.0408 | 0 | 0 | 0.2080 |
| adaptive/bezier | 0.125 | 1.0458 | 0 | 0 | 0.0297 |
| adaptive/bezier | 0.25 | 1.0841 | 0 | 0 | 0.0594 |
| adaptive/bezier | 0.375 | 1.1052 | 0 | 0 | 0.0891 |
| adaptive/bezier | 0.5 | 1.1072 | 0 | 0 | 0.1188 |
| adaptive/bezier | 0.625 | 1.0986 | 0 | 0 | 0.1486 |
| adaptive/bezier | 0.75 | 1.0795 | 0 | 0 | 0.1782 |
| adaptive/bezier | 0.875 | 1.0415 | 0 | 0 | 0.2080 |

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

## 门禁状态

- 违例：**0 / 168 帧**（阈值见上表）。
- 例外清单 `QUALITY_WAIVERS`：空。将来出现超阈值的形变对时，条目写进这张表
  （形变对 + 规则 + 理由，与 ADR-014 §9 的图标级豁免同一格式），**不放宽阈值**；
  「每条豁免必须对应一个真实违例」由测试反向断言，过期豁免会失败。

## 已知限制（不是缺陷，已记录）

- `plus → close` 的中间帧变胖（最大 1.1081）：逐点线性插值不是刚体旋转，
  45° 旋转的中间帧必然变胖。本阶段不在引擎里加旋转插值，作为 ADR-015
  Future work 的候选问题。
- `plus → minus` 的下限（0.8237）：消失轮廓按 ADR-015 §3 塌缩到自身质心，
  面积按 (1-t)² 收缩，而门禁按面积线性插值比较，这段损失是机制固有的。
- 大于 90° 的旋转形变（例如未来的 chevron-down ↔ chevron-up）会在中间帧塌向
  中心，`inkRatio` 会远低于 0.80；这类形变需要旋转插值，不在本阶段范围。
