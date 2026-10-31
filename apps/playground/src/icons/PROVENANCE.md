# Icon provenance — Demo D (☰ → ×)

Both icons are original work for FluxionKine. They were **not** traced,
converted, re-styled or derived from `references/icon300/` or any other icon
set, and no reference file was opened while producing them.

## What they are

| File | Concept | Contours |
|---|---|---:|
| `menu.svg` | Three equal horizontal bars, fully rounded ends | 3 |
| `close.svg` | Two bars crossing at ±45°, fully rounded ends | 2 |

## How they were produced

`tooling/icons/generate-demo-icons.mjs` (committed, reproducible):

```sh
npm run build -w @fluxionkine/geometry   # the self-check parses with our own parser
node tooling/icons/generate-demo-icons.mjs
```

The primitive is a *pill*: a stadium of thickness 2 with semicircular caps, built
from four quarter-circle cubics with `kappa = 0.5522847498` — the same constant
the icon spec mandates. The generator emits `M/L/C/Z` only, absolute
coordinates, at most two decimals, trailing zeros stripped and the leading zero
dropped (ADR-010 source-file tier).

The geometry is defined in the generator itself (bar count, lengths, angles,
centres). Changing the design means editing those constants, not tracing
anything.

## Spec conformance (FluxionKine icon spec, internal; rules restated below)

| Rule | Status |
|---|---|
| `viewBox="0 0 24 24"`, no width/height | ✅ |
| Weight 2, safe area 2..22 | ✅ (menu spans x 3..21, y 5..19; close tips at 12 ± 8.5) |
| One `<path>`, `fill="currentColor"` | ✅ |
| Only `M / L / C / Z`, absolute | ✅ (verified by the generator's self-check) |
| Coordinates ≤ 2 decimals, no adjacent duplicate points | ✅ |
| Outer contours clockwise (`signedArea > 0`, y-down) | ✅ (verified: 35.14 per bar, 33.05 per arm) |
| Closure and no NaN after resampling | ✅ (64-point resample self-check) |
| Contours ≤ 6, cubics per contour ≤ 12 | ✅ (3 + 2 contours, 4 cubics each) |
| Morph pair declared in `manifest.json` | ✅ `morphPairs`, middle bar collapses (`to: null`) |
| Start point = topmost, then leftmost (§4.6) | ⚠️ Deliberate deviation, see below |

### Start-point deviation (non-blocking by spec §9.1)

Each contour starts at a cap tangent point rather than the exact topmost point.
For the horizontal bars that is the top-left corner of the top edge, which does
satisfy §4.6. For the two diagonal arms the true topmost point lies mid-cap;
starting there would split a quarter arc across the path start, adding a segment
for a purely cosmetic convention.

The rule exists to shrink the alignment search space, and that search is
`alignContours` (M2-09), which enumerates cyclic offsets and both windings
anyway — so a non-canonical start costs planning time only, never correctness.
Spec §9.1 lists start-point normalization as a warning, not a blocker.

## Morph pair

`menu` (3 contours) → `close` (2 contours), per ADR-005 and spec §5.1:

```json
"contourMap": [
  { "from": 0, "to": 0 },      // top bar    -> plus-45° arm
  { "from": 1, "to": null },   // middle bar -> collapses (M2-10 fallback)
  { "from": 2, "to": 1 }       // bottom bar -> minus-45° arm
]
```

The middle bar is the one that collapses, as spec §5.2 prescribes.
