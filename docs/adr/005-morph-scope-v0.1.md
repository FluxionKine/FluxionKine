# ADR-005: v0.1 morph targets closed filled contours

- Status: Accepted
- Date: 2026-10-30

## Context

The reference corpus (6953 SVGs, see `references/README.md`) is almost entirely
filled compound paths: "outline" icons are outer contours plus inner holes, no
arcs, no transforms, median 7 sub-shapes per icon. Closed-contour morphing
(resample → align start point and winding → interpolate) is also the better
understood problem.

## Decision

v0.1 MorphPlan supports:

- Closed contours, filled, nonzero fill rule, **including holes**.
- Pairs whose sub-shape counts are equal or close; mismatches are handled by a
  deterministic fallback (spawn / collapse surplus contours to a point).
- Primitive elements (`rect`, `circle`, `ellipse`, `polygon`, `line`) are
  normalized to paths before planning.
- Fixed-count sampling. Adaptive / curvature-aware sampling is deferred.

Out of scope for v0.1: open stroked paths, `A` arc commands (needed later for
third-party SVGs), fill-rule evenodd, arbitrary icon-to-icon morphing quality.

Demo D (☰ → ×) is drawn as closed shapes (three rounded bars → two rotated bars).

## Clean-room note

Algorithmic ideas from public prior art (e.g. Morphicons, flubber) are studied,
re-designed and re-implemented. No source code is copied. Sources of ideas are
listed in `NOTICE.md`.
