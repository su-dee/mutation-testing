# Project Context (`Context.md`)

> [!IMPORTANT]
> **Session Persistence Protocol:** Update `Context.md` and `Memory.md` before the end of every working session (or before approaching context/token limits).

---

## 1. Current Project State

- **Active Phase:** Module 3 (**Complete — `03-filter-prioritizer`**)
- **Next Phase:** Module 4 (`src/modules/04-test-selector/`) & Module 5 (`src/modules/05-runner-reporter/`)
- **Code Status:** Core scaffolding and Modules 1–3 (`01-diff-ast`, `02-mutant-generator`, `03-filter-prioritizer`) implemented with 28 passing unit/integration tests.
- **Last Updated:** 2026-12-10T21:02:00+05:30

---

## 2. Completed Artifacts

- [PRD.md](./PRD.md) — Product requirements, FR-1 to FR-7, NFR-1 to NFR-5, evaluation hypotheses H1–H4.
- [Architecture.md](./Architecture.md) — Repository structure, pipeline diagram, TypeScript domain models, module specs, and evaluation harness design.
- [Memory.md](./Memory.md) — Architectural Decision Records (ADR-001 to ADR-006), base-paper parameters, and session log.
- [Context.md](./Context.md) — Current project state tracker.
- [docs/staruml/Project-UML.mdj](./docs/staruml/Project-UML.mdj) — Editable StarUML 7.1.0 project with 8 UML 2.x / ERD diagrams.
- [docs/staruml/analysis-report.md](./docs/staruml/analysis-report.md) & [docs/staruml/README.md](./docs/staruml/README.md).

---

## 3. Environment & Tooling

- **OS:** Windows
- **Git Remote:** `origin` -> `https://github.com/su-dee/mutation-testing.git` (`main` branch)
- **Workspace:** Repository root (`mutation-testing`)
- **Target Runtime:** Node.js 18+, TypeScript 5.x, Vitest, Jest (as target repo test runner), `@actions/core`, `@actions/github`.

---

## 4. Immediate Next Steps (When Resuming)

1. Implement **Module 4** (`src/modules/04-test-selector/`) with unit tests (Jest/Vitest per-test coverage collection, line-to-test mapping, fallback, `NO_COVERAGE`).
2. Implement **Module 5** (`src/modules/05-runner-reporter/`) with unit & integration tests (parallel sandbox worker pool, timeouts, scoring, GitHub PR reporter, JSON reporter).
3. Wire `src/core/engine.ts`, `src/core/cli.ts`, and `src/core/index.ts`.

---

## 5. Open Questions / Risks to Track

- **Per-test coverage performance:** Collecting per-test line coverage in Jest/Vitest on large repos can be slow if run naively per test file; benchmark `--findRelatedTests` / `vitest related` vs. per-test V8/Istanbul coverage maps early in Phase 2.
- **Node.js / Git availability check:** Verify local `node -v` and `git --version` in the workspace before scaffolding `package.json`.
