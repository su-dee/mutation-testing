# Project Context (`Context.md`)

> [!IMPORTANT]
> **Session Persistence Protocol:** Update `Context.md` and `Memory.md` before the end of every working session (or before approaching context/token limits).

---

## 1. Current Project State

- **Active Phase:** Phase 0 — System Design & Documentation (**Complete — 5-Module Architecture**)
- **Next Phase:** Phase 1 — Project Scaffolding & Core Types (`package.json`, `tsconfig.json`, `vitest.config.ts`, `src/core/types/domain.ts`, `src/core/config/`)
- **Code Status:** No source code written yet (intentional — still in design phase).
- **Last Updated:** 2026-12-10T10:49:00+05:30

---

## 2. Completed Artifacts

- [PRD.md](file:///C:/Users/sukri/Desktop/Sudee/SEM%207/final-year-project/PRD.md) — Product requirements, FR-1 to FR-7, NFR-1 to NFR-5, evaluation hypotheses H1–H4.
- [Architecture.md](file:///C:/Users/sukri/Desktop/Sudee/SEM%207/final-year-project/Architecture.md) — Repository structure, pipeline diagram, TypeScript domain models, module specs, and evaluation harness design.
- [Memory.md](file:///C:/Users/sukri/Desktop/Sudee/SEM%207/final-year-project/Memory.md) — Architectural Decision Records (ADR-001 to ADR-005), base-paper parameters, and session log.
- [Context.md](file:///C:/Users/sukri/Desktop/Sudee/SEM%207/final-year-project/Context.md) — Current project state tracker.
- [docs/staruml/Project-UML.mdj](file:///C:/Users/sukri/Desktop/Sudee/SEM%207/final-year-project/docs/staruml/Project-UML.mdj) — Editable StarUML 7.1.0 project with 8 UML 2.x / ERD diagrams.
- [docs/staruml/analysis-report.md](file:///C:/Users/sukri/Desktop/Sudee/SEM%207/final-year-project/docs/staruml/analysis-report.md) & [docs/staruml/README.md](file:///C:/Users/sukri/Desktop/Sudee/SEM%207/final-year-project/docs/staruml/README.md).

---

## 3. Environment & Tooling

- **OS:** Windows
- **Git Remote:** `origin` -> `https://github.com/su-dee/mutation-testing.git` (`main` branch)
- **Workspace:** `C:\Users\sukri\Desktop\Sudee\SEM 7\final-year-project`
- **Target Runtime:** Node.js 18+, TypeScript 5.x, Vitest, Jest (as target repo test runner), `@actions/core`, `@actions/github`.

---

## 4. Immediate Next Steps (When Resuming)

1. Review the 5-module design in `Architecture.md` (v1.1) and `PRD.md` before starting implementation.
2. Initialize `package.json`, `tsconfig.json`, and `vitest.config.ts` (Phase 1).
3. Implement `src/core/types/domain.ts` and `src/core/config/` (config schema & loader).
4. Implement **Module 1** (`src/modules/01-diff-ast/`) with unit tests.
5. Implement **Module 2** (`src/modules/02-mutant-generator/`) and **Module 3** (`src/modules/03-filter-prioritizer/`) with unit tests.
6. Implement **Module 4** (`src/modules/04-test-selector/`) and **Module 5** (`src/modules/05-runner-reporter/`) with unit & integration tests.

---

## 5. Open Questions / Risks to Track

- **Per-test coverage performance:** Collecting per-test line coverage in Jest/Vitest on large repos can be slow if run naively per test file; benchmark `--findRelatedTests` / `vitest related` vs. per-test V8/Istanbul coverage maps early in Phase 2.
- **Node.js / Git availability check:** Verify local `node -v` and `git --version` in the workspace before scaffolding `package.json`.
