# Project Analysis Report (UML 2.x Grounding)

**Project:** Diff-Aware Mutation Testing for JavaScript/TypeScript Pull Requests with Mutant Filtering and Review Comments  
**Generated:** 2026-12-01  
**Target StarUML Version:** 7.1.0 (`C:\Program Files\StarUML\StarUML.exe`)

---

## 1. Current Implementation Status

> [!NOTE]
> **No application source code exists yet.** The repository is currently in **Phase 0 (System Design & Specification)**, defined by [PRD.md](file:///C:/Users/sukri/Desktop/Sudee/SEM%207/final-year-project/PRD.md), [Architecture.md](file:///C:/Users/sukri/Desktop/Sudee/SEM%207/final-year-project/Architecture.md), the project abstract/presentation, and the IEEE TSE 2021 base paper. Every UML element in `Project-UML.mdj` is derived strictly from these documented specifications without inventing unimplemented details.

---

## 2. Architectural Layers Analyzed

| Layer | Status in Project | Documented Details |
| :--- | :--- | :--- |
| **Frontend Architecture** | Not applicable / None | This is a headless CI/CD **GitHub Action** and **Local CLI** tool; user-facing feedback is delivered inside GitHub Pull Request inline review comments, PR summary comments, and commit status checks. |
| **Backend / Core Engine** | Designed (`Architecture.md`) | Single-package TypeScript (Node.js 18+) engine (`src/engine.ts`) orchestrating Diff Analysis, TS Compiler API AST Mapping, Recursive Arid-Node Filtering, Mutant Generation (`AOR`, `ROR`, `LCR`, `UOI`, `SBR`, `BOUNDARY`), Operator Prioritization, Per-Test Coverage Selection, Parallel Sandbox Execution, and PR Reporting. |
| **Database / Persistence** | File-based JSON (No RDBMS) | No relational database. Operator usefulness history is persisted in `.diff-mutate/operator-stats.json` (plus GitHub Actions Cache/Artifacts), and run results are emitted as structured `PRReport` JSON. The ERD in `Project-UML.mdj` models this logical schema (`PR_RUN`, `CHANGED_RANGE`, `MUTANT`, `MUTANT_RESULT`, `OPERATOR_STATS`). |
| **API Endpoints** | Outbound REST client only | No inbound HTTP API server. Integrates outbound with the **GitHub REST API** via `@actions/github` (`octokit.rest.pulls.createReview`, sticky PR summary comment, status check). |
| **Auth & Authorization** | GitHub Actions Token | Relies on GitHub Actions `GITHUB_TOKEN` (or repo-scoped PAT) for reading PR context and posting review comments/checks. |
| **External Integrations** | Designed | `Git / simple-git` (unified diff), TypeScript Compiler API (`typescript`), **Jest** and **Vitest** (coverage + test execution), **GitHub Actions**, and **GitHub REST API**. |

---

## 3. Identified Actors, Classes, Interfaces & Entities

### Actors
- **PR Author (Developer)** — Opens/updates PRs and resolves surviving mutants.
- **Code Reviewer** — Inspects inline surviving-mutant comments and changed-code mutation score.
- **Repo / CI Maintainer** — Configures thresholds, per-line caps, and ignore globs (`.diff-mutaterc.json` / `action.yml`).
- **Researcher / Evaluator** — Runs local CLI & `eval/` harness to replay PRs and compare against Full Mutation and StrykerJS Incremental Mode.
- **GitHub Actions** & **GitHub REST API** — External CI trigger and reporting platform.

### Core Classes & Domain Entities (`Architecture.md`)
- **Orchestration & Pipeline:** `MutationEngine`, `DiffAnalyzer`, `ASTLineMapper`, `AridNodeDetector`, `MutantGenerator`, `OperatorPrioritizer`, `CoverageTestSelector`, `ParallelMutationRunner`, `OperatorHistoryStore`, `GitHubPRReporter`.
- **Domain Entities:** `ChangedRange`, `Mutant`, `MutantResult`, `OperatorStats`, `PRReport`.

---

## 4. Diagram Inventory (`docs/staruml/Project-UML.mdj`)

| # | Diagram | StarUML Type | Package |
| :--- | :--- | :--- | :--- |
| 1 | Use Case Diagram | `UMLUseCaseDiagram` | `01_UseCaseModel` |
| 2 | Class Diagram | `UMLClassDiagram` | `02_DomainAndClassModel` |
| 3 | Sequence Diagram | `UMLSequenceDiagram` | `03_SequenceModel` |
| 4 | Activity Diagram | `UMLActivityDiagram` | `04_ActivityModel` |
| 5 | State Machine Diagram | `UMLStatechartDiagram` | `05_StateMachineModel` |
| 6 | Component Diagram | `UMLComponentDiagram` | `06_ComponentModel` |
| 7 | Deployment Diagram | `UMLDeploymentDiagram` | `07_DeploymentModel` |
| 8 | Entity Relationship Diagram | `ERDDiagram` | `08_LogicalDataModel` |

---

## 5. Validation Status

- **Metamodel Compatibility:** Verified all diagram, model, and view `_type` names against StarUML **7.1.0** (`C:\Program Files\StarUML\resources\app.asar` -> `uml/metamodel.json` and `erd/metamodel.json`).
- **JSON & Reference Integrity:** Verified `1,128` unique `_id`s, `0` duplicate `_id`s, `2,367` `$ref` pointers, and `0` missing references.
- **GUI / CLI Export Check:** Headless `StarUML.exe image` export did not emit PNG files in `docs/staruml/exports/` within the CLI timeout; **manual opening by double-clicking `docs/staruml/Project-UML.mdj` in StarUML 7.1.0 is recommended to visually confirm and export PNG/SVG diagrams.**
