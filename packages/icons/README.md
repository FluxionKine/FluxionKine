# @fluxionkine/icons

The complete FluxionKine icon set: **66 marks on a 24-unit grid**, the pure
construct library that draws them, the canonical SVG writer, the validator and
the morph-quality metrics. No DOM, no filesystem, no clock; the same parameters
always produce the same bytes.

```sh
npm install @fluxionkine/icons
```

## What is inside

- **62 outline icons + 4 solid cuts** in six families: navigation, action,
  status, media, social, object. `play` and `pause` are solid by geometry and
  do not duplicate an SVG file (`solidSameAsOutline`).
- **15 declared morph pairs**, with explicit contour correspondence tables
  (ADR-015) and, for `plus → close`, ADR-016 rotation interpolation.
- The **construct library** (`pill`, `arcBand`, `ring`, `frame`, `polygon`,
  `compose`) and the canonical writer.
- The **validator** (all ADR-014 rules, waivers included) and the **quality
  metrics** used by the review packet.
- The raw assets: `svg/*.svg`, `manifest.json` and `PROVENANCE.md`.

## Usage

```ts
import {
  ICONS,
  MORPH_PAIRS,
  iconById,
  pathDataOf,
  svgById,
  validateSet,
} from "@fluxionkine/icons";

const link = iconById("link");
if (link !== undefined) {
  const d = pathDataOf(link);      // canonical M/L/C/Z path data
  const svg = svgById("link");     // the complete <svg> element as a string
}

// The same report the review packet uses: 0 errors, 0 unwaived warnings.
const { reports, pairFindings } = validateSet(ICONS, MORPH_PAIRS);
```

The catalogue is data, not a bundler plugin: `catalog()` returns every
generated file as a string, so a preview page or a drift test can render the
committed bytes without touching the filesystem.

### Raw assets

The manifest and every SVG are shipped as files as well as through the API:

```text
@fluxionkine/icons/manifest.json
@fluxionkine/icons/svg/menu.svg
```

The `svg/` files are the committed source of truth; `catalog()` generates the
same strings from the definitions.

## The grid

Every mark is built on a 24 × 24 canvas with a 2-unit stroke, round caps and
anchors on the 0.5 grid. Solid variants share the outline's anchors and change
only the contour rule; they are never a thickened stroke. The SVG is normalised
to absolute `M`, `L`, `C` and `Z` commands and two decimal places (ADR-010).

## Development

This package lives in the [FluxionKine monorepo](https://github.com/Hellohistory/FluxionKine).
From the repository root:

```sh
npm install
npm run build -w @fluxionkine/icons
npm run generate -w @fluxionkine/icons   # rewrite svg/ + manifest.json
npm run evidence -w @fluxionkine/icons   # rewrite the review sheets
```

## License

MIT. The icon geometry is original work; no third-party icon coordinates were
used. See [PROVENANCE.md](PROVENANCE.md).
