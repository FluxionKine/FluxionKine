# FluxionKine

> Plan the change. Drive the motion. Render anywhere.

A lightweight, composable, framework-agnostic motion engine.
Status: **v0.1 in design** — see [ARCHITECTURE.md](ARCHITECTURE.md) and [ROADMAP.md](ROADMAP.md).

```ts
const progress = motionValue(0);
const plan = createMorphPlan(menuIcon, closeIcon);

progress.subscribe((t) => render(plan.sample(t)));
spring(progress, 1);
```

## Packages

- **`@fluxionkine/icons`** — the complete icon set: 66 marks on a 24-unit grid,
  the construct library, canonical writer, validator and morph metrics. Packaged
  as a self-contained npm package (`0.1.0`, MIT), with raw `svg/` and
  `manifest.json` included.

  ```sh
  # after the first publish
  npm install @fluxionkine/icons
  ```

  See [packages/icons/README.md](packages/icons/README.md).

The engine packages (`core`, `geometry`, `morph`, `dom`) are workspace-private
for now. `apps/playground` is a local-only review workbench and is not tracked.

## Development

Requires Node ≥ 20 and npm.

```sh
npm install
npm run check   # typecheck + test + dependency rules
npm run build
npm run size
```

See [CONTRIBUTING.md](CONTRIBUTING.md).
