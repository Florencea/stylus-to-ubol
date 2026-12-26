# Agent Development Guidelines (`stylus-to-ubol`)

Stylus JSON to uBOL JSON compiler. Universal CLI, `.npmrc`, CI, and Git guardrails come from `common-modern-tools`.

## 1. Architecture Map

- `src/index.html`: Client-side UI (`src/` is the GitHub Pages deploy artifact)
- `src/css-parser.js`, `src/css-parser/`: Zero-dependency strict CSS subset parser with line/column diagnostics
- `src/validate.js`: Zero-dependency ES2024 fail-fast runtime data contract validators
- `src/compiler.js`, `src/compiler/`: Rules splitting, `@media` synthesis, base config merge, stats
- `src/storage.js`: Browser `localStorage` persistence with contract validation
- `src/main.js`, `src/ui/`, `src/style.css`: Converter controller, DOM guards, rendering, and stylesheet
- `scripts/serve.js`: Node built-in static HTTP server serving `src/` directly
- `test/`: `node:test` unit suite & direct Playwright Chromium E2E
- `.agents/rules/`: Domain rules (`compiler`, `testing`)

## 2. Core Invariants

- **One-Way SSOT**: Stylus JSON export is the sole SSOT, compiling strictly one-way to uBOL JSON (`my-ubol-settings.json`). Never persist intermediate `.css` files to disk.
- **Zero Build & Zero Runtime Dependencies**: `src/` is both source and deployed GitHub Pages artifact (no bundler, no `dist/`, zero `dependencies`). Browser modules load via relative ESM paths and `<link rel="modulepreload">`.
- **Rules Splitting**: `customFilters` for pure cosmetic hide rules; `sandboxFilters` for `:style(...)` injections.
- **Headless Compiler Core**: Keep `src/compiler.js`, `src/compiler/**/*.js`, `src/css-parser.js`, `src/css-parser/**/*.js`, and `src/validate.js` free of DOM/browser globals (`es2024` only, enforced by Oxlint).
- **Strict ES2024 & Contracts**: Enforce external/public API contracts via `src/validate.js` (`ValidationError`, `safeParse*`) and reject malformed/unsupported CSS in `src/css-parser.js` with `CssParseError` (style name, section index, domain, line, column, snippet). Oxlint (`.oxlintrc.json`) enables `correctness`, `suspicious`, `pedantic`, `perf`, and `nursery` as `error` with zero rule overrides.

## 3. Shared Commands

- **Dev Server**: `npm run dev` (serves `src/` directly)
- **Static Checks**: `npm run lint && npm run format:check` (fix: `npm run lint:fix && npm run format`)
- **Tests**: `npm run test:unit`, `npm run test:e2e` (directly against `src/`)
- **Full Gate (DoD)**: `npm run verify` (`lint`, `format:check`, `npm test`)
- **CI Lint**: `npm run lint:ci` (`actionlint`)
