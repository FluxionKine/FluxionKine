# Icon provenance

Every icon in this package is original work for FluxionKine. None of them was
traced, converted, re-styled or derived from `references/icon300/` or from any
other icon set (including permissively licensed ones such as Lucide or Tabler),
and no reference file was opened while producing them. See
[references/README.md](../../references/README.md) for the clean-room rules and
[ADR-014](../../docs/adr/014-icon-set.md) for the decisions this package follows.

## How the geometry is produced

Nothing here is hand-typed path data. Each icon in `src/icons/<id>.ts` is a list
of **design parameters** — capsule endpoints, arc centres and angles, box corners,
polygon vertices — passed to the primitives in `src/construct/`:

| Primitive | Shape | Used for |
|---|---|---|
| `pill` | stadium with semicircular caps | bars, strokes, handles |
| `arcBand` | circular band with round caps | shackle, shoulders, dome |
| `ring` | circle + reversed circle (hole) | lenses, heads, dots |
| `frame` | rounded rectangle + reversed rectangle (hole) | boxes, bodies |
| `polygon` | filled polygon with optional corner fillets | play, star, heart |
| `compose` | rotate / mirror / translate on coordinates | variants |

Generation is deterministic: same parameters, byte-identical SVG. No
`Math.random`, no clock, no locale. `npm run generate -w @fluxionkine/icons`
writes `svg/` and `manifest.json`; `npm test` compares them byte for byte.

## The two migrated icons

`menu` and `close` predate this package. They were produced by
`tooling/icons/generate-demo-icons.mjs` (retired) with a hand-rolled capsule
built from four quarter-circle cubics (`kappa = 0.5522847498`). The migration to
`construct/pill.ts` reproduced both files **byte for byte**:

| File | Bytes | SHA-256 (unchanged since the migration) |
|---|---:|---|
| `svg/menu.svg` | 462 | `fd2b66c060d247ad08e4ed2b325a0928c0f3b4e38048ad684713e34c0211614a` |
| `svg/close.svg` | 450 | `5be8bfb62c85ad973c02e30fb338bbb0d2e6da316eddccddebb534341600af96` |

`test/migration.test.ts` pins those digests, so a future change to the writer or
to `pill` cannot silently alter the historical bytes.

The only difference in the migrated **manifest** is the `author` field, which
now reads `FluxionKine icon tooling (packages/icons)` instead of the retired
script's path. That file is generated data, not geometry.

### Start-point note (spec §4.6, now a warning per ADR-014 D-04)

`menu` starts each bar at its top-left tangent point, which is also the bar's
topmost-leftmost point, so it raises no warning. Both of `close`'s diagonal
strokes start at a cap **tangent point** while their topmost point lies on the
cap itself, 0.55 units away — the deviation the old provenance file recorded.
Starting on the cap apex would split a quarter arc across the path start for a
purely cosmetic convention, and `alignContours` enumerates cyclic offsets
anyway, so the cost is planning time only. The validator reports it once per
contour; it is the only warning the migrated pair produces.

## Morph pair

`menu` (3 contours) → `close` (2 contours), per ADR-005 and spec §5.1:

```json
"contourMap": [
  { "from": 0, "to": 0 },      // top bar    -> rising stroke
  { "from": 1, "to": null },   // middle bar -> collapses (M2-10 fallback)
  { "from": 2, "to": 1 }       // bottom bar -> falling stroke
]
```

### The table is the plan, and it still disagrees with the matcher

`matchContours` pairs **both** of `close`'s arms with the **middle** bar. The
reason is geometric, not a bug: both arms are centred on (12, 12), so the middle
bar's centroid distance to either arm is 0 while the outer bars' is 6; with
equal areas and a symmetric shape, the outer bars tie for the remaining slot and
the surplus contour is whichever index the Hungarian solver leaves over (from 2).

Since ADR-015 the table is not a claim next to the animation any more: the tests,
the bench, the evidence sheets and Demo D all pass it to `createMorphPlan` as
`correspondence`, so the middle bar is the one that collapses. `matchContours` is
not even called on that path. `validateMorphPair` still reports the disagreement,
now as `info` (`morph.match-agreement`), because it is useful review context: it
says the automatic matcher would have drawn something else.

The two rows of each sheet in `docs/evidence/icons/` are exactly that comparison:
the top row is what automatic matching used to render, the bottom row is what
ships.

## The other five pairs

| Pair | Contours | What moves |
|---|---:|---|
| `plus` → `minus` | 2 → 1 | the vertical bar collapses into its own centre |
| `plus` → `close` | 2 → 2 | a 45° rotation; the table follows the matcher because both arms are identical capsules, so there is no intent to defend |
| `play` → `pause` | 1 → 2 | the triangle becomes the left bar; the right bar has no source and grows from its own centre (15, 12) |
| `eye` → `eye-off` | 3 → 4 | the diagonal stroke grows in; see below |
| `lock` → `unlock` | 3 → 3 | the shackle's free end lifts from (16, 10.5) to (12, 6.5) |

## Warnings that are structural, not accidental

The validator reports 0 errors across all 24 pilot icons, and **0 unwaived
warnings**: the 18 findings it produced at pilot close are waived in the
definitions themselves, with a reason each (ADR-014 §9). (Wave 1 and STOP-2
bring the whole-set total to 53 waived findings; see the Wave 1 section below.)
Two classes, both fixed by geometry rather than by the rule — the waiver records
the deviation, it does not pretend the rule passed:

1. **Start point (16 findings, 14 icons).** A capsule begins at a cap tangent
   point and an arc band begins at its start angle, so for vertical and diagonal
   strokes the topmost point of the contour is the cap apex, up to a stroke
   weight away. That is ADR-014 D-04's accepted deviation, visible at scale
   rather than on one icon. Moving the start to the apex would split a quarter
   arc into two pieces and change the committed `menu` / `close` bytes. On a
   45° capsule the topmost point is at one end and the leftmost at the other, so
   no start point can satisfy both — that is why the drift reads as 15 units
   there, and why the waiver names the contour it belongs to.
2. **Pupil clearance (2 findings, `eye` only).** The almond's opening is 6 units
   tall; the stroke takes 2 at each edge and the rule asks for 2 more on each
   side, which leaves no room for a pupil at all. The pupil is drawn at radius
   1.9 (down from 2.2 during the refinement pass) and the 1.1-unit gap is
   accepted. `eye-off` no longer warns: its slash intersects both lids and the
   pupil, so ADR-014's "joined through a third contour" exception applies.

`matchContours` also disagrees with the declared table for `eye` → `eye-off`: the
slash covers the pupil, so the pupil's representative point falls inside the
slash and the pupil is classified as a hole group member with no partner. On the
automatic path that fades the pupil out while the slash grows in. With the
declared table (ADR-015) lids and pupil stay paired and the slash is the one
contour that has no source, so it grows out of its own centre (12, 12) — the
pupil never moves. That is the difference between the two rows of
`morph-eye-to-eye-off.html`.

## What the refinement pass changed

A 96 px visual review of the whole set found four icons that did not survive
enlargement; all four were rebuilt from parameters, none were nudged:

| Icon | Was | Is |
|---|---|---|
| `bell` | a dome as wide as its lip, with the clapper swallowed by the bar: it read as a hat | body is an arc band swept 220° so its ends flare outward, lip overhangs by one unit, clapper hangs 2.5 units clear |
| `settings` | six deep lobes: it read as a flower | eight shallow teeth (9.5 / 7.6) with only the tips filleted — eight cubics, back inside the per-contour target |
| `trash` | handle buried in the lid: a box with a thick lid | handle raised to show two units above the lid, still overlapping it |
| `eye` / `eye-off` | pupil at radius 2.2, 0.8 units from each lid | pupil at 1.9, 1.1 units clear |

## Wave 1 (2026-10-31)

Wave 1 (A0–A4) added 38 icons and the solid variant model:

- **62 outline icons** in six families (navigation, action, status, media,
  social, object) plus **4 solid files** (`stop-solid`, `bookmark-solid`,
  `heart-solid`, `star-solid`) and two declarations (`play`, `pause` are already
  filled, so `solidSameAsOutline` avoids duplicate bytes).
- **`settings` was rebuilt** from a solid gear (192.50 u²) into a 2-unit stroke
  gear whose hole is the true inward offset of the tooth profile (105.44 u²).
  This is the one pilot icon whose geometry changed; the other 23 keep their
  bytes, and `menu` / `close` are still pinned by `migration.test.ts`.
- **Solid variants share anchors with their outline**, never a thickened stroke.
  `bookmark`, `file` and `settings` use `insetVertices` (a true polygon offset)
  so a slanted band stays 2 units wide.
- **New constructs**: `insetVertices`, `frame({ solid, anchors })`,
  `ring({ solid })` and `polygon({ solid })`. The corner metadata
  (`CornerSpec`) records the interior angles so `corner.radius-range` can check
  fillets by construct type without guessing geometry.
- **Warnings**: the set reports 0 errors and 0 unwaived warnings; 53 findings
  are waived with their reasons in the definitions (18 from the pilot, 30 from
  Wave 1, 5 from the STOP-2 rework). The full list is in
  `docs/evidence/icons/wave1-review.md` §4.
- **Morph pairs**: 15 declared (6 pilot + 9 Wave 1), 420 measured frames at
  0.80 ≤ inkRatio ≤ 1.15, 0 self-intersections, 0 winding flips, travel ≤ 0.4162.
  `refresh ↔ check` is deliberately not declared (all three tables fail the
  gate); see the review packet.

## STOP-2 rework (2026-10-31)

The owner's decisions on the Wave 1 review questions changed three things:

- **`link`** is no longer one closed stadium. It is two 270° `arcBand` links with
  round caps, staggered on the diagonal and overlapping at the waist: no hole,
  no interlocking (the stroked set cannot honestly interlock two loops, ADR-014
  D-01). Coverage 80.94 → 100.53 u², still 1.13× the outline median.
- **`alert-triangle`** has its exclamation dot back as a 2-unit disc below a
  2.5-unit stem. The stem/dot/base and stem/side clearances are 1.5 units; one
  icon-level `spacing.minimum` waiver records that choice with the reason "an
  exclamation mark without its dot reads as a vertical line". `MINIMUM_SPACING`
  stays 2 for every other icon.
- **Rotation is declared only on `plus → close`.** The two chevron pairs are
  translations, not rotations: their `rotation: "auto"` declarations were
  removed and the angular gate now judges one probe (two paired contours). A
  whole-V half turn waits for the explicit-angle future work in ADR-016.

Everything remains original work built only from construct parameters; no
reference file and no third-party icon set was opened while producing it.

## npm package (publish-ready, 2026-10-31)

The set is packaged as **`@fluxionkine/icons@0.1.0`** under the MIT license (see
`LICENSE`). The npm tarball contains the built `dist/index.js` +
`dist/index.d.ts`, the 66 committed `svg/*.svg` files, `manifest.json`, this
file, `README.md` and `LICENSE` — 73 files, 84.3 kB. `dist` is built by
`tsdown`; `geometry` and `morph` are bundled into it, so the packaged dist is
self-contained and does not ask consumers to install private workspace
packages. The source still depends on those packages, which is what the
dependency rules allow (ADR-014 §6). The npm size budget is 26 KB gzip for the
bundled entry (23.85 kB measured).

## Editorial rules for new icons

1. Pick the concept from general UI vocabulary; write one sentence for the
   manifest's `concept`.
2. Choose parameters on the 24-unit grid: capsules and boxes at half units,
   weight 2, corner radii from `{1, 2}`.
3. Never paste coordinates from another icon. If a contour looks nearly
   identical to an icon you have seen elsewhere, redraw it.
4. Regenerate and let the validator run; every warning needs a written reason
   in the review packet.
