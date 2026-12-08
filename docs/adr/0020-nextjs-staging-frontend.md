# ADR-0020: Next.js staging frontend and static delivery

Production delivery and storage at the cutover are covered by [ADR-0021](0021-nextjs-production-cutover.md).

## Context

The Next.js port is developed on `staging-nextjs` alongside the runnable Svelte reference. [ADR-0003](0003-plain-svelte5-vite-no-sveltekit.md) and [ADR-0007](0007-prefer-shadcn-over-bespoke-components.md) describe that reference and its Svelte primitive policy; they remain applicable to `frontend/`. A second frontend must preserve the financial and transport contracts while allowing independent implementation and verification.

## Decision

`frontend-nextjs/` is an independent npm package using Next.js App Router, React primitives and static export. Native paths are served at `/`; legacy Svelte links are translated at the routing boundary. The root layout owns one financial provider, composed from the shared plain TypeScript workflows. Browser-to-GAS transport, sheet-derived metrics, Connection lifetimes and durable local admission/background delivery remain governed by ADRs 0002, 0011, 0017 and 0018.

Normal Next storage uses a `next_` prefix and destination-scoped cache and queue. Build-time `NEXT_PUBLIC_STORAGE_MODE=fixture-svelte` selects Svelte-compatible keys solely for synthetic fixture tests; it is not a migration mechanism for live data. Local development uses port 3111 and static export verification uses 3112 by default. The Svelte reference retains port 1111 and its existing base path. The Next staging CI installs, typechecks, runs unit tests, builds the export, and runs browser tests, including a separately built fixture compatibility mode. The export server handles client-navigation route parts. See the [contributor guide](../../frontend/README.md) for commands.

## Consequences and alternatives

Both packages and their dependencies remain independently runnable, while shared workflow changes require verification in each consumer. Static hosting and CI permit credential-free, repeatable checks; they do not establish live deployment or full parity. Keeping Svelte as the deployed reference avoids replacing its design and hosting decisions prematurely. Sharing production browser keys or automatically migrating live queues was rejected because the two applications must not unexpectedly consume each other's pending financial work.
