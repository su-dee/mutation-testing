# System Architecture

**Project:** Diff-Aware Mutation Testing for JS/TS Pull Requests  
**Version:** 1.1 (5-Module Design Phase)  
**Last Updated:** 2026-12-10

---

## 1. Architectural Goals & Principles

1. **5-Module Separation of Concerns:** Structure the entire engine into five cohesive, independently testable modules matching the project specification (`Diff & AST Analyzer`, `Mutant Generator`, `Filtering & Operator Prioritizer`, `Coverage-Based Test Selector`, and `Mutation Runner & PR Reporter`).
2. **Line-Level Diff Precision:** Mutate only AST nodes intersecting added or modified lines in a PR diff, rather than entire files (unlike file-level incremental tools).
3. **Noise-First Suppression:** Filter arid AST nodes and enforce per-line caps *before* test execution to save both CI compute and reviewer cognitive load.
4. **Coverage-Guided Test Selection:** Execute only the tests that actually exercise each mutated line, falling back conservatively when per-test coverage is unavailable.
5. **Workspace Safety & Dual Entrypoint:** Run mutants in isolated temporary sandboxes and share one core engine between the **GitHub Action** (`src/core/index.ts`) and **Local CLI / Evaluation Runner** (`src/core/cli.ts`).

---

## 2. Five-Module Overview

| Module | Name | Directory | Primary Responsibility | Output Contract |
| :--- | :--- | :--- | :--- | :--- |
| **Module 1** | **Diff & AST Analyzer** | `src/modules/01-diff-ast/` | Parse PR unified diffs, filter `.js/.jsx/.ts/.tsx` files, build TS Compiler API ASTs, and map changed lines to executable AST nodes. | `ChangedFileAst[]` (`ChangedRange[]` + eligible AST nodes) |
| **Module 2** | **Mutant Generator** | `src/modules/02-mutant-generator/` | Apply `AOR`, `ROR`, `LCR`, `UOI`, `SBR`, and `BOUNDARY` operators only on eligible changed-line AST nodes and assign deterministic IDs. | `Mutant[]` (raw candidates) |
| **Module 3** | **Filtering & Operator Prioritizer** | `src/modules/03-filter-prioritizer/` | Prune arid AST nodes, deduplicate mutants, load/update historical operator weights (Google TSE 2021 cold start), and apply per-line cap. | `Mutant[]` (filtered & ranked) |
| **Module 4** | **Coverage-Based Test Selector** | `src/modules/04-test-selector/` | Collect per-test line coverage (Jest/Vitest), map each mutant's line to covering tests with conservative fallback, and flag `NO_COVERAGE`. | `MutantExecutionPlan[]` |
| **Module 5** | **Mutation Runner & PR Reporter** | `src/modules/05-runner-reporter/` | Execute selected tests in parallel isolated sandboxes with timeouts, classify outcomes, compute mutation score, and post GitHub PR comments/checks. | `PRReport` + PR Review + updated `OperatorStats[]` |

---

## 3. Repository Structure

```text
final-year-project/
├── .github/
│   └── workflows/
│       └── ci.yml                          # Build, lint, unit tests, and self-test action
├── docs/
│   └── staruml/                            # Editable StarUML 7.1.0 project & analysis report
├── src/
│   ├── core/                               # Shared orchestration, entrypoints, config & types
│   │   ├── index.ts                        # GitHub Action entrypoint (@actions/core, @actions/github)
│   │   ├── cli.ts                          # Local CLI entrypoint (local diffs & eval harness)
│   │   ├── engine.ts                       # 5-module pipeline orchestrator
│   │   ├── config/
│   │   │   ├── schema.ts                   # Validated config schema & defaults
│   │   │   └── loader.ts                   # Merges action inputs, .diff-mutaterc.json, CLI flags
│   │   └── types/
│   │       └── domain.ts                   # Shared interfaces across all 5 modules
│   └── modules/
│       ├── 01-diff-ast/                    # MODULE 1: Diff & AST Analyzer
│       │   ├── gitDiff.ts                  # Runs git diff & parses unified diff hunks
│       │   ├── fileFilter.ts               # Keeps .js/.jsx/.ts/.tsx; excludes tests/lockfiles/docs
│       │   ├── astParser.ts                # TS Compiler API parser (ts.createSourceFile)
│       │   └── lineMapper.ts               # Maps changed line ranges -> eligible AST nodes
│       ├── 02-mutant-generator/            # MODULE 2: Mutant Generator
│       │   ├── registry.ts                 # Operator registry (AOR, ROR, LCR, UOI, SBR, BOUNDARY)
│       │   ├── operators/                  # Individual AST mutation operator implementations
│       │   └── generator.ts                # Produces Mutant[] with deterministic SHA-256 IDs
│       ├── 03-filter-prioritizer/          # MODULE 3: Filtering & Operator Prioritizer
│       │   ├── aridDetector.ts             # Recursive arid-node rules + JS/TS expert heuristics
│       │   ├── deduplicator.ts             # Removes identical source-text mutants
│       │   ├── prioritizer.ts              # Ranks operators & enforces per-line cap (default 1)
│       │   ├── coldStart.ts                # Google TSE 2021 initial operator weights
│       │   └── historyStore.ts             # Reads/updates .diff-mutate/operator-stats.json
│       ├── 04-test-selector/               # MODULE 4: Coverage-Based Test Selector
│       │   ├── coverageCollector.ts        # Runs Jest/Vitest per-test coverage collection
│       │   └── testSelector.ts             # Maps (file, line) -> testFile[] with fallback
│       └── 05-runner-reporter/             # MODULE 5: Mutation Runner & PR Reporter
│           ├── sandbox.ts                  # Isolated temp workspace / copy-on-write applicator
│           ├── workerPool.ts               # Parallel worker pool (worker_threads / child_process)
│           ├── executor.ts                 # Runs Jest/Vitest on selected tests with timeout
│           ├── scorer.ts                   # Computes changed-code mutation score & metrics
│           ├── githubReporter.ts           # Posts inline PR comments & summary via REST API
│           └── jsonReporter.ts             # Emits structured JSON report for CLI & evaluation
├── eval/                                   # Evaluation harness (H1-H4 experiments)
│   ├── replay.ts                           # Replays merged PRs from target repos
│   ├── baselines/
│   │   ├── fullRun.ts                      # Full mutation baseline restricted to changed lines
│   │   └── strykerIncremental.ts           # StrykerJS incremental mode baseline wrapper
│   ├── ablations.ts                        # Ablations (no filter / no test selection / no ranking)
│   └── metrics.ts                          # Runtime, recall, comment count, mutation score
├── tests/
│   ├── unit/                               # Unit tests mirrored per module (01..05)
│   ├── integration/                        # End-to-end 5-module pipeline tests (Jest & Vitest)
│   └── fixtures/                           # Sample JS/TS mini-repositories
├── action.yml                              # GitHub Action definition (inputs, outputs, dist/index.js)
├── package.json
├── tsconfig.json
├── PRD.md
├── Architecture.md
├── Memory.md
└── Context.md
```

---

## 4. End-to-End 5-Module Pipeline & Data Flow

```mermaid
flowchart TD
    Trigger([PR Event / Local CLI]) --> Core[Core Orchestrator & Config]

    subgraph M1[Module 1: Diff & AST Analyzer]
        M1A[Git Unified Diff + File Filter] --> M1B[TS Compiler API AST + Line Mapper]
    end

    subgraph M2[Module 2: Mutant Generator]
        M2A[Apply AOR, ROR, LCR, UOI, SBR, BOUNDARY on Eligible Nodes]
    end

    subgraph M3[Module 3: Filtering & Operator Prioritizer]
        M3A[Recursive Arid-Node Suppression + Deduplication] --> M3B[Operator Ranking + Per-Line Cap]
        M3C[(Operator History Store)] <--> M3B
    end

    subgraph M4[Module 4: Coverage-Based Test Selector]
        M4A[Per-Test Coverage Collector: Jest / Vitest] --> M4B[Line-to-Test Selector + Fallback]
    end

    subgraph M5[Module 5: Mutation Runner & PR Reporter]
        M5A[Parallel Sandbox Worker Pool + Timeout] --> M5B[Score Calculator & Outcome Classifier]
        M5B --> M5C[GitHub PR Inline Comments + Summary / JSON Report]
    end

    Core --> M1
    M1 --> M2
    M2 --> M3
    Core --> M4
    M3 --> M5
    M4 --> M5
    M5B -.->|Update Operator Stats| M3C
```

---

## 5. Core Domain Models (`src/core/types/domain.ts`)

```typescript
export type OperatorId = 'AOR' | 'ROR' | 'LCR' | 'UOI' | 'SBR' | 'BOUNDARY';

export interface ChangedRange {
  filePath: string;       // Repo-relative POSIX path
  startLine: number;      // 1-indexed inclusive
  endLine: number;        // 1-indexed inclusive
}

export interface Mutant {
  id: string;             // Deterministic SHA-256 prefix of (filePath, start, end, operator, replacement)
  filePath: string;
  line: number;           // Primary 1-indexed line for coverage & PR comment placement
  column: number;
  startOffset: number;    // UTF-16 character offset in original source
  endOffset: number;
  operator: OperatorId;
  originalText: string;
  replacementText: string;
  nodeKind: string;       // TS SyntaxKind name (e.g., 'BinaryExpression', 'IfStatement')
  priorityScore: number;  // Assigned by Module 3 (OperatorPrioritizer)
}

export interface MutantExecutionPlan {
  mutant: Mutant;
  selectedTests: string[];
  selectionMode: 'per_test_line' | 'file_related_fallback' | 'full_suite_fallback' | 'uncovered';
}

export type MutantStatus = 'KILLED' | 'SURVIVED' | 'TIMEOUT' | 'ERROR' | 'NO_COVERAGE';

export interface MutantResult {
  mutant: Mutant;
  status: MutantStatus;
  selectedTests: string[];
  killedBy?: string;      // First failing test file/name
  durationMs: number;
  errorMessage?: string;
}

export interface OperatorStats {
  operator: OperatorId;
  generated: number;
  killed: number;
  survived: number;
  usefulFeedbackCount: number;    // From developer/historical labels
  unproductiveCount: number;
  weight: number;                 // Computed priority weight in [0, 1]
}

export interface PRReport {
  mutationScore: number;          // (killed / (killed + survived)) * 100
  totalGenerated: number;
  totalFilteredOut: number;
  totalExecuted: number;
  killed: number;
  survived: number;
  timeouts: number;
  noCoverage: number;
  durationMs: number;
  inlineComments: MutantResult[]; // Capped & ranked surviving mutants
}
```

---

## 6. Detailed 5-Module Design

### 6.1 Module 1 — Diff & AST Analyzer (`src/modules/01-diff-ast/`)
- **Interface:** `analyzeDiffAndAst(baseSha, headSha, config) -> Promise<ChangedFileAst[]>`
- **Responsibilities:**
  1. **Unified Diff Parsing (`gitDiff.ts`):** Executes `git diff --unified=0 <baseSha>...<headSha>` and parses `@@ -a,b +c,d @@` hunks. Retains only added/modified line ranges (`+c,d`); pure deletions (`d === 0`) produce no mutant targets.
  2. **File Filtering (`fileFilter.ts`):** Keeps `.js`, `.jsx`, `.ts`, `.tsx`. Excludes test files (`*.test.*`, `*.spec.*`, `__tests__/**`), lockfiles, docs, config files, and user-ignored globs.
  3. **AST Parsing (`astParser.ts`):** Uses `ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true, scriptKind)` to parse all 4 JS/TS extensions uniformly without requiring full `tsconfig` type-checking per mutant.
  4. **Line-to-Node Mapping (`lineMapper.ts`):** Uses `sourceFile.getLineAndCharacterOfPosition()` to find executable AST nodes intersecting `ChangedRange[]`, automatically skipping TypeScript type-only syntax (`InterfaceDeclaration`, `TypeAliasDeclaration`, `TypeReferenceNode`, `AsExpression` type arguments, `DeclareKeyword`).

### 6.2 Module 2 — Mutant Generator (`src/modules/02-mutant-generator/`)
- **Interface:** `generateMutants(targets: ChangedFileAst[], operators: OperatorId[]) -> Mutant[]`
- **Responsibilities:**
  1. **Operator Registry (`registry.ts`, `operators/`):** Applies standard JS/TS operators (`AOR`, `ROR`, `LCR`, `UOI`, `SBR`, `BOUNDARY`) strictly to eligible changed-line AST nodes from Module 1.
  2. **Deterministic ID & Patch Generation (`generator.ts`):** Records exact UTF-16 `[startOffset, endOffset)`, `originalText`, `replacementText`, 1-indexed `line`/`column`, and deterministic SHA-256 `id`.

### 6.3 Module 3 — Filtering & Operator Prioritizer (`src/modules/03-filter-prioritizer/`)
- **Interface:** `filterAndPrioritize(mutants: Mutant[], config) -> Promise<FilterResult>`
- **Responsibilities:**
  1. **Recursive Arid-Node Detection (`aridDetector.ts`):** Implements the Petrović et al. (IEEE TSE 2021) recursive rule:
     $$\text{isArid}(n) = \text{isExpertArid}(n) \lor \big(\text{hasChildren}(n) \land \forall c \in \text{children}(n): \text{isArid}(c)\big)$$
     Suppresses logging/telemetry (`console.*`, `logger.*`, `winston.*`, `pino.*`), module plumbing (`import`/`export`/`require`), error-message strings, and trivial/equivalent/redundant expressions.
  2. **Deduplication (`deduplicator.ts`):** Removes identical mutants keyed by `(filePath, startOffset, endOffset, replacementText)`.
  3. **Operator Prioritization & Per-Line Cap (`prioritizer.ts`, `coldStart.ts`, `historyStore.ts`):** Loads weights from `.diff-mutate/operator-stats.json` (cold-started from Google TSE 2021 data), sorts candidates per line by `(operatorWeight, nodeSpecificity)`, and truncates to `maxMutantsPerLine` (default: `1`, matching `arid-1-per-line`). Exposes `recordRunOutcome(results)` to update historical operator stats.

### 6.4 Module 4 — Coverage-Based Test Selector (`src/modules/04-test-selector/`)
- **Interface:** `selectCoveringTests(mutants: Mutant[], config) -> Promise<MutantExecutionPlan[]>`
- **Responsibilities:**
  1. **Per-Test Coverage Collection (`coverageCollector.ts`):** Runs Jest (`--coverage --coverageReporters=json`) or Vitest (`--coverage --coverage.reporter=json`) to build a `(filePath, line) -> testFile[]` index plus baseline test durations.
  2. **Selection & Conservative Fallback (`testSelector.ts`):**
     - **Primary:** Selects only test files covering `(mutant.filePath, mutant.line)`.
     - **Fallback:** Falls back to file-level test dependency mapping (`--findRelatedTests` / `vitest related`) when line-level mapping is unavailable, and to the full suite if file-level mapping fails.
     - **Uncovered Lines:** Marks lines with `0` covering tests as `selectionMode: 'uncovered'` so Module 5 classifies them as `NO_COVERAGE` without wasting a test run.

### 6.5 Module 5 — Mutation Runner & PR Reporter (`src/modules/05-runner-reporter/`)
- **Interface:** `executeAndReport(plans: MutantExecutionPlan[], config) -> Promise<PRReport>`
- **Responsibilities:**
  1. **Isolated Sandboxing (`sandbox.ts`):** Creates isolated temporary workspaces (symlinking `node_modules`, copying mutable source) so parallel workers never corrupt the primary working directory.
  2. **Parallel Worker Pool & Timeout (`workerPool.ts`, `executor.ts`):** Applies each mutant patch in a sandbox, executes `selectedTests` with `--bail=1` under `timeoutMs = max(minTimeoutMs, timeoutMultiplier * baselineTestDurationMs)`, restores the file, and classifies outcomes (`KILLED`, `SURVIVED`, `TIMEOUT`, `ERROR`, `NO_COVERAGE`).
  3. **Scoring & PR Reporting (`scorer.ts`, `githubReporter.ts`, `jsonReporter.ts`):** Computes $\text{Mutation Score} = \frac{\text{Killed}}{\text{Killed} + \text{Survived}} \times 100\%$, posts up to `maxCommentsPerPR` (default: `10`) top-ranked surviving mutants as inline PR review comments via `@actions/github` (`octokit.rest.pulls.createReview`), updates a sticky summary comment (`<!-- diff-mutate-summary -->`), sets the PR check status, and emits a structured JSON report for CLI/evaluation.

---

## 7. Evaluation Harness Architecture (`eval/`)

Designed to test **H1–H4** on $N=8$ open-source JS/TS repositories:
- `eval/replay.ts`: Checks out `parent_commit` of each sampled PR, applies PR diff, and runs:
  1. **Our Tool** (all 5 modules active)
  2. **Baseline 1 — Full Mutation Run** (all operators on whole repo/file scope, restricted post-hoc to PR changed lines for ground-truth survivors)
  3. **Baseline 2 — StrykerJS Incremental Mode** (using previous commit cache)
  4. **Ablations** (without Module 3 filtering, without Module 4 test selection, without Module 3 operator prioritization)
- `eval/metrics.ts`: Computes wall-clock median/p90 runtime, unfiltered survivor recall, post-filter survivor recall, comments/PR, and changed-code mutation score.
