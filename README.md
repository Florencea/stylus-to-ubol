# stylus-to-ubol

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

A zero-build, zero-runtime-dependency, pure client-side one-way compiler converting Stylus export JSON into uBlock Origin Lite (uBOL) configuration JSON (`my-ubol-settings.json`).

**Live Deployment**: [https://florencea.github.io/stylus-to-ubol/](https://florencea.github.io/stylus-to-ubol/)

## Core Deliverables

1. **Unidirectional Compilation Pipeline**
   - Stylus JSON export is the sole Single Source of Truth (SSOT).
   - Strictly one-way conversion: Stylus JSON compiles directly to uBOL JSON configuration backups (`my-ubol-settings.json`).
   - Zero intermediate `.css` file persistence on disk; all CSS parsing, validation, and rule synthesis run in-memory using zero-dependency ES2024 modules (`src/css-parser.js`, `src/validate.js`, `src/compiler.js`).
   - Strict CSS subset parser reports exact style name, section number, domain, line, column, and code snippet when encountering malformed CSS, CSS nesting, or unsupported `@`-rules so issues can be corrected directly in Stylus.

2. **Static Client-Side Interface (`src/index.html`)**
   - Served directly from `src/` with zero bundler or build step (source directory is the deployed GitHub Pages artifact).
   - Centered card interface for uploading `stylus.json` via file selection or drag-and-drop.
   - Optional base uBlock configuration upload (`ublock-config.json` or `my-ubol-settings.json`) with browser `localStorage` caching, allowing users to preserve custom settings while replacing filter rules.
   - Instant in-browser AST transformation and rule compilation.
   - Real-time conversion statistics display:
     - **Target Domains**: Unique hostnames targeted by the rules.
     - **Hide Rules**: Pure cosmetic hide selectors (`display: none !important`).
     - **Style Rules**: Declarative style injection rules (`:style(...)`).
     - **Base Settings**: Status indicator reflecting default, cached, or uploaded configuration.
   - Single one-click download button for `my-ubol-settings.json`.
   - Explicit error alert panel showing actionable JSON structure errors or CSS syntax diagnostics with exact line and column indicators.

## Architecture & Specifications

### 1. Data Contract

Validated at runtime by `parseUbolConfig` (`src/validate.js`):

- **`customFilters`**: Pure cosmetic hide rules, grouped by hostname: `[domain, [selector1, selector2, ...]]`.
- **`sandboxFilters`**: Style injection rules containing `:style(...)`, formatted as standard uBO filter strings: `domain##selector:style(...)`.
- **Global Generic Rules**: Rules with empty domains or `*` use `*` domain in `customFilters` and `*##` prefix in `sandboxFilters`.

### 2. Project Structure

```text
stylus-to-ubol/
├── .agents/
│   └── rules/             # Domain-specific modular rules (compiler, testing)
├── .github/
│   └── workflows/
│       └── deploy.yml     # Direct GitHub Pages deployment of src/ (no build)
├── scripts/
│   └── serve.js           # Node built-in static server serving src/ directly
├── src/                   # Unified source & deployed static site directory
│   ├── index.html         # Client-side interface with native ES modules
│   ├── favicon.svg        # Application icon
│   ├── style.css          # Minimalist UI stylesheet
│   ├── main.js            # UI event controller & state coordination
│   ├── ui/                # Browser DOM query, download & rendering modules
│   ├── compiler.js        # High-level compiler API & stats entry
│   ├── compiler/          # Stylus rule extraction & uBO rule synthesis
│   ├── css-parser.js      # Zero-dependency strict CSS parser entry
│   ├── css-parser/        # Modular CSS cursor, declarations, rules & diagnostics
│   ├── storage.js         # Browser localStorage persistence
│   └── validate.js        # Zero-dependency fail-fast runtime data validators
├── test/
│   ├── css-parser.test.js         # node:test unit tests for CSS parser & line errors
│   ├── compiler-rules.test.js     # node:test unit tests for AST & uBO rule synthesis
│   ├── compiler-pipeline.test.js  # node:test unit tests for pipeline, stats & contracts
│   ├── storage.test.js            # node:test unit tests for storage persistence
│   └── e2e/
│       ├── harness.js             # Shared static server & Chromium harness
│       ├── conversion.test.js     # Playwright E2E tests for conversion & errors
│       └── base-config.test.js    # Playwright E2E tests for base config & cache
├── .npmrc                 # Strict npm supply-chain & lockfile configuration
├── .oxlintrc.json         # Strict category-driven Oxlint ES2024 configuration
├── .prettierignore        # Prettier ignore patterns
├── package-lock.json      # Exact npm devDependencies lockfile
└── package.json           # Shared dev/test scripts (0 runtime dependencies)
```

## Quick Start

### Prerequisites

- Node.js Active LTS (validated against devDependency `engines` ranges via `.npmrc` `engine-strict=true`)
- `npm`

```bash
npm ci
npm run dev
```

## Verification Gates

The project enforces a strict `.npmrc` policy (`ignore-scripts=true`, `save-exact=true`, `install-strategy=linked`, `min-release-age=7`, `strict-peer-deps=true`, `engine-strict=true`) and provides shared human/agent verification workflows:

### Inner Loop: Static & Unit Checks

```bash
npm run lint && npm run format:check
npm run test:unit
```

Executes Oxlint (`--deny-warnings`, 5 strict native categories at `error` severity with zero rule overrides, `es2024` baseline), Prettier formatting check, and Node built-in `node:test` unit tests.

### Complete Verification Gate (`verify`)

```bash
npm run verify
```

Executes:

1. `lint` (Oxlint, `--deny-warnings`)
2. `format:check` (Prettier formatting check)
3. `npm test` (`node:test` unit suite + Playwright Chromium E2E tests directly against `src/`)

### Deployment Workflow

- **GitHub Pages Deployment (`.github/workflows/deploy.yml`)**: Runs on `push` to `main` or manual `workflow_dispatch` on `ubuntu-24.04`. Uploads `src/` directly via `actions/upload-pages-artifact` and deploys with `actions/deploy-pages` (no Node.js setup or build step required).
- **Workflow Syntax Linting**: Validate `.github/workflows/*.yml` locally with `npm run lint:ci` (`actionlint`) before staging changes.

## Available Commands & Scripts

| Script                 | Description                                                      |
| :--------------------- | :--------------------------------------------------------------- |
| `npm run dev`          | Serve `src/` directly via Node built-in HTTP server              |
| `npm run lint`         | Run strict Oxlint checks (`--deny-warnings`)                     |
| `npm run lint:fix`     | Run Oxlint auto-fix                                              |
| `npm run lint:ci`      | Check GitHub Actions workflows with `actionlint`                 |
| `npm run format`       | Format files with Prettier                                       |
| `npm run format:check` | Verify formatting with Prettier                                  |
| `npm test`             | Run all unit and Playwright E2E test suites                      |
| `npm run test:unit`    | Run `node:test` unit tests                                       |
| `npm run test:e2e`     | Run native Playwright Chromium E2E tests directly against `src/` |
| `npm run test:setup`   | Install Playwright Chromium browser binaries                     |
| `npm run verify`       | Complete verification gate (lint, format, unit & E2E tests)      |

## Guidelines

For strict agent development guidelines, architectural rules, and verification standards, see [AGENTS.md](AGENTS.md).
