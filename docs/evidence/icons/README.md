# Icon pilot — review packet

The STOP deliverable of [ADR-014](../../adr/014-icon-set.md) §6, updated for the
STOP of [ADR-015](../../adr/015-explicit-contour-correspondence.md). Everything
here is generated from `packages/icons`; nothing is drawn twice.

## What is in here

| File | Produced by |
|---|---|
| `morph-<from>-to-<to>.html` | `npm run evidence -w @fluxionkine/icons` — **two strips** per pair: the top row is automatic matching (what the engine did before ADR-015), the bottom row is the declared correspondence table now passed to `createMorphPlan`. Five frames each, at t = 0 / 0.25 / 0.5 / 0.75 / 1, fixed sampling, polyline output |
| `overview.html` | the same command — the 24 px and 16 px overview on a light and a dark ground, one labelled row per size, no script and no external asset (open it directly) |
| `review-checklist.md` | the STOP-1 packet: 24 px overview on both grounds, before/after frame strips, the quality table and the five questions for the owner |
| `wave1-review.md` | the STOP-2 packet (A 线): 62 outline + 6 solid variants, the `settings` before/after, the link / alert-triangle STOP-2 before/afters, 15 frame strips with the per-pair worst values, the 53 waived findings, browser evidence, the seven owner decisions (§9) and their validation numbers |
| `quality.md` | `packages/icons/src/quality.ts` measurements: ink ratio, self-intersections, winding flips and point travel for 15 pairs × 4 modes × 7 t values (opt-in write, see the file's own header) |
| `icon-atlas.html` | `node tooling/icons/build-icon-atlas.mjs` — the pure-display atlas: cover, 66-mark contact sheet, six family plates, true-size rows and colophon. One self-contained file, no script and no external asset |
| `wave1-overview-*.png` | `overview.html` grids, one per variant / size / ground (62 outline, 4 solid files) |
| `wave1-settings-compare.png` | `overview.html` `#settings-compare`: `settings` at 16 px and 64 px, before (de7a3d6, solid gear) and after (stroke gear) |
| `wave1-link-compare.png` | `overview.html` `#link-compare`: `link` at 16 px (1×) and 64 px (4×), before (closed stadium) and after (two open arc bands) |
| `wave1-alert-triangle-compare.png` | `overview.html` `#alert-triangle-compare`: `alert-triangle` at 16 px and 64 px, before (stem only) and after (stem + dot) |
| `wave1-stop2-16px-raster.png` | true 16 px / 24 px rasterisations (8× / 6× nearest-neighbour) of link and alert-triangle, before and after, for the readability check |
| `wave1-morph-<from>-to-<to>.png` | the Wave 1 frame strips, screenshotted from the HTML sheets above (15 pairs; the pilot six also have their original `morph-*.png`) |
| `wave1-browser-390.png`, `wave1-browser-768.png`, `wave1-browser-1440-top.png` | the built `icons.html` at the three review widths; `wave1-bench-play-stop.png` and `wave1-bench-rotation.png` are the bench at t = 0.5 (solid stop, and the ADR-016 rotation mode on plus → close) |
| `overview-24-light.png`, `overview-24-dark.png` | `overview.html` cropped to the 24 px row, one per ground |
| `overview-16-light.png`, `overview-16-dark.png` | `overview.html` cropped to the 16 px row, one per ground |
| `morph-<from>-to-<to>.png` | the HTML sheet above, screenshotted at 1440 × 900 |
| `demo-d-menu-close-frames.png` | Demo D in the built playground (`/`), mid-spring: the middle bar shrinking at centroid y = 12.0 while the outer bars turn into the cross |
| `preview-390.png`, `preview-768.png`, `preview-1440.png` | `apps/playground/icons.html` at three widths, full page |
| `grid-specimen-1440.png` | the first row of the specimen grid, cropped from `preview-1440.png`: 16 / 20 / 24 / 32 px on light and dark grounds side by side |
| `grid-refined-1440.png`, `grid-bell-trash-1440.png` | the rows containing the four icons the 96 px refinement pass rebuilt (`settings`, `bell`, `trash`, `eye`) |
| `construction-1440.png` | the construction overlay on `search` (2 outer contours + 1 dashed hole, 3 start dots and direction arrows, 4 anchors) |

Regenerate the strips with the command above; regenerate the screenshots from the
preview page (it needs no build step in dev, and `npm run build -w
@fluxionkine/playground` builds it for static hosting).

## The icon atlas

`icon-atlas.html` is the display-only counterpart to this review packet: all 66
marks as artwork, with no overlays, findings, controls or script. It opens
directly from disk. Rebuild it after changing the package:

```powershell
node tooling/icons/build-icon-atlas.mjs
```

## What to look at

1. **Style** — does the 62-icon outline set read as one family at 24 px? The
   Wave 1 grids show every icon at 24 px and 16 px on both grounds; the six
   solid variants are in their own grids so a solid mark is never compared with
   a stroked one.
2. **16 px legibility** — the spec accepts that a 2-unit stroke thins to 1.33 px
   at 16 px (spec §6.1). The icons that suffer most are listed in the report.
3. **Morph quality** — the two rows of each strip. The pairs worth comparing row
   by row are `menu → close` (the middle bar collapses now, not the bottom one)
   and `eye → eye-off` (the pupil holds still and the slash grows in, instead of
   the pupil fading out). Numeric evidence is in `quality.md`; the Wave 1 packet
   is `wave1-review.md`.

## Known geometry side effects

Both come out of storing a stroke as an outer contour plus a hole, which is what
ADR-005 requires of a morphable icon:

- **Union at the middle frame.** Contours that overlap at both ends of a morph
  stay merged through the middle, so the silhouette is the union of two moving
  capsules. `plus → close` shows this is fine (a pure rotation); `menu → close`
  shows where it is not (the collapsing bar passes over the rotating one).
- **Slash over pupil.** `eye-off` has no boolean subtraction, so the diagonal is
  drawn over the pupil. Automatic matching also classified the pupil as a
  hole-group member, which is why the *old* row fades the pupil out. The declared
  table pairs pupil with pupil and treats the slash as the one appearing contour,
  so the bottom row does not.

## Decisions already taken

The seven questions the pilot raised were decided by the implementer under the
owner's delegation and are recorded in
[ADR-014 §试点收尾](../../adr/014-icon-set.md#试点收尾时由实现方定下的问题).
Two of them have since been superseded by ADR-015, which made the table an engine
input rather than a comment:

- `menu → close` no longer renders differently from its table: the table is the
  plan, and `morph.match-agreement` is now an `info` note about what the matcher
  would have done.
- `eye → eye-off` keeps the pupil as a paired contour, so it no longer fades.

The geometry itself did not change during the pilot — the 24 icons, the six pairs
and every committed SVG byte were the same as the pilot.

## Wave 1 (2026-10-31)

Wave 1 grew the set to **62 outline + 6 solid variants** and added the two rules
from ADR-014's revision log (`corner.radius-range`, `ink.outlier`). It also
rebuilt `settings` as a stroke gear (coverage 192.50 → 105.44) and added 9 morph
pairs (15 total, 420 measured frames, 0 violations). The waiver count moved from
18 to 48 findings after A4; the STOP-2 decisions below bring it to **53 findings
/ 39 waiver entries**, every new entry listed with its reason in
[`wave1-review.md`](wave1-review.md) §4.2 and §9.

The STOP-2 rework (owner decisions, same day):

- **`link`** became two staggered 270° `arcBand` links (coverage 80.94 → 100.53,
  1.13× the outline median) instead of one closed stadium, with a 16 px / 64 px
  before/after in `wave1-link-compare.png`.
- **`alert-triangle`** got its exclamation dot back (120.09 → 122.34). The four
  1.5-unit clearances are covered by one icon-level `spacing.minimum` waiver;
  the global spacing rule is unchanged. Compare in
  `wave1-alert-triangle-compare.png`.
- **Rotation** stays declared only on `plus → close`. The two chevron pairs are
  translations, not rotations, and no longer declare `rotation: "auto"`; the
  angular gate now judges one probe (two paired contours). Turning the whole V
  half a turn needs the explicit-angle future work from ADR-016.

ADR-016 merged in `efa3d45`; the A5 merge fixed `plus → close` (ink max 1.1081 →
1.0015, angle error 0.0000°). The eighteen pilot warnings the geometry cannot
avoid (16 `start.canonical`, 2 `spacing.minimum` on `eye`) plus the 35 Wave 1 /
STOP-2 findings are waived in the definitions themselves, each with a written
reason (ADR-014 §9). All **53** still appear in the report as infos marked
`[waived: …]`. The validator report therefore contains **0 unwaived warnings**:
any warning in it from now on is a new problem.
