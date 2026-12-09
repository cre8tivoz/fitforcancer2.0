# Fit For Cancer

<div align="center">

[![Open Fit For Cancer](https://img.shields.io/badge/OPEN_THE_LIVE_APP-Fit_For_Cancer-00d1ff?style=for-the-badge&logo=vercel&logoColor=000000)](https://fitforcancer.com.au)

[![Verify](https://github.com/cre8tivoz/fitforcancer2.0/actions/workflows/verify.yml/badge.svg)](https://github.com/cre8tivoz/fitforcancer2.0/actions/workflows/verify.yml)
[![React 19](https://img.shields.io/badge/React_19-20232a?style=flat-square&logo=react&logoColor=61dafb)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-646cff?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06b6d4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Vercel](https://img.shields.io/badge/Vercel-000000?style=flat-square&logo=vercel&logoColor=white)](https://vercel.com/)
[![Apache 2.0](https://img.shields.io/badge/licence-Apache--2.0-d22128?style=flat-square&logo=apache)](LICENSE)

</div>

Fit For Cancer is a free, open-source Australian web app for people living through cancer treatment and cancer-related fatigue.

It combines practical movement, nutrition, energy check-ins and **ATHENA** — an AI-powered treatment-day guide designed to make evidence-informed support easier to understand and use when someone may be tired, overwhelmed or simply not in the mood for another clinical-looking website.

The project is built from lived experience, is free for users, and has no paid features or advertising.

> Fit For Cancer does not replace an oncology team, GP, dietitian, physiotherapist or other qualified health professional. ATHENA provides general information and practical support, not diagnosis or treatment decisions.

## See it in action

<p align="center">
  <img src="media/video/fitforcancer-walkthrough.gif" width="480" alt="A 30-second walkthrough. Someone types to Athena that they had a rough treatment day and asks for comfort food. Athena replies kindly with two low-effort recipes from the app, Creamed Rice Cup and Custard and Pear Cup, and one opens into its recipe. A diagram then shows how it works: you check in, Athena understands, the app's own library and rules pick what is allowed, and you get gentle ideas. It ends with the Movement, Food and Energy Bank pages and the fitforcancer.com.au address.">
</p>
<p align="center"><sub>30-second walkthrough with made-up example data. <a href="https://github.com/cre8tivoz/fitforcancer2.0/raw/main/media/video/fitforcancer-walkthrough.mp4">Download the full-quality MP4</a>.</sub></p>

## Fresh look (December 2026)

The app has just had a full visual refresh. In short:

- One calm, light header and logo menu on every page. Tap the logo to get to Food, Movement, Energy Bank, Resources and the rest.
- Quieter cards. Each card shows a picture that fits properly, a title and one line of detail. Everything else is one tap away.
- No emoji and no chips. Energy levels use a small coloured dot, and filters are a single menu button.
- Safety notes stay close but out of the way, in a "Before you start" section inside each movement.
- Sources sit behind a small popover instead of cluttering the page.
- A new Energy Bank chart shows your check-ins over time.
- Colours are chosen so text and focus rings stay easy to read.

The details for developers and designers are in the [front-end UI guide](docs/frontend-ui.md).

### Screenshots

<table>
  <tr>
    <td align="center"><img src="screenshots/01-athena.png" width="200" alt="Athena home screen with a greeting and quick-start buttons for Food, Movement, Australian Resources and Just a chat"><br><sub>Athena home</sub></td>
    <td align="center"><img src="screenshots/02-athena-recommendations.png" width="200" alt="An Athena conversation with two recommendation cards, Brisk Walking and a Protein-Packed Berry Smoothie, each with a photo and a coloured energy dot"><br><sub>Athena with suggestions</sub></td>
    <td align="center"><img src="screenshots/03-movement.png" width="200" alt="The Movement library, a list of cards with photos, energy zone dots and durations"><br><sub>Movement</sub></td>
    <td align="center"><img src="screenshots/04-nutrition.png" width="200" alt="The Nutrition library with a search box, filter menus and recipe cards with photos"><br><sub>Nutrition</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="screenshots/05-detail-sheet.png" width="200" alt="A recipe detail sheet showing a large photo, a short note on why it may help, a side-effect note and the ingredients"><br><sub>Recipe detail</sub></td>
    <td align="center"><img src="screenshots/06-energy-bank.png" width="200" alt="Energy Bank with the latest score, entries saved and a fatigue trend chart over two weeks with green, yellow and red bands"><br><sub>Energy Bank</sub></td>
    <td align="center"><img src="screenshots/07-resources.png" width="200" alt="The Evidence and Resources page listing Australian support organisations and sources"><br><sub>Resources</sub></td>
    <td align="center"><img src="screenshots/08-logo-menu.png" width="200" alt="The logo menu open over Athena, listing Browse, Conversation and Data, Project and Privacy sections"><br><sub>Logo menu</sub></td>
  </tr>
</table>

<p align="center"><img src="screenshots/09-desktop.png" width="640" alt="Athena on a desktop screen, with the chat kept to a comfortable reading width"></p>

All screenshots use made-up example data. They contain no real health information.

## ATHENA

ATHENA is the main connective layer across Fit For Cancer.

She is deliberately plain-speaking and non-clinical. She can help users talk through treatment-day questions, fatigue, movement and food, then connect them with real Movement and Nutrition items already built into the app.

ATHENA does not get to invent those in-app recommendations. Fit For Cancer owns the catalogue, fatigue-band rules, safety metadata and final item selection; the language model interprets what the user is asking and explains the result.

That separation is intentional. It lets ATHENA feel conversational without handing safety-critical product behaviour to a model.

## What is in the app

Everything is reached from the logo menu at the top left of every page.

- **ATHENA** — conversational treatment-day support and guidance. She lives on the home page.
- **Food** — recipes and food ideas designed around common treatment-day needs, with search and filters.
- **Movement** — fatigue-aware exercise options. Safety notes are in "Before you start" on each movement.
- **Energy Bank** — simple browser-local fatigue check-ins, shown as a chart over time. A caregiver PDF can be made from it.
- **Australian Resources** — Australian evidence sources, support organisations and privacy information.
- **About** — the lived-experience story behind the project.
- **Data & Roadmap** — what data the app keeps and where the project is heading.
- **Support** — how people can help keep the app free. It is not treatment support.
- **Saved data controls** — a chat transcript download, a carer summary PDF, a new-conversation button and "Clear Saved Browser Data", all in ATHENA's logo menu. The Australian Resources page also has a clear-data button.

## Why open source?

Fit For Cancer is intended to be a public-good project, not another health subscription.

Keeping the code open makes the product easier to inspect, improve and challenge. It also gives designers, developers and people with useful experience a practical way to contribute to something that remains free for the people using it.

The project is Australian-first in its language, resources and health-system context.

## Where we would most value help

We are particularly interested in contributors who can help with:

1. **Design and UX** — improving the visual system, cards, mobile experience, accessibility and overall ease of use without increasing cognitive load.
2. **ATHENA's AI framework and reliability** — stronger model orchestration, streaming behaviour, tool use, failure handling, testing and ways to make the assistant more dependable.
3. **Overall web-app reliability** — regression coverage, accessibility, performance, browser edge cases and graceful failure states.
4. **Voice input on iPhone and iPad** — ATHENA's microphone button is switched off because speech-to-text only works once per page on iOS Safari. This is probably the biggest single piece where outside help would make a difference. See [docs/voice-input.md](docs/voice-input.md) and [issue #123](https://github.com/cre8tivoz/fitforcancer2.0/issues/123).

If that sounds useful, start with [CONTRIBUTING.md](CONTRIBUTING.md).

## Privacy in plain language

Fit For Cancer currently has no user accounts and no app-owned server database for ATHENA chat history.

Some context, including fatigue and Energy Bank information, is stored in the user's browser. ATHENA requests are sent through a server-side API boundary to the configured AI provider so a response can be generated.

The browser does not receive the model API credential, and the app does not intentionally attach a user's name or email address to ATHENA requests. Users should still avoid putting unnecessary identifying information into any AI conversation, particularly health information.

See [SECURITY.md](SECURITY.md) for the current technical and privacy boundaries.

## Local development

Fit For Cancer uses Node 24.x and pnpm.

```bash
pnpm install
pnpm dev
```

To exercise ATHENA locally, create a local environment file based on `.env.example` and run the project through Vercel dev so the serverless API route is available.

Set server-side `ATHENA_TRANSPORT=sdk` to exercise the pinned Vercel AI SDK
integration. The default `legacy` transport remains available during preview
review. Both connect directly to Google with `GEMINI_API_KEY` and the same
model settings (`gemini-3.6-flash`, set in `api/_lib/athenaConfig.ts`); Google
remains responsible for model usage and billing.

The opt-in [ATHENA review workflow](docs/athena-review-workflow.md) accepts
synthetic samples only. It runs locally, does not capture production chats and
produces advisory findings for human review.

Run the full verification set with:

```bash
pnpm test
pnpm lint
pnpm build
```

## Current stack

- React 19 and TypeScript, built with Vite
- Tailwind CSS v4
- shadcn/ui components built on Base UI (`@base-ui/react`), with Lucide icons and Recharts for the Energy Bank chart
- React Router, plus a service worker so the app works as an installable web app (PWA)
- Vercel Serverless Functions for the ATHENA API
- Gemini (`gemini-3.6-flash`) behind the server-side ATHENA API boundary
- Pinned Vercel AI SDK with the direct Google provider (server-side opt-in)
- Vitest + Testing Library
- Optional Upstash rate limiting

The AI-provider implementation is an infrastructure detail rather than the product itself. ATHENA's product behaviour, app-owned recommendation logic and safety boundaries should remain clear even if that infrastructure changes in future.

## Documentation

- [All documentation](docs/README.md)
- [Front-end UI guide](docs/frontend-ui.md)
- [How it fits together](docs/how-it-fits-together.md) (diagrams)
- [ATHENA architecture](docs/athena-architecture.md)
- [ATHENA + AI Elements](docs/athena-ai-elements.md)
- [Recommendation correctness](docs/athena-recommendation-correctness.md)
- [Product roadmap](docs/product-roadmap.md)
- [AGENTS.md](AGENTS.md) — a short guide for AI coding tools and new contributors
- [Security and privacy notes](SECURITY.md)
- [Contributing](CONTRIBUTING.md)
- [Code of Conduct](CODE_OF_CONDUCT.md)

## Licence

Fit For Cancer is licensed under the [Apache License 2.0](LICENSE).

---

Built by Witch Daddy Labs in Melbourne, Australia.
