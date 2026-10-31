# references/ — Local-only reference material

> **Nothing under `references/icon300/` may be committed, published, bundled, or deployed.**
> The directory is git-ignored. Keep it that way.

## icon300/

| Item | Value |
|---|---|
| Source | ICON300 commercial icon pack (`.tmp/ICON300`), licensed to the project owner |
| Content | 6953 SVGs, 21 categories (source folders 02 / 18 / 22 contain no SVG) |
| Origin | Adobe Illustrator export, mostly `viewBox="0 0 48 48"`, filled compound paths |
| Index | `icon300/manifest.json` — per-icon path count, sub-shape count, viewBox, flags |

### Allowed uses

1. **Visual reference** for redrawing: subject, metaphor, level of detail.
2. **Local engine testing**: parser robustness, morph invariants (no NaN / valid path),
   planning-cost and frame-cost benchmarks. Tests that read this corpus must be
   opt-in via `FLUXIONKINE_REFERENCE_CORPUS` and skipped in CI.
3. **Local playground** experiments that are never deployed.

### Not allowed

- Committing these files, or any file containing their path data, to git.
- Shipping them in npm packages, docs, the public playground, screenshots, or videos.
- Generating "derived" icons by tracing, auto-converting, re-styling, or
  programmatically transforming their path data (stroke conversion, rounding,
  simplification, re-coloring). That output is still a derivative work.

## Redraw rules (clean-room)

A redrawn FluxionKine icon is original work only if it is drawn, not converted:

1. **Concept from reference, geometry from scratch.** Look at the reference to decide
   *what* to draw (e.g. "a cat head, side view"), then close it and draw on our own
   grid (24×24, our own stroke width, corner radius, and keylines).
2. **Never** open a reference SVG in the editor you draw in, place it as an underlay,
   or copy coordinates from it.
3. Follow the FluxionKine icon spec (an internal design document kept out of
   the repository; the rules that committed icons must meet are restated in
   `apps/playground/src/icons/PROVENANCE.md`).
4. Record provenance per redrawn icon: `concept-ref: icon300/<id>`, author, date.
5. Contours that look nearly identical to the reference must be redrawn.

For anything that must be committed today (unit fixtures, demos, benchmarks),
use hand-written synthetic shapes or permissively licensed sets
(Lucide — ISC, Tabler — MIT) with their license notice kept.
