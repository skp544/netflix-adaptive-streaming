---
name: monorepo-scaffold
description: Scaffold a new app or package workspace inside this npm-workspaces monorepo (Node service, Vite frontend, or library archetypes), or bootstrap a brand-new monorepo elsewhere using the same architecture. Use when the user asks to add a new workspace/app/package/service to this repo, or to create a new project/monorepo "like this one".
---

# monorepo-scaffold

Reproduces this repo's npm-workspaces conventions (documented in full in the root `CLAUDE.md` — read it first if it's present) so new workspaces, or an entirely new repo, come out consistent with `apps/api`, `apps/web`, `apps/worker`, `packages/db`, `packages/shared`.

This is a plain **npm workspaces** setup — no Turborepo/Nx/pnpm. Don't introduce one unless the user asks.

## Step 0 — figure out what's being asked

Ask yourself (or the user, if genuinely ambiguous):

1. **Add a workspace to the current repo**, or **bootstrap a new monorepo** somewhere else? If a new monorepo, confirm the target directory and the package scope to use (defaults to reusing `@adaptive-streaming` only if it's actually the same product; otherwise ask for a scope name).
2. Which **archetype**?
   - **Node service** — a long-running process with its own runtime logic (like `api`, `worker`). Compiles with `tsc` to `dist/`, runs with `node`.
   - **Vite frontend** — a browser app (like `web`). No `dist`-based `tsc` build; Vite owns bundling.
   - **Library** — pure TS consumed by other workspaces (like `shared`, `db`). Emits declarations, no runtime entrypoint.
3. Does it need a **root `.env`** variable, and/or a **Docker** service?

If the user's request already answers these (e.g. "add a new `notifications` worker" → node service, `apps/`), don't stop to ask — proceed and just confirm briefly what you did.

## Step 1 — scaffold a new workspace in THIS repo

Directory goes under `apps/<name>` (has a runtime entrypoint) or `packages/<name>` (consumed by other workspaces, no entrypoint of its own). Package name is `@adaptive-streaming/<name>` — reuse the scope actually declared by the existing workspaces (check `apps/api/package.json`'s `name` field if unsure; don't assume it matches the root `package.json`'s `name`).

Since root `package.json` already globs `apps/*` and `packages/*`, a new directory with a valid `package.json` is picked up automatically — no workspaces-array edit needed.

### 1a. Node service template

`apps/<name>/package.json`:
```json
{
  "name": "@adaptive-streaming/<name>",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "build": "tsc",
    "dev": "dotenv -e ../../.env -- concurrently --kill-others \"tsc -w\" \"nodemon --watch dist dist/index.js\"",
    "start": "dotenv -e ../../.env -- node dist/index.js"
  },
  "dependencies": {},
  "devDependencies": {
    "@types/node": "^22.10.3",
    "concurrently": "^9.1.2",
    "dotenv-cli": "^8.0.0",
    "nodemon": "^3.1.9",
    "typescript": "^5.7.2"
  }
}
```
Add `"@adaptive-streaming/<internal-dep>": "*"` to `dependencies` for any internal package it needs (e.g. `db`, `shared`), plus `dotenv` if it will load env itself (see below).

If it's simpler and doesn't need `tsc -w` live-reload (e.g. worker-style, rebuild-then-run), use `"dev": "npm run build && dotenv -e ../../.env -- node dist/index.js"` instead and drop `concurrently`/`nodemon`.

`apps/<name>/tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "commonjs",
    "lib": ["ES2022"],
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist"]
}
```

`apps/<name>/src/config/index.ts` (only if it needs env vars — mirror the double-load pattern so the compiled output also works when run directly with plain `node`, e.g. under Docker where there's no `dotenv-cli` wrapper):
```ts
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });

export const config = {
  // process.env.X || <default>, one line per variable
};
```

`apps/<name>/src/index.ts`: minimal entrypoint appropriate to what the service does.

Then, at the **repo root** `package.json`, add:
```
"dev:<name>": "npm run dev -w @adaptive-streaming/<name>",
```
(`dev` and `build` already fan out via `--workspaces --if-present`, so no change needed there.)

### 1b. Vite frontend template

Only scaffold a second frontend if the user actually wants one — this is uncommon in a project that already has `web`.

`apps/<name>/package.json`:
```json
{
  "name": "@adaptive-streaming/<name>",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "react": "^19.0.0",
    "react-dom": "^19.0.0"
  },
  "devDependencies": {
    "@types/react": "^19.0.2",
    "@types/react-dom": "^19.0.2",
    "@vitejs/plugin-react": "^4.3.4",
    "typescript": "^5.7.2",
    "vite": "^6.0.6"
  }
}
```

`apps/<name>/tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "useDefineForClassFields": true,
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "isolatedModules": true,
    "moduleDetection": "force",
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true,
    "noUncheckedSideEffectImports": true
  },
  "include": ["src"]
}
```

`apps/<name>/vite.config.ts`:
```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: <pick an unused port, e.g. 5174>,
  },
});
```
Plus an `index.html` at the workspace root (Vite convention) and `src/main.tsx`. Any env var the browser needs must use the `VITE_` prefix and go in the root `.env` — no per-app env file.

Root `package.json`: add `"dev:<name>": "npm run dev -w @adaptive-streaming/<name>"`.

### 1c. Library template

`packages/<name>/package.json`:
```json
{
  "name": "@adaptive-streaming/<name>",
  "version": "0.1.0",
  "private": true,
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "scripts": {
    "build": "tsc",
    "dev": "tsc -w"
  },
  "devDependencies": {
    "@types/node": "^22.10.3",
    "typescript": "^5.7.2"
  }
}
```

`packages/<name>/tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "commonjs",
    "lib": ["ES2022"],
    "declaration": true,
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist"]
}
```

`packages/<name>/src/index.ts`: export the package's public API.

**Important:** consumers import this package's *compiled* `dist/` output (`main`/`types` point there), not its source. After creating it, run `npm install` at the repo root (to link the new workspace) and `npm run build -w @adaptive-streaming/<name>` before any dependent workspace's `tsc`/build will resolve its types.

### 1d. Wiring after any archetype

1. From the repo root: `npm install` (registers the new workspace symlink; also installs any new deps you added to its `package.json`).
2. If it consumes `db` and/or `shared`, add `"@adaptive-streaming/db": "*"` / `"@adaptive-streaming/shared": "*"` to its `dependencies` before installing.
3. If it needs new env vars, add them to root `.env.example` with a short comment, and remind the user to add real values to their local `.env` (never write secrets into `.env.example`).
4. If it needs to run in Docker, see Step 2.
5. Update root `CLAUDE.md`'s workspace list/table if one exists, so the doc stays accurate.

## Step 2 — add a Docker service (only if needed)

Follow the existing `worker` pattern: build **context is the repo root**, `dockerfile` path points at `apps/<name>/Dockerfile`, so the Dockerfile can `COPY` the root `package.json`/`package-lock.json` plus only the subtrees it needs, then:
```
RUN npm install --workspace=@adaptive-streaming/<name> --include-workspace-root
```
Build any internal library deps inside the image before building the app itself (`npm run build -w @adaptive-streaming/<dep>`), then use a slim `node:20-bookworm-slim` runner stage that copies just `node_modules`, the built workspace dirs, and root `package.json`.

Add the service to `docker/docker-compose.yml` (context `..`, dockerfile `apps/<name>/Dockerfile`), and a `docker:<name>` convenience script to the root `package.json` mirroring `docker:worker`.

## Step 3 — bootstrap a brand-new monorepo elsewhere

Same archetypes, different starting point. In the target directory:

1. Root `package.json`:
   ```json
   {
     "name": "<project-name>",
     "version": "0.1.0",
     "private": true,
     "workspaces": ["apps/*", "packages/*"],
     "scripts": {
       "dev": "npm run dev --workspaces --if-present",
       "build": "npm run build --workspaces --if-present"
     },
     "engines": { "node": ">=20" }
   }
   ```
2. Confirm the package **scope** to use for `@<scope>/<name>` workspace names — ask the user rather than defaulting to `@adaptive-streaming`, since that scope is specific to this product.
3. Create `.env.example` (empty/commented shell to start) and `.gitignore`:
   ```
   node_modules/
   dist/
   build/
   generated/
   .env
   .env.local
   *.log
   .DS_Store
   coverage/
   ```
4. Create `docker/` (only once there's at least one service to containerize) and `scripts/` as needed.
5. Use Steps 1–2 above, with the new scope, to add the actual workspaces.
6. Write a root `CLAUDE.md` for the new repo, modeled on this repo's — architecture overview, workspace table, per-archetype conventions, env handling, docker pattern, script conventions.

## Verification

After scaffolding, always:
- Run `npm install` at the root and confirm it resolves without errors.
- Run `npm run build -w @adaptive-streaming/<name>` (or the fan-out `npm run build`) and confirm it compiles.
- For a node service with a `dev` script, do a quick `npm run dev:<name>` smoke test if practical.
- Report back concisely what was created and any manual follow-up the user still needs to do (e.g. filling in real `.env` values, running `db:generate` if Prisma models changed).
