# Docs index

Every document in this repo, with one line on what it is. Living docs are kept up to date with the code. Archived docs are historical records.

## Start here

| Document | What it is |
|---|---|
| [README](../README.md) | What Fit For Cancer is and how to run it |
| [CONTRIBUTING](../CONTRIBUTING.md) | Where help is most useful, the ground rules, how to verify a change |
| [How it fits together](how-it-fits-together.md) | Diagrams: app shell and routes, the ATHENA request flow, who owns recommendations, what stays on the device |
| [Product roadmap](product-roadmap.md) | What has shipped and what comes next |
| [SECURITY](../SECURITY.md) | Privacy model, what is stored where, what is sent to Gemini |
| [Code of conduct](../CODE_OF_CONDUCT.md) | How we treat each other |

## Front end

| Document | What it is |
|---|---|
| [Front-end UI guide](frontend-ui.md) | The living guide: design principles, tokens, components, page patterns, accessibility, how to add a UI piece, and how the UI is tested |
| [Voice input](voice-input.md) | Known issue: why voice input is switched off, what was tried, and how to help fix it on iPhone and iPad |

## ATHENA

| Document | What it is |
|---|---|
| [ATHENA architecture](athena-architecture.md) | The technical boundary: session, streaming, tools, recommendation cards, header menu, exports, routes |
| [ATHENA + AI Elements](athena-ai-elements.md) | How the chat surface is built from adapted AI Elements components, and its styling rules |
| [Recommendation correctness](athena-recommendation-correctness.md) | How recommendations stay correct: fatigue bands, quantities, compound requests |

## Operations and evaluations

| Document | What it is |
|---|---|
| [ATHENA operations](athena-operations.md) | The `/baseline` operations console: metrics, synthetic checks, tuning |
| [ATHENA review workflow](athena-review-workflow.md) | The local, opt-in review workflow using synthetic samples |
| [Model quality evaluation (4 Nov 2026)](evaluations/athena-model-quality-2026-11-04.md) | Why the current Gemini model was chosen. Raw results sit beside it in `evaluations/` |

## Archive

Historical planning records. Each has a note at the top pointing to the current guidance.

| Document | What it was |
|---|---|
| [Card UI polish research](archive/card-ui-polish-mobbin-research.md) | September 2026 card research. Superseded by the UI refresh |
| [Athena unification](archive/athena-unification.md) | Design handover for making Athena the home screen. Stages 1 to 4 shipped |
| [Data & Roadmap page scope](archive/data-roadmap-page-scope.md) | Scope for the `/data` page, which now exists |
| [Gemini 3 migration](archive/athena-gemini3-migration.md) | November 2026 model migration record |
| [Make ATHENA think](archive/make-athena-think.md) | Quantity and compound-request work, now in the architecture doc |
| [UI refresh plan](archive/ui-refresh-plan.md) | Record of the six-phase UI refresh (PRs #110 to #118) and the decisions behind it |
| [Implementation plans](archive/plans/README.md) | Six numbered engineering plans from the June 2026 audit, all done |
