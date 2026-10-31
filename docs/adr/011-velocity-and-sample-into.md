# ADR-011: 公开 `getVelocity()`，并给 Plan 一个零分配出口

- Status: Accepted
- Date: 2026-10-31
- 兑现任务卡：v0.2 开放项 1、3

## Context

v0.1 有两条被刻意推迟的接口：

1. **速度不可读**。ADR-003 把速度藏在 core 内部（`ActiveDriver.velocity()`），理由是
   "接管逻辑需要它，用户不需要"。但真实用法里，基于速度的交互（跟手、惯性、按速度切
   换）必须在**任何时刻**读到当前速度，而不是只在打断那一刻。
2. **对象型 Plan 每帧分配**。`TransformPlan.sample(t)` 返回 `{x, y, rotate, scale}`，
   每帧一个新对象。ARCHITECTURE 写了"数字路径目标是零分配；对象型 Plan 可后续增加
   `sampleInto(t, out)`"，一直没做。

两者都是**加法**：ADR-003 明确写过"以后把速度提升为公共 API 是加法，不破坏兼容"。

## Decision

### 1. `MotionValue.getVelocity(): number` 是公共 API

- 单位是「单位/秒」，与弹簧的 `restSpeed` 同量纲。
- 语义：**最近一次写入时的瞬时速度**。
  - 从未被驱动过、用户 `set()` 之后、非数值类型的值 → `0`。
  - 驱动停止（自然结束或被接管）后保留最后一个值，直到下一次写入。
- 速度由**写路径**维护：`internal/write.ts` 的内部写入接受可选速度参数，驱动每帧传入；
  用户 `set()` 把速度归零。

### 2. 补间每帧计算速度，不再懒计算

v0.1 的 tween 只在"被接管"时才用中心差分测速。公开 getter 之后，懒计算会让
`getVelocity()` 在飞行中一直返回 0，等于骗人。因此 tween **每帧**计算一次
（两次缓动求值），代价是每帧约 2 次三次贝塞尔求解。

这是一次明确的取舍：**正确性 > 每帧几微秒**。实测数字记录在
[benchmarks/results.md](../../benchmarks/results.md)。

### 3. `MotionPlan.sampleInto?` 是可选成员，外加 `sampleInto(plan, t, out)` 辅助函数

```ts
interface MotionPlan<T> {
  sample(t: number): T;
  /** 可选：写入调用方持有的对象并返回它。只有可变记录的输出才能实现。 */
  sampleInto?(t: number, out: T): T;
}

function sampleInto<T>(plan: MotionPlan<T>, t: number, out: T): T;
```

- `TransformPlan` 实现它：同一个 `out` 反复使用，返回同一引用，数值与 `sample(t)` 完全一致。
- **字符串输出（MorphPlan、ColorPlan）不实现**：`d` 与 `rgba(...)` 每次都是新字符串，
  "写进旧字符串"没有意义。辅助函数在这种情况下回退到 `plan.sample(t)`，调用方不需要分支。
- 不引入 `sampleInto` 的必选重载，也不引入"带输出参数的 Plan 基类"：可选成员让现有
  实现与第三方 Plan 继续有效。

## Consequences

- 交互代码可以写 `if (value.getVelocity() > 800) …`，不需要自己追踪上一帧。
- tween 每帧多两次缓动求值；数字见基准报告，量级在微秒。
- 每帧循环可以做到零对象分配：`sampleInto(plan, t, buffer)`，`buffer` 在循环外创建。
- 公开面的新增是纯加法；`MotionValue` 的实现方（含测试替身）必须补 `getVelocity`，
  这在 v0.1 私有包内是可接受的破坏面。

### 实测更正：`sampleInto` 不是性能优化

基准（`benchmarks/sample-into.bench.ts`，见 [results.md](../../benchmarks/results.md)）给出的
是**反直觉的结果**：

| 场景 | `sample` | `sampleInto` |
|---|---:|---:|
| 紧循环，结果立即丢弃 | 63 ns | 146 ns |
| 结果逃逸进 256 槽环形数组 | 94 ns | 152 ns |

`sampleInto` 在两种情况下都**更慢**。原因是 V8 对短命的 4 字段对象做 bump 分配甚至标量替换，
比"多一次函数调用 + `sampleInto !== undefined` 分支 + 写入已存活对象的写屏障"更便宜。

因此本 ADR 的诚实结论是：**`sampleInto` 的价值不是吞吐，而是对象生命周期归调用方所有**
（不产生每帧垃圾、身份可预测、可在池中复用）。它在微基准里看不出收益，收益体现在长时间
动画下的 GC 暂停 —— 而这一点本次**没有测量**。

不要把 `sampleInto` 当作提速手段宣传；它存在是因为调用方需要控制输出对象，而不是因为更快。

## Alternatives rejected

- **单独暴露 `VelocitySource` 接口**：调用方要判断值是否实现了它，日常写法变成
  `isVelocitySource(v) ? v.getVelocity() : 0`，噪声大于收益。
- **`getVelocity` 设成可选成员**：所有调用点都要 `?.() ?? 0`。
- **保持 tween 懒测速**：getter 在飞行中返回 0，属于错误信息。
- **给 `sample` 加一个可选 out 参数**：`sample(t, out?)` 让签名在两种语义间暧昧，
  且字符串 Plan 无法遵守。
