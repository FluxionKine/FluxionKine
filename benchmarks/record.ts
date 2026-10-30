/**
 * Benchmark result capture (M3-07).
 *
 * Vitest 5's benchmark table prints hz/min/max/mean/p75/p99 but not p50, and
 * `benchmarks/results.md` reports **medians**. Each benchmark therefore forwards
 * its result to `reportBenchmark`, which prints one compact JSON line:
 *
 * ```text
 * bench-stats {"name":"…","medianMs":0.0123,"meanMs":…,"p75Ms":…,"p99Ms":…,"opsPerSecond":…,"samples":…}
 * ```
 *
 * Running `npx vitest bench --run` prints the table *and* those lines, so every
 * number in results.md can be reproduced exactly.
 *
 * Units: `tinybench` reports latency in milliseconds, so `medianMs` is
 * milliseconds per call and `opsPerSecond` is `1000 / medianMs`.
 */

/** The subset of tinybench's statistics this report needs. */
export interface LatencyStats {
  readonly p50: number;
  readonly mean: number;
  readonly p75: number;
  readonly p99: number;
  readonly samplesCount: number;
}

/** The subset of a Vitest 5 `BenchResult` this report needs. */
export interface BenchResultLike {
  readonly latency?: LatencyStats;
}

function significant(value: number): number {
  if (!Number.isFinite(value) || value === 0) {
    return value;
  }
  return Number(value.toPrecision(4));
}

/** Prints one machine-readable statistics line for a finished benchmark. */
export function reportBenchmark(name: string, result: BenchResultLike): void {
  const latency = result.latency;
  if (latency === undefined) {
    console.log(`bench-stats ${JSON.stringify({ name, error: "no latency statistics" })}`);
    return;
  }
  const medianMs = latency.p50;
  console.log(
    `bench-stats ${JSON.stringify({
      name,
      medianMs: significant(medianMs),
      meanMs: significant(latency.mean),
      p75Ms: significant(latency.p75),
      p99Ms: significant(latency.p99),
      opsPerSecond: medianMs > 0 ? Math.round(1000 / medianMs) : null,
      samples: latency.samplesCount,
    })}`,
  );
}
