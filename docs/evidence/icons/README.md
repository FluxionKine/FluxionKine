# Icon pilot — review packet

The STOP deliverable of [ADR-014](../../adr/014-icon-set.md) §6. Everything here
is generated from `packages/icons`; nothing is drawn twice.

## What is in here

| File | Produced by |
|---|---|
| `morph-<from>-to-<to>.html` | `npm run evidence -w @fluxionkine/icons` — five frames at t = 0 / 0.25 / 0.5 / 0.75 / 1 from the real planner, fixed sampling, polyline output |
| `morph-<from>-to-<to>.png` | the HTML sheet above, screenshotted at 1440 × 900 |
| `preview-390.png`, `preview-768.png`, `preview-1440.png` | `apps/playground/icons.html` at three widths, full page |
| `grid-specimen-1440.png` | the first row of the specimen grid, cropped from `preview-1440.png`: 16 / 20 / 24 / 32 px on light and dark grounds side by side |
| `grid-refined-1440.png`, `grid-bell-trash-1440.png` | the rows containing the four icons the 96 px refinement pass rebuilt (`settings`, `bell`, `trash`, `eye`) |
| `construction-1440.png` | the construction overlay on `search` (2 outer contours + 1 dashed hole, 3 start dots and direction arrows, 4 anchors) |

Regenerate the strips with the command above; regenerate the screenshots from the
preview page (it needs no build step in dev, and `npm run build -w
@fluxionkine/playground` builds it for static hosting).

## What to look at

1. **Style** — does the 24-icon set read as one family at 24 px? The grid shows
   every icon at 16 / 20 / 24 / 32 px on both grounds.
2. **16 px legibility** — the spec accepts that a 2-unit stroke thins to 1.33 px
   at 16 px (spec §6.1). The icons that suffer most are listed in the report.
3. **Morph quality** — the strips. Two pairs have known rough frames; both are
   described in [`packages/icons/PROVENANCE.md`](../../../packages/icons/PROVENANCE.md):
   `menu → close` (bottom bar collapses instead of the middle one, and the union
   of the collapsing bar with the rotating one is visible at t = 0.5) and
   `eye → eye-off` (the pupil fades out while the slash grows in).

## Known geometry side effects

Both come out of storing a stroke as an outer contour plus a hole, which is what
ADR-005 requires of a morphable icon:

- **Union at the middle frame.** Contours that overlap at both ends of a morph
  stay merged through the middle, so the silhouette is the union of two moving
  capsules. `plus → close` shows this is fine (a pure rotation); `menu → close`
  shows where it is not (the collapsing bar drags across the rotating one).
- **Slash over pupil.** `eye-off` has no boolean subtraction, so the diagonal is
  drawn over the pupil. That also makes `matchContours` classify the pupil as a
  hole-group member, which is why the pupil fades instead of morphing.

## Decisions already taken

The seven questions the pilot raised were decided by the implementer under the
owner's delegation and are recorded in
[ADR-014 §试点收尾](../../adr/014-icon-set.md#试点收尾时由实现方定下的问题).
Three of them show up in this packet:

- `menu → close` keeps the *intended* correspondence (middle bar collapses) and
  reports a `morph.match-agreement` warning, because the matcher pairs both arms
  with the middle bar. What the strips show is the truth; the table is intent.
- `eye` / `eye-off` keep a pupil at radius 1.9 and `eye` therefore carries its two
  clearance warnings: no pupil fits a 6-unit opening with a 2-unit stroke and 2
  units of clearance. `eye-off` is clean because its slash joins the lids and the
  pupil into one silhouette.
- Capsule and arc constructs keep their own start points, which is the source of
  the 16 start-point warnings. Moving them to the cap apex would split a quarter
  arc and change the committed `menu` / `close` bytes.
