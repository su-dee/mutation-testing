# Product Requirements Document (PRD)

**Project Title:** Diff-Aware Mutation Testing for JavaScript/TypeScript Pull Requests with Mutant Filtering and Review Comments  
**Authors:** Sri Balaji V, Sudeep Krishna V (Batch 8, Dept. of CSE)  
**Version:** 1.0 (Design Phase)  
**Last Updated:** 2026-12-01

---

## 1. Executive Summary & Problem Statement

Modern JavaScript and TypeScript teams rely on pull requests (PRs) and automated test suites (e.g., Jest, Vitest) to validate code changes. While line and branch coverage tools (such as Istanbul/`nyc`) report which lines are executed, they do **not** verify whether test assertions actually detect defects. A covered line with weak or missing assertions can still harbor bugs.

Traditional mutation testing solves this by injecting small syntactic faults (**mutants**) and checking whether the test suite fails (**kills** the mutant). However, running every mutant against every test across an entire repository can take hours, making it impractical for routine CI/CD pull-request workflows. Furthermore, unfiltered mutation testing surfaces many unproductive or equivalent mutants, overwhelming developers with noise.

**Vision:** Build an open-source, diff-aware mutation testing tool packaged as a **GitHub Action** (with a local **CLI** for evaluation and debugging) for `.js`, `.jsx`, `.ts`, and `.tsx` pull requests. Inspired by Google's industrial mutation testing service (Petrović et al., IEEE TSE 2021), the tool mutates only PR-changed lines, runs only covering tests, filters low-value mutants via arid-node heuristics, prioritizes operators by historical usefulness, and posts actionable surviving mutants as inline PR review comments alongside a per-PR mutation score.

---

## 2. Target Users & Personas

| Persona | Needs & Goals |
| :--- | :--- |
| **PR Author (Developer)** | Fast, actionable feedback directly on changed PR lines without waiting hours for CI; clear explanation of surviving mutants so weak tests can be strengthened before merge. |
| **Code Reviewer** | Objective signal on whether newly added/modified logic is meaningfully tested, beyond raw line coverage. |
| **Repo / CI Maintainer** | Low-noise integration (configurable mutant caps, comment limits, and thresholds), easy GitHub Actions setup, and support for Jest and Vitest. |
| **Researcher / Evaluator** | Reproducible CLI mode to replay merged PRs, run ablations, and compare against Full Mutation and StrykerJS Incremental Mode. |

---

## 3. Scope

### 3.1 In Scope
- Languages & extensions: `.js`, `.jsx`, `.ts`, `.tsx`.
- Test frameworks: **Jest** and **Vitest**.
- CI/CD platform: **GitHub Actions** + **GitHub REST API** (inline PR review comments, PR summary comment, commit/check status).
- Local CLI mode for running against local Git diffs/commits and driving the evaluation harness.
- Core mutation operators: `AOR`, `ROR`, `LCR`, `UOI`, `SBR`, and Boundary/Conditional variants.
- Arid-node mutant suppression, deduplication, per-line mutant cap, and historical operator prioritization.
- Per-test line coverage selection with conservative fallback.

### 3.2 Out of Scope (v1.0)
- Non-JS/TS languages (e.g., Python, Java, Go).
- Test runners other than Jest and Vitest (e.g., Mocha, Ava, Playwright E2E).
- Automatic test generation or AI-generated test patches (future work).
- Full-repo mutation dashboard UI (reporting lives in GitHub PR checks/comments and JSON/Markdown CLI reports).

---

## 4. Functional Requirements

### 4.1 Diff & File Filtering (`FR-1`)
- **FR-1.1:** Parse unified Git diffs (between PR base and head commits, or local commit ranges) to extract added and modified line ranges per file.
- **FR-1.2:** Restrict analysis to `.js`, `.jsx`, `.ts`, and `.tsx` files.
- **FR-1.3:** Automatically skip non-source/noise files: lockfiles (`package-lock.json`, `yarn.lock`, `pnpm-lock.yaml`), documentation (`*.md`), config-only files, generated/build outputs (`dist/`, `build/`, `coverage/`), test files (`*.test.*`, `*.spec.*`, `__tests__/`), and user-configured glob exclusions.

### 4.2 AST Parsing & Line Mapping (`FR-2`)
- **FR-2.1:** Parse each changed file into an Abstract Syntax Tree using the **TypeScript Compiler API**.
- **FR-2.2:** Map changed line ranges from `FR-1` to executable AST nodes whose source spans intersect those lines.
- **FR-2.3:** Ignore pure whitespace, comments, and TypeScript type-only declarations (`interface`, `type`, `declare`, type annotations).

### 4.3 Mutant Generation (`FR-3`)
- **FR-3.1:** Generate syntactically valid mutants restricted to eligible AST nodes on changed lines using:
  - **AOR** (Arithmetic Operator Replacement): `+` ↔ `-`, `*` ↔ `/`, `%` ↔ `*`
  - **ROR** (Relational Operator Replacement): `<` ↔ `<=`, `>` ↔ `>=`, `===` ↔ `!==`, `==` ↔ `!=`, boundary shifts
  - **LCR** (Logical Connector Replacement): `&&` ↔ `||`, `??` ↔ `||`
  - **UOI** (Unary Operator Insertion / Negation): `!cond` ↔ `cond`, `+x` ↔ `-x`, `++` ↔ `--`
  - **SBR** (Statement Block Removal): replacing eligible statement/block bodies with empty blocks or no-ops
  - **Conditional / Boundary:** forcing branch conditions `true` / `false`, off-by-one literal/boundary adjustments (`0` ↔ `1`, `length` comparisons)
- **FR-3.2:** Assign each mutant a deterministic ID based on file path, line/column span, operator, and replacement text.

### 4.4 Mutant Filtering & Operator Prioritization (`FR-4`)
- **FR-4.1 (Arid-Node Suppression):** Detect and suppress unproductive AST nodes using recursive arid propagation (a compound node is arid iff all its children are arid) combined with expert heuristics:
  - Logging & telemetry calls (`console.*`, `logger.*`, `debug.*`, etc.)
  - String/constant formatting and trivial getter/boilerplate statements
  - Import/export declarations and type-only constructs
  - Known equivalent or redundant mutant patterns (e.g., redundant LCR sub-expressions)
- **FR-4.2 (Deduplication):** Remove duplicate mutants producing identical mutated source text at the same span.
- **FR-4.3 (Per-Line Cap):** Enforce a configurable maximum number of mutants per changed line (default: `1` per line, following `arid-1-per-line`).
- **FR-4.4 (Operator Prioritization):** Rank eligible operators at each node/line by historical usefulness score:
  - **Cold start:** Initial operator ranking derived from Petrović et al. (IEEE TSE 2021) industrial data.
  - **Online update:** Update operator weights from past PR outcomes (survivability and developer usefulness/actionability feedback) persisted in the history store.

### 4.5 Coverage-Based Test Selection (`FR-5`)
- **FR-5.1:** Collect per-test line coverage on the base/head test suite for Jest and Vitest.
- **FR-5.2:** Map each mutant's source file and line number to the subset of tests that execute that line.
- **FR-5.3:** When per-test coverage mapping is unavailable for a file/line (e.g., dynamically loaded or unmapped code), fall back conservatively to file-level test selection or the full test suite.

### 4.6 Parallel Execution & Outcome Classification (`FR-6`)
- **FR-6.1:** Execute selected tests per mutant in parallel worker processes/threads with isolated file/worktree sandboxing so concurrent runs never corrupt the workspace.
- **FR-6.2:** Enforce a per-mutant timeout (e.g., `max(5000ms, multiplier * baselineTestDuration)`).
- **FR-6.3:** Classify each mutant outcome as:
  - `KILLED`: At least one selected test fails.
  - `SURVIVED`: All selected tests pass.
  - `TIMEOUT`: Execution exceeded timeout threshold.
  - `ERROR`: Runtime/compilation error unrelated to test assertion failure.
  - `NO_COVERAGE`: No tests cover the mutated line (counted as survived or reported distinctly).

### 4.7 PR Reporting & GitHub Integration (`FR-7`)
- **FR-7.1:** Calculate the **Changed-Code Mutation Score**:
  $$\text{Mutation Score} = \frac{\text{Killed}}{\text{Killed} + \text{Survived}} \times 100\%$$
- **FR-7.2:** Post surviving mutants as **inline PR review comments** on the exact changed file and line via the GitHub REST API, showing the original expression, mutated expression, operator, and why it matters.
- **FR-7.3:** Cap inline comments per PR (default: `10`, ranked by operator priority and survivability) to prevent reviewer fatigue.
- **FR-7.4:** Post/update a single **PR Summary Comment** with the mutation score, mutant counts (generated, filtered, killed, survived, timeout), runtime, and selected test count.
- **FR-7.5:** Optionally fail or warn on the GitHub status check if the changed-code mutation score falls below a configured threshold.

---

## 5. Non-Functional Requirements

- **NFR-1 (Runtime Environment):** Node.js 18+ on Linux (GitHub-hosted `ubuntu-latest`), Windows 10/11, and macOS.
- **NFR-2 (Performance):** Target $\ge 70\%$ reduction in median wall-clock runtime per PR compared to a full mutation run on changed lines.
- **NFR-3 (Determinism & Safety):** Never leave mutated code in the user's working tree on normal exit or crash/interrupt; ensure reproducible mutant IDs across runs.
- **NFR-4 (Configurability):** Configurable via GitHub Action inputs (`action.yml`) and optional `.diff-mutaterc.json` (thresholds, per-line cap, max comments, ignored paths, test runner).
- **NFR-5 (Observability):** Structured JSON run report output for evaluation metrics (runtime, recall, survivor list, per-operator stats).

---

## 6. Evaluation Criteria & Hypotheses

The system will be evaluated on $N = 8$ active open-source JS/TS repositories (3 small $<10\text{k}$ LOC, 3 medium, 2 large) with $\ge 80\%$ line coverage and $<10\text{ min}$ full test run time, replaying 30–50 merged PRs per repository against two baselines:
1. **Full Mutation Run** (restricted post-hoc to PR changed lines — ground truth).
2. **StrykerJS Incremental Mode** (CI-configured cache).

| Hypothesis | Target Metric |
| :--- | :--- |
| **H1 (Speed)** | Median PR run time is $\ge 70\%$ lower than the full mutation run. |
| **H2 (Recall)** | Unfiltered survivor recall on changed lines is $\ge 85\%$ of the full run's changed-line survivors. |
| **H3 (Conciseness)** | Median inline comments per PR is $\le 10$. |
| **H4 (Usefulness)** | Filtered comments are rated significantly more useful (1–5 scale + actionable/noise labels) than a random sample of unfiltered survivors in a 6–10 participant developer study. |
