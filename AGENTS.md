# AGENTS.md

A short guide for AI coding agents and for people working in this repo. Humans: this is a quick tour. [CONTRIBUTING.md](CONTRIBUTING.md) has the full detail.

## What this app is

Fit For Cancer is a free, open-source Australian web app for people living through cancer treatment and cancer-related fatigue. It offers fatigue-aware Movement and Nutrition ideas, an Energy Bank for check-ins, Australian resources, and **ATHENA**, an AI treatment-day guide. It is phone-first.

Safety stance:

- The app does not replace an oncology team, GP, dietitian, physiotherapist or other health professional.
- ATHENA gives general information and practical support. She does not diagnose or make treatment decisions.
- Do not weaken safety, privacy or "talk to your care team" wording without a maintainer's say-so.

## Repo map

The front end is at the repo root (no `src/` folder).

| Path | What is there |
|---|---|
| `App.tsx`, `index.tsx`, `index.css` | Routes, entry point, Tailwind v4 theme tokens |
| `components/` | Pages and shared pieces (`ExercisePage`, `NutritionPage`, `EnergyBank`, `Resources`, `LogoMenu`, `AppHeader`) |
| `components/ui/` | The shared UI layer (shadcn on Base UI): button, card, menu, popover, sheet, drawer, chart, `zone-dot` and more |
| `components/athena/`, `components/ai-elements/` | ATHENA header, compact recommendation cards, chat building blocks |
| `components/detail/` | Detail sheets for a movement or recipe |
| `hooks/` | State hooks, including `useFatigueState` and `useAthenaSession` |
| `services/geminiService.ts` | Browser client for the ATHENA API |
| `api/` | Vercel serverless functions. `gemini.ts` is the ATHENA endpoint; `_lib/athenaConfig.ts` holds the model and transport settings |
| `utils/` | Fatigue scoring, recommendation logic, storage, exports, verified resources |
| `constants.ts`, `movements.ts` | The Nutrition and Movement catalogues (the app owns these) |
| `tests/` | Vitest tests (`*.test.ts` and `*.test.tsx`) and `fixtures/` |
| `docs/` | Documentation. Start at `docs/README.md` |
| `media/` | Exercise and nutrition images, plus diagrams |
| `screenshots/` | Images used in the README |
| `scripts/` | `athena-review.mjs`, the synthetic-only review tool |
| `.github/` | CI (`workflows/verify.yml`), issue templates, PR template |

## Setup and commands

- Node 24.x (see `.node-version` and `engines` in `package.json`).
- pnpm 10.34.5 (`packageManager` in `package.json`).

```bash
pnpm install
pnpm dev        # front end only
pnpm dlx vercel dev  # front end plus the /api routes, needed to try ATHENA locally
                     # (or install the Vercel CLI once with `npm i -g vercel`, then run `vercel dev`)
pnpm lint       # type check (tsc --noEmit)
pnpm test       # Vitest
pnpm build      # production build
```

For ATHENA locally, copy `.env.example` and set `GEMINI_API_KEY`. Never put keys in the browser code or commit them. CI runs install, lint, test, build and a dependency audit.

## UI rules in brief

Full guide: [docs/frontend-ui.md](docs/frontend-ui.md). The short version:

- Use Base UI (`@base-ui/react`) through the components in `components/ui/`. Do not add Radix.
- Reuse a component from `components/ui/` before writing a new one.
- Chartreuse (`#c8e44a`) is a fill colour only, with dark text on it. Never use it for text or focus rings.
- Links and small accents on light backgrounds use `text-link`. Focus rings use `ring-ring`.
- Show energy zones with `ZoneDot`, not emoji.
- No emoji in the UI. No chips or pills on cards. Filters are one menu button each.
- Images must fit their cards (no squeezed slivers).
- Safety notes stay one tap away (for example "Before you start" in a movement detail). Sources sit behind a small popover.
- Touch targets are at least 44px.
- Respect reduced motion (`hooks/usePrefersReducedMotion.ts`).
- Keep accessible names, focus visibility and keyboard behaviour working.

## The ATHENA rule

> ATHENA interprets intent and explains. Fit For Cancer owns deterministic app state, canonical content and safety-critical selection.

The model never invents in-app recommendations. The app owns the catalogue, fatigue bands, safety metadata and final item selection. Do not move recommendation selection, fatigue-band enforcement or safety metadata into a prompt.

Do not rewrite the core prompt because of one odd answer. Capture a reproducible example, work out whether it belongs in app logic, tool logic or model instructions, and add a regression test where you can.

Before ATHENA work, read [docs/athena-architecture.md](docs/athena-architecture.md), [docs/athena-ai-elements.md](docs/athena-ai-elements.md) and [docs/athena-recommendation-correctness.md](docs/athena-recommendation-correctness.md).

## Discuss with a maintainer first

Open an issue before changing:

- clinical or safety guidance
- symptom escalation language
- treatment-information boundaries
- ATHENA's core prompt, tone or treatment-decision rules
- model or provider architecture
- recommendation tool contracts or fatigue-band enforcement
- accounts, cloud sync or durable chat storage
- browser-storage schemas involving health or context data
- analytics involving chat or health content
- external provider logging or retention behaviour
- new runtime dependencies
- exports, or any server-side upload of exported data
- payments or donation-linked identity
- major routes, navigation or canonical data models

Agents: if a task touches one of these, stop and ask the person you are working for.

## Testing

- Run `pnpm test`, `pnpm lint` and `pnpm build` before you finish. A good build does not replace the tests.
- Fix a bug with a regression test that reproduces the real failure, not a CSS-class check.
- Update tests when behaviour changes on purpose. Do not delete or weaken tests, and do not skip them to go green.
- Tests live in `tests/`. Existing coverage includes fatigue bands, Energy Bank storage, ATHENA validation and streaming, recommendation cards, session continuity, exports, mobile layout and accessibility.

## Pull requests

- Keep each PR focused.
- Fill in `.github/PULL_REQUEST_TEMPLATE.md`: what changed, how you checked it, and whether it touches sensitive areas.
- For visible UI changes, add before and after screenshots.
- Explain the user problem, what changed, what deliberately did not, and whether privacy, safety, health content or dependencies are affected.
- Keep personal health information out of PRs, issues and commits.

## Privacy

- There are no user accounts and no app-owned database for ATHENA chat history. Fatigue and Energy Bank data are stored in the browser, not in an app database. When someone asks ATHENA a question, the current fatigue score, zone and cancer-type context are sent to the server with the chat and included in the Gemini prompt. They are not stored there.
- Keep secrets server-side. Do not log or persist chat or health payloads without review.
- Use synthetic data only in fixtures, tests, screenshots and the review workflow. Never use real health data.
- More in [SECURITY.md](SECURITY.md).

## More

[README.md](README.md) · [docs/README.md](docs/README.md) · [CONTRIBUTING.md](CONTRIBUTING.md) · [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)
