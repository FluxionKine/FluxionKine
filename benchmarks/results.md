# Benchmark results (M3-07 + v0.2 additions)

Measured 2026-10-30 for milestone M3 (`createMorphPlan`), extended 2026-10-31 with the v0.2
additions (`sampleInto`, `getVelocity`).

## Environment

| | |
|---|---|
| Node | v22.20.0 |
| OS / arch | win32 x64 (Windows 11) |
| CPU | 12th Gen Intel Core i7-12700KF, 20 logical cores |
| RAM | 32 GiB |
| Runner | Vitest 5.0.5 benchmark mode (tinybench provider) |
| Package build | none — benchmarks run against the workspace sources through Vitest's module runner |

## Method

- Files: `benchmarks/{motion-value,number-plan,morph-plan,morph-frame}.bench.ts`.
- Run: `npx vitest bench --run` (no config changes; `vitest.config.ts` already includes
  `benchmarks/**/*.bench.ts`). Add a file path to narrow the run.
- Each benchmark is registered with Vitest 5's `bench` **test-context fixture** and executed
  with `.run()`; the harness reports latency statistics.
- **Latency is milliseconds per call.** The median reported below is tinybench's `p50`, which
  Vitest's table does not print; each benchmark forwards its result to
  `benchmarks/record.ts`, which prints one `bench-stats {…}` JSON line. The numbers in the
  tables below come from those lines, so they are reproducible byte-for-byte by re-running
  the command.
- Iteration counts are the harness defaults (1 s measured window plus warm-up per benchmark),
  so each benchmark reports between 3.5 × 10^2 and 2 × 10^7 samples. The `samples` column is
  the number of timed calls.
- Morph plans in `morph-plan` are planned from **`Shape` inputs**, which the LRU never caches,
  so the measurement is planning cost and not a cache hit. The `cache hit` row is the other
  end of that comparison.
- All benchmark geometry is hand-written (`benchmarks/fixtures.ts`): a 7-contour icon with line
  edges, a curve-heavy 7 × 48-cubic variant, and the same pair at a different scale. No corpus
  data is involved.

## Results — engine floor

| Benchmark | median | mean | p75 | p99 | samples |
|---|---:|---:|---:|---:|---:|
| `motionValue.set`, no subscribers | 0.0001 ms | 0.0000887 ms | 0.0001 ms | 0.0002 ms | 11 269 037 |
| `motionValue.set`, one subscriber | 0.0001 ms | 0.0000958 ms | 0.0001 ms | 0.0002 ms | 10 434 069 |
| `motionValue.set`, same value (de-dupe) | 0.0001 ms | 0.0000723 ms | 0.0001 ms | 0.0002 ms | 13 828 253 |
| `NumberPlan.sample(t)` | 0 ms | 0.0000471 ms | 0.0001 ms | 0.0002 ms | 21 247 192 |
| `createNumberPlan` | 0.0001 ms | 0.0001049 ms | 0.0001 ms | 0.0002 ms | 9 537 208 |

**These five rows are at the timer's resolution floor and the medians are not a meaningful
measurement.** `0.0001 ms` is 100 ns, and every one of these operations is faster than that;
the sample distribution is quantised, so `p50`/`p75` collapse to `0` or `0.0001`.
The honest statement is: **sub-100 ns per call** (the mean over 9–19 million samples is
50–110 ns, dominated by measurement overhead). No faster number is claimed.

## Results — morph

| Benchmark | median | mean | p75 | p99 | plans or frames per second |
|---|---:|---:|---:|---:|---:|
| `createMorphPlan`, line-edge icon, 64 samples | 0.1227 ms | 0.1418 ms | 0.1396 ms | 0.3290 ms | ~8 150 plans/s |
| `createMorphPlan`, line-edge icon, 32 samples | 0.1015 ms | 0.1140 ms | 0.1114 ms | 0.2927 ms | ~9 852 plans/s |
| `createMorphPlan`, cache hit (string inputs) | 0.0008 ms | 0.0009 ms | 0.0009 ms | 0.0018 ms | ~1 250 000 plans/s |
| `createMorphPlan`, curve-heavy icon, 7 × 48 cubics | 2.663 ms | 2.786 ms | 2.885 ms | 4.708 ms | ~376 plans/s |
| `MorphPlan.sample(t)`, 7 × 64 points, precision 3 | 0.1320 ms | 0.1440 ms | 0.1428 ms | 0.2987 ms | ~7 576 frames/s |
| `MorphPlan.sample(t)`, 7 × 64 points, precision 6 | 0.1372 ms | 0.1482 ms | 0.1454 ms | 0.3147 ms | ~7 289 frames/s |

Reading these:

- **Per frame** a 7-contour × 64-point morph costs **0.13 ms median** (0.30 ms p99). Against a
  16.7 ms budget at 60 fps that is **~0.8 % of a frame**, so the morph plan is far from being
  the bottleneck. Raising the precision from 3 to 6 decimals costs ~4 % more per frame, which is
  consistent with number formatting being the dominant per-frame cost.
- **Planning cost scales with path complexity, not with contour count.** For the line-edge icon
  one plan costs about the same as one frame (0.12 ms vs 0.13 ms); for the curve-heavy icon —
  7 contours of 48 cubics, which is what real icons look like — planning costs **~2.7 ms, about
  20 frames' worth**. That is exactly the reason planning happens once and is cached; a cache
  hit is 0.8 µs.
- **Flattening dominates planning.** The two icons have identical contour counts and the same
  output sample count (7 × 64), so the 22× difference between 0.12 ms and 2.7 ms is the
  arc-length refinement loop over cubic segments.

## Results — rotation interpolation (ADR-016, measured 2026-10-31)

The same two benchmark files, re-run after the optional rotation path landed. The
first six rows are the *default* path — the option omitted — so they are a regression
check, not a new feature measurement; the last two rows are what `rotation: "auto"`
costs when it is asked for.

| Benchmark | median before | median after | delta |
|---|---:|---:|---:|
| `createMorphPlan`, line-edge icon, 64 samples | 0.1227 ms | 0.1169 ms | −4.7 % |
| `createMorphPlan`, line-edge icon, 32 samples | 0.1015 ms | 0.0992 ms | −2.3 % |
| `createMorphPlan`, cache hit (string inputs) | 0.0008 ms | 0.0010 ms | noise (sub-µs) |
| `createMorphPlan`, curve-heavy icon, 7 × 48 cubics | 2.663 ms | 2.486 ms | −6.6 % |
| `MorphPlan.sample(t)`, 7 × 64 points, precision 3 | 0.1320 ms | 0.1312 ms | **−0.6 %** |
| `MorphPlan.sample(t)`, 7 × 64 points, precision 6 | 0.1372 ms | 0.1349 ms | −1.7 % |
| `createMorphPlan`, rotation auto (7 pairs, 45° each) | — | **0.1842 ms** | +0.067 ms over the 64-sample plan |
| `MorphPlan.sample(t)`, rotation auto (7 × 64, all turning) | — | **0.1628 ms** | +24 % over the same plan, none |

Reading these:

- **The fixed sampling path did not get slower.** 0.1312 ms against the recorded
  0.1320 ms is −0.6 %, far inside the 10 % budget the plan set. The other default-path
  rows moved down with the machine's run-to-run noise; planning is untouched by the
  option (a pair below the threshold is planned exactly as before).
- **`auto` costs 0.067 ms per plan** for seven matched pairs: the rigid alignment
  search is `2 × 64` placements per pair, each `O(points)`, and it runs once, at
  planning time. A cache hit is still 1 µs.
- **`auto` costs 24 % more per frame** on the worst case — every one of the seven
  contours turning. 0.163 ms against 0.131 ms is ~1 % of a 60 fps frame budget, so
  an animation may rotate all its contours at once. A plan with only a few turning
  pairs pays proportionally less; the straight-line pairs keep the old loop.

## Corpus cross-check (M3-04)

The opt-in corpus scan (`packages/morph/test/corpus.test.ts`, gated on
`FLUXIONKINE_REFERENCE_CORPUS`) plans 63 same-category icon pairs at 32 samples and runs five
frames per pair. It prints timings only (no path data):

| | planning | per frame |
|---|---:|---:|
| count | 63 | 315 |
| median | 4.04 ms | 0.191 ms |
| p95 | 23.10 ms | 0.389 ms |
| max | 33.65 ms | 1.187 ms |

Real icons plan ~35× slower than the line-edge benchmark fixture, which confirms that planning
cost is a function of path-segment count rather than contour count. The per-frame cost stays
under 0.4 ms at p95 even for the heaviest corpus pairs, so the fixed-count sampling keeps the
frame path cheap regardless of input complexity.

## Results — v0.2 additions (measured 2026-10-31)

`benchmarks/sample-into.bench.ts` measures the two `MotionPlan` output paths and the new
velocity getter. **The headline is a negative result, and it is reported as such.**

| Benchmark | median | mean | p99 | samples |
|---|---:|---:|---:|---:|
| `TransformPlan.sample` (fresh record per call) | 0.0001 ms | 0.0000628 ms | 0.0002 ms | 15 934 471 |
| `TransformPlan.sampleInto` (caller-owned buffer) | 0.0001 ms | **0.0001459 ms** | 0.0003 ms | 6 853 209 |
| `TransformPlan.sample`, result escapes into a 256-slot ring | 0.0001 ms | 0.0000942 ms | 0.0003 ms | 10 621 257 |
| `TransformPlan.sampleInto` into ring slots | 0.0001 ms | **0.0001515 ms** | 0.0003 ms | 6 601 244 |
| `MotionValue.getVelocity()` | 0.0001 ms | 0.0000653 ms | 0.0002 ms | 15 310 315 |

Reading this honestly:

- **`sampleInto` is *slower* than `sample` in both shapes of the experiment** — about 2.3× in a
  tight loop (63 ns vs 146 ns) and about 1.6× when the record escapes into a ring (94 ns vs
  152 ns). The medians are all at the timer floor; the means are the usable comparison.
- The reason is V8, not this design: a 4-field record that dies immediately is bump-allocated
  and usually scalar-replaced, which is cheaper than the extra call, the `sampleInto !== undefined`
  branch, and the write barrier of storing into an already-live object.
- **So the benefit of `sampleInto` is not throughput.** It is (a) the caller owning the object's
  lifetime and identity — no per-frame garbage, no retention surprises, deterministic reuse in a
  pool; and (b) not paying for allocation at all in a long animation. Neither shows up in a
  microbenchmark, because V8's young generation makes short-lived garbage nearly free; they show
  up as GC *pauses* under sustained load, which this harness does not measure.
- **`getVelocity()` costs 65 ns mean** — a field read plus a call, at the timer floor. The real
  cost of ADR-011 sits in the tween, which now evaluates the easing twice per frame to keep the
  value fresh; that is inside the per-frame morph/spring numbers, not in this row.
- Architecture note: the v0.1 caveat "zero allocation per frame is not verified" now has a
  partial answer. `sampleInto` makes zero allocation *possible and demonstrable by identity*
  (the same object is returned), and it is not faster. Do not sell it as a speed feature.

## Caveats and what is not verified

- **Vitest module-runner overhead.** Vitest warns that benchmarks in a file crossed module
  export getters (`createNumberPlan`, `stopActiveDriver`). Those getters exist only in the test
  runner; a production bundle resolves the same calls as direct bindings. The absolute numbers
  above are therefore **upper bounds** for the calls that cross a module boundary. Relative
  comparisons within the table are unaffected.
- **Production bundle was not benchmarked.** No number is claimed for the built `dist` output;
  measuring it would need a separate harness that imports the bundle outside Vitest.
- **Memory allocation was not measured.** The architecture note "zero allocation per frame" is
  therefore **not verified** here. `MorphPlan.sample` necessarily allocates its output string.
- **Timings are from one machine and one run.** They are medians over thousands of iterations,
  but no error bars across runs are reported; ±10–20 % run-to-run drift is normal on a desktop
  OS without CPU pinning.
- **The corpus scan is a sample**, not a full sweep: 30 icons per category, 3 pairs per
  category, fixed seed — it is a smoke test of the invariants plus a timing indicator, not a
  statistical survey.
