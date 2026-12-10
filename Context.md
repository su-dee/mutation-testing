# Project Context (`Context.md`)

> [!IMPORTANT]
> **Session Persistence Protocol:** Update `Context.md` and `Memory.md` before the end of every working session (or before approaching context/token limits).

---

## 1. Current Project State

- **Active Phase:** Phase 1 & Module 1 (**Complete — Scaffolding, Core Types/Config, and `01-diff-ast`**)
- **Next Phase:** Module 2 (`src/modules/02-mutant-generator/`) & Module 3 (`src/modules/03-filter-prioritizer/`)
- **Code Status:** Core scaffolding (`package.json`, `tsconfig.json`, `vitest.config.ts`, `src/core/types/domain.ts`, `src/core/config/`) and Module 1 (`src/modules/01-diff-ast/`) implemented with 13 passing unit/integration tests.
- **Last Updated:** 2026-12-10T20:02:00+05:30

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

1. Implement **Module 2** (`src/modules/02-mutant-generator/`) with unit tests (`AOR`, `ROR`, `LCR`, `UOI`, `SBR`, `BOUNDARY` + deterministic SHA-256 IDs).
2. Implement **Module 3** (`src/modules/03-filter-prioritizer/`) with unit tests (recursive arid-node detector, deduplicator, Google TSE 2021 cold start, history store, per-line cap).
3. Implement **Module 4** (`src/modules/04-test-selector/`) and **Module 5** (`src/modules/05-runner-reporter/`) with unit & integration tests.
4. Wire `src/core/engine.ts`, `src/core/cli.ts`, and `src/core/index.ts`.

---

## 5. Open Questions / Risks to Track

- **Per-test coverage performance:** Collecting per-test line coverage in Jest/Vitest on large repos can be slow if run naively per test file; benchmark `--findRelatedTests` / `vitest related` vs. per-test V8/Istanbul coverage maps early in Phase 2.
- **Node.js / Git availability check:** Verify local `node -v` and `git --version` in the workspace before scaffolding `package.json`.
