# Engineering Memory (`Memory.md`)

> [!IMPORTANT]
> **Session Persistence Protocol:** Update `Memory.md` and `Context.md` before the end of every working session (or before approaching context/token limits) so architectural decisions, lessons learned, and progress are never lost.

---

## 1. Project Identity & Core Constraints

- **Project:** Diff-Aware Mutation Testing for JavaScript/TypeScript Pull Requests with Mutant Filtering and Review Comments
- **Team:** Batch 8 — Sri Balaji V (`231061101511`), Sudeep Krishna V (`231061101517`), Dept. of CSE
- **Guide / Coordinators:** Mrs. Menaga (Guide), Mr. Saravanan Elumalai, Dr. T Kumanan
- **Primary Base Paper:** Petrović, Ivanković, Fraser & Just, *"Practical Mutation Testing at Scale: A View from Google,"* IEEE TSE, 2021 ([practical_mutation_testing_tse_2021 BASE PAPER.pdf](./practical_mutation_testing_tse_2021%20BASE%20PAPER.pdf)).
- **Supporting Literature:** Petrović & Ivanković (ICSE-SEIP 2018), Beller et al. (Facebook, 2021), Jia & Harman (IEEE TSE 2011), Zhang et al. (ISSTA 2012), StrykerJS Incremental Mode docs.

---

## 2. Architectural Decisions Record (ADR)

| ID | Decision | Rationale | Date |
| :--- | :--- | :--- | :--- |
| **ADR-001** | Use **TypeScript Compiler API (`typescript`)** for AST parsing instead of Babel. | Natively parses `.js`, `.jsx`, `.ts`, and `.tsx` with consistent `SourceFile` line/column APIs and zero Babel plugin version drift. | 2026-12-01 |
| **ADR-002** | Use a **single-package TypeScript layout** (`src/`, `tests/`, `eval/`, `action.yml`) rather than a monorepo. | Simplifies bundling into a single GitHub Action artifact (`dist/index.js`) while maintaining strict module boundaries under `src/`. | 2026-12-01 |
| **ADR-003** | Use **JSON file store (`.diff-mutate/operator-stats.json`) + GitHub Actions Cache/Artifacts** for operator history. | Avoids external database dependencies in CI; easy to version and split chronologically (50% train / 50% test) during evaluation. | 2026-12-01 |
| **ADR-004** | Implement **recursive arid-node detection + 1-per-line cap (`arid-1-per-line`)** as default filtering strategy. | Directly mirrors Google TSE 2021 (`isArid(n)` recursive rule) to suppress logging, imports, types, and redundant mutants before test execution. | 2026-12-01 |
| **ADR-005** | Isolate parallel mutant execution in **temporary sandboxes** (symlinking `node_modules`, copying mutable source). | Prevents race conditions across worker threads and guarantees the user's primary working tree is never left dirty. | 2026-12-01 |
| **ADR-006** | Split the system into **5 Core Modules** under `src/modules/01..05` plus `src/core/` shared orchestration/types. | Directly aligns code/design boundaries with Slide 12 of the project deck (`Diff & AST Analyzer`, `Mutant Generator`, `Filtering & Operator Prioritizer`, `Coverage-Based Test Selector`, `Mutation Runner & PR Reporter`). | 2026-12-10 |

---

## 3. Base Paper & Evaluation Parameters (Quick Reference)

- **Core Operators:** `AOR`, `ROR`, `LCR`, `UOI`, `SBR`, plus `BOUNDARY` / conditional variants.
- **Cold-Start Operator Ranking:** Initialized from Petrović et al. (IEEE TSE 2021) industrial survivability/productivity data; updated chronologically on the first 50% of PRs and evaluated on the remaining 50%.
- **Evaluation Targets ($N=8$ repos: 3 small $<10\text{k}$ LOC, 3 medium, 2 large; $\ge 80\%$ coverage; $<10\text{m}$ suite):**
  - **H1:** $\ge 70\%$ median runtime reduction vs. full mutation run on changed lines.
  - **H2:** $\ge 85\%$ unfiltered survivor recall on changed lines.
  - **H3:** Median $\le 10$ inline comments per PR.
  - **H4:** Filtered comments rated more useful than random unfiltered survivors (6–10 participants, 10–15 comments each, 1–5 scale).

---

## 4. Coding & Documentation Conventions

- **TypeScript:** Strict mode (`"strict": true`), explicit domain types in `src/core/types/domain.ts`.
- **Tests:** Vitest for unit and integration tests under `tests/`.
- **Determinism:** Mutant IDs must be deterministic hashes of `(filePath, startOffset, endOffset, operator, replacementText)`.
- **Documentation Integrity:** Keep `PRD.md`, `Architecture.md`, `Memory.md`, and `Context.md` synchronized whenever design or scope changes.

---

## 5. Session Log

### Session 1 — 2026-12-01
- **Analyzed** all existing project proposals, abstracts, presentations, and the IEEE TSE 2021 base paper.
- **Designed** the repository structure and system architecture.
- **Created** `PRD.md`, `Architecture.md`, `Memory.md`, and `Context.md` prior to writing any code.
- **Inspected** installed StarUML 7.1.0 (`C:\Program Files\StarUML\resources\app.asar`) metamodels (`uml/metamodel.json`, `erd/metamodel.json`) and generated an editable 8-diagram UML 2.x + ERD project at `docs/staruml/Project-UML.mdj`, along with `docs/staruml/analysis-report.md` and `docs/staruml/README.md`.
- **Validated** `Project-UML.mdj` JSON integrity (`1,128` unique `_id`s, `2,367` `$ref`s, `0` missing/duplicate refs). Headless `StarUML.exe image` PNG export did not produce files in `docs/staruml/exports/`, so GUI visual verification remains pending.
- **Fixed** text/label overlaps in `Sequence Diagram`, `State Machine Diagram`, and `Deployment Diagram` in `docs/staruml/Project-UML.mdj` (computed per-edge `points` and `nameLabel` coordinates, widened lifeline/state spacing, and placed `GitHub Cloud Platform` between the workstation and runner nodes) while keeping `Class Diagram` unchanged (`SHA-256` prefix `bc8d900d7a00`).

### Session 2 — 2026-12-10
- **Refactored** `Architecture.md` (v1.1) to formally split the project into **5 Core Modules** (`01-diff-ast`, `02-mutant-generator`, `03-filter-prioritizer`, `04-test-selector`, `05-runner-reporter`) under `src/modules/` plus shared `src/core/`, without writing any source code (still in design phase).
- **Updated** `Memory.md` (added `ADR-006`) and `Context.md`.
- **Initialized** Git repository on `main` with `.gitignore` and pushed all design documents, proposals, base paper, and StarUML models to `https://github.com/su-dee/mutation-testing.git`.

### Session 3 — 2026-12-10
- **Fixed** stale hardcoded links in `Context.md`, `Memory.md`, and `docs/staruml/analysis-report.md`, and synced `docs/staruml/Project-UML.mdj` component/artifact labels with `src/core/` and `src/modules/01..05`.
- **Scaffolded** Phase 1 (`package.json`, `tsconfig.json`, `vitest.config.ts`, `src/core/types/domain.ts`, `src/core/config/schema.ts`, `src/core/config/loader.ts`).
- **Implemented** Module 1 (`src/modules/01-diff-ast/`: `gitDiff.ts`, `fileFilter.ts`, `astParser.ts`, `lineMapper.ts`, `index.ts`) with 13 passing tests under `tests/unit/01-diff-ast/`.
- **Implemented** Module 2 (`src/modules/02-mutant-generator/`: `operators/{types,aor,ror,lcr,uoi,sbr,boundary}.ts`, `registry.ts`, `generator.ts`, `index.ts`) with 8 new tests (21 total passing) under `tests/unit/02-mutant-generator/`.
- **Implemented** Module 3 (`src/modules/03-filter-prioritizer/`: `aridDetector.ts`, `deduplicator.ts`, `coldStart.ts`, `historyStore.ts`, `prioritizer.ts`, `index.ts`) with 7 new tests (28 total passing) under `tests/unit/03-filter-prioritizer/`.
