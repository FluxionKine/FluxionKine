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

## Development

Requires Node ≥ 20 and npm.

```sh
npm install
npm run check   # typecheck + test + dependency rules
npm run build
npm run size
```

See [CONTRIBUTING.md](CONTRIBUTING.md).
