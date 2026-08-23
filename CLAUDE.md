# netflix-style-adaptive-streaming

A learning project that implements a Netflix-style adaptive video streaming pipeline: upload a video → Temporal workflow orchestrates ffmpeg transcoding into HLS renditions → React/hls.js player streams it back. Built incrementally as a course ("Lesson" comments may appear in scaffolding).

## Monorepo shape

Plain **npm workspaces** (no Turborepo/Nx/pnpm). Single `package-lock.json` at the root. Node `>=20`.

```
apps/
  api/       @adaptive-streaming/api      Express HTTP API
  web/       @adaptive-streaming/web      Vite + React 19 frontend (hls.js player)
  worker/    @adaptive-streaming/worker   Temporal worker (activities/workflows), ffmpeg via fluent-ffmpeg
packages/
  db/        @adaptive-streaming/db       Prisma client (adapter-pg), published as built JS
  shared/    @adaptive-streaming/shared   Framework-free shared TS types/utils
docker/      docker-compose.yml + per-service assets (temporal dynamicconfig, worker Dockerfile lives in apps/worker)
scripts/     one-off root-level shell scripts (e.g. init-media.sh)
```

Root `package.json` declares `"workspaces": ["apps/*", "packages/*"]`. **Any new directory under `apps/` or `packages/` with a `package.json` is auto-picked-up** — no registration step beyond that.

## Naming & dependency conventions

- Package name scope is `@adaptive-streaming/<workspace-dir-name>` — the scope matches the root package name (`netflix-adaptive-stream` → but published packages use `@adaptive-streaming/*`, established by the first two workspaces; keep using that scope, don't invent a new one).
- Cross-workspace dependencies are declared as `"*"` (e.g. `apps/api` depends on `"@adaptive-streaming/db": "*"`) and resolved via npm workspace symlinking — never pin an internal package to a real semver range.
- Library packages (`db`, `shared`) expose `"main": "./dist/index.js"` and `"types": "./dist/index.d.ts"` — **consumers import compiled output**, so a library must be built (`npm run build -w <pkg>`) before a dependent app's `tsc` will resolve its types. There is no source-based path-mapping/project-references setup.

## Per-workspace archetypes

There are three distinct templates in use — pick the one matching what you're adding:

### 1. Node service (`apps/api`, `apps/worker`)
- `tsconfig.json`: `target: ES2022`, `module: commonjs`, `outDir: ./dist`, `rootDir: ./src`, `strict: true`, `esModuleInterop: true`.
- `dev` script wraps the command in `dotenv-cli`: `dotenv -e ../../.env -- <run-command>`.
- `api` additionally runs `tsc -w` + `nodemon --watch dist` concurrently (via `concurrently`) for live reload; `worker` just rebuilds then runs `node dist/...`.
- Each service also loads env itself at runtime via `dotenv.config({ path: path.resolve(__dirname, '<relative-path-to-root>/.env') })` inside `src/config/index.ts` — this is intentionally redundant with the `dotenv-cli` wrapper so the compiled output still works if invoked directly with plain `node` (e.g. inside Docker, where there's no `dotenv-cli` wrapper).
- Config is centralized in `src/config/index.ts`, exporting a single `config` object with `process.env.X || <default>` fallbacks — don't read `process.env` ad hoc elsewhere.

### 2. Vite frontend (`apps/web`)
- `tsconfig.json`: `moduleResolution: bundler`, `noEmit: true`, `jsx: react-jsx`, ESNext module — no `dist`/`rootDir`, Vite handles the build.
- `vite.config.ts` uses `@vitejs/plugin-react`, dev server pinned to port `5173`.
- Env vars for the browser use the `VITE_` prefix and live in the same root `.env` (see below) — no separate `.env` per app.

### 3. Library package (`packages/shared`, `packages/db`)
- `tsconfig.json`: same Node-service base plus `declaration: true` (emits `.d.ts` since these are imported by other workspaces).
- `build`: `tsc`. `shared` also has `dev: tsc -w` for live rebuilds while another workspace consumes it.
- `packages/db` additionally wraps Prisma commands (`db:generate`, `db:migrate`, `db:push`) with `dotenv-cli` pointed at the root `.env`, and has a `prisma.config.ts` that loads that same root `.env` directly (mirrors the double-load pattern above). Prisma's generated client is emitted under `src/generated` and is gitignored — never hand-edit or commit it.

## Environment variables

**One root `.env`**, no per-workspace env files. `.env.example` at the repo root is the source of truth for what variables exist — update it whenever you add a new variable. Workspaces reach it via a relative path (`../../.env` from `apps/*` or `packages/*`), so a new workspace one level deeper needs the relative path adjusted accordingly.

## Docker

`docker/docker-compose.yml` defines `postgres`, `temporal`, `temporal-ui`, and `worker`. The `worker` service's build `context` is the **repo root** (`..` relative to `docker/`), and its `dockerfile` path is `apps/worker/Dockerfile` — this lets the Dockerfile `COPY` root `package.json`/`package-lock.json` plus only the workspace subtrees it needs (multi-stage: install deps for just the target workspace via `npm install --workspace=<pkg> --include-workspace-root`, build internal deps it depends on, then copy into a slim runner stage). Follow this same root-context pattern for any new containerized service rather than building from inside the app directory.

Root `package.json` scripts: `docker:up`, `docker:down`, plus one `docker:<service>` convenience script per buildable service (currently `docker:worker`).

## Root script conventions

- `dev` / `build`: fan out to all workspaces via `npm run <script> --workspaces --if-present`.
- `dev:<name>` / other single-target scripts: `npm run <script> -w @adaptive-streaming/<name>`.
- When you add a workspace that needs its own dev entrypoint, add a matching `dev:<name>` script at the root rather than expecting people to `cd` in.

## Temporal specifics (worker)

- `src/activities/` and `src/workflows/` are separate folders — Temporal workflows run in a deterministic sandbox and can't share arbitrary code with activities.
- Workflow code must be bundled separately: `scripts/build-workflow-bundle.js` calls `@temporalio/worker`'s `bundleWorkflowCode` over `src/workflows` and writes `dist/workflow-bundle.js`. The `build` script always runs `tsc && npm run build:workflows` — don't drop the second step when touching worker build config.

## Adding a new workspace or a new monorepo like this one

Use the **`monorepo-scaffold`** skill (`.claude/skills/monorepo-scaffold/`) rather than improvising: it encodes the three archetypes above (node service / Vite frontend / library) plus the steps to wire a new workspace into root scripts, `.env.example`, and (if needed) Docker — or to bootstrap a fresh repo with this same structure.
