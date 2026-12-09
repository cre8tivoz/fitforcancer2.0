# ATHENA Architecture

ATHENA is Fit For Cancer's treatment-day companion and the main conversational layer over the app's existing Movement, Nutrition, fatigue and evidence content.

This document describes the architecture after the August 2026 ATHENA work. It is intended to be the canonical technical boundary for session state, Gemini orchestration, streaming, treatment-information behaviour, first-party recommendation tools, in-app recommendation cards and conversation/caregiver exports.

## Product role

ATHENA is not a separate general-purpose chatbot bolted onto Fit For Cancer. She is the conversational interface over first-party app capabilities.

Current first-class conversation modes include:

- practical treatment-day conversation and general chitchat;
- fatigue-aware Movement support;
- fatigue-aware Nutrition support;
- general cancer-treatment information and terminology;
- source/evidence requests using verified Australian resources.

ATHENA is evidence-informed but does not diagnose and does not make personal treatment decisions.

The treatment boundary is deliberately graduated:

1. **Explain** — general treatment categories, terminology and broad pathways are allowed.
2. **Compare** — general differences can be explained when the supplied evidence supports the comparison.
3. **Decide** — ATHENA must not tell a person which treatment they personally should choose, start, stop, skip, replace or switch.
4. **Dose/schedule** — ATHENA must not recommend changing prescribed medicine dose, timing, frequency or schedule.

The main implementation lives in `api/gemini.ts`, with treatment-source routing in `utils/treatmentInformation.ts` and evidence material in `utils/clinical_guidelines.ts` / `utils/verifiedResources.ts`.

## High-level request flow

```text
ATHENA UI
  ↓
useAthenaSession + fatigue/cancer context
  ↓
services/geminiService.ts
  ↓ POST /api/gemini   Accept: text/event-stream
api/gemini.ts
  ├─ request validation / rate limit / optional password gate
  ├─ clinical + treatment + verified-resource prompt blocks
  ├─ Gemini streaming first pass with first-party function declarations
  │    ├─ no tool needed → stream text deltas to ATHENA
  │    └─ tool call(s) requested
  │          ↓
  │      reset any provisional first-pass text already surfaced
  │          ↓
  │      Fit For Cancer executes deterministic catalogue functions
  │          ↓
  │      Gemini streaming synthesis pass with function calling disabled
  ↓
SSE delta/reset/error/done events
  ↓
ATHENA message updates progressively + canonical recommendation cards
  ↓
Movement / Nutrition deep link to exact app item
```

There is intentionally no open-ended autonomous agent loop. A user turn can produce one tool round followed by one synthesis call.

A JSON response path remains available for non-streaming/backwards-compatible callers and tests. ATHENA itself requests the SSE path.

## Session ownership

`App.tsx` owns one `useAthenaSession()` instance and passes it into the Athena home screen (`components/AthenaAssistantPage.tsx`, rendered on its own, outside the shared `Layout` that wraps the other pages). Since Stage 4 Athena lives at `/`; the old `/assistant` address redirects there (keeping any query string) so bookmarks and links still work. `HOME_ENTRY` in `utils/homeEntry.ts` is the rollback switch: building with `VITE_HOME_ENTRY=legacy` restores the previous home page at `/` and Athena at `/assistant`. It is independent of `ATHENA_TRANSPORT`. The turn logic — held catalogue requests, check-ins, swap exclusions, retry — lives in `hooks/useAthenaAssistant.ts`.

`useAthenaSession` owns:

- `messages`;
- draft `input`;
- loading state;
- whether the conversation has started;
- the pending (held) catalogue request, if any;
- a request-generation token used to invalidate stale asynchronous replies;
- the active `AbortController` for the in-flight `/api/gemini` stream;
- a set of claimed check-in keys so retries never record the same check-in twice.

Because the session is owned above route-level page mounting, navigating from ATHENA to Movement, Nutrition, Resources or another route and back does not destroy the active transcript or draft.

### Streaming message lifecycle

When a user sends a message, ATHENA creates one pending model message in session state. Before the first text delta arrives the UI may show a thinking state. Each streamed delta replaces the content of that same pending message with the accumulated response.

If a first-pass Gemini stream emits provisional prose before later requesting a first-party tool, the server emits an app-level `reset` event. The client clears the accumulated provisional text before accepting the synthesis stream. This prevents abandoned first-pass prose from leaking into the final tool-backed answer.

When streaming completes, the final text and any structured recommendation refs replace that same message. Partial chunks are not stored as separate chat turns.

### Cancelling a stream

`services/geminiService.ts` accepts an `AbortSignal`. The session aborts the active request when:

- the fatigue score changes mid-reply (the reply is replaced with a short "I stopped that reply because your fatigue changed to N/10" note and a Retry button that re-asks with the new score);
- the conversation is reset, or Clear Saved Browser Data runs in this or another tab.

An aborted stream throws `AthenaStreamAbortedError`; the UI treats it as a cancellation, not a failure, so no error banner appears. The generation token remains authoritative as a second guard: chunks or cards from an older generation are ignored even if they arrive after the abort.

### Tab-scoped recovery snapshot (sessionStorage)

iOS Safari and installed home-screen apps can evict a backgrounded tab (for example during a long screen lock while cooking). To stop that reload looking like data loss, the session keeps one **tab-scoped** snapshot in `sessionStorage` under `fit-for-cancer-athena-session` (version 1):

- contents: the transcript (capped at the last 80 messages and about 250 KB), the unsent draft and the conversation-started flag. A snapshot that cannot be saved (too large, storage full) removes the previous one rather than leaving it behind;
- `sessionStorage` is per tab and is discarded by the browser when the tab closes; it is never shared with other tabs;
- on restore, a trailing unanswered user message gets an "interrupted" reply with Retry, and the page shows a short "Restored this conversation" notice;
- `reset`, `clearSavedData` and cross-tab clear signals wipe it immediately alongside memory (`clearAthenaSessionRecovery()`);
- each snapshot records when it was saved, and Clear Saved Browser Data stores a clear timestamp (`fit-for-cancer-saved-data-cleared-at`, no health data) in `localStorage`. A tab the browser discarded before a clear discards its older snapshot when it reloads;
- a held request and every message after it are never trimmed out by the 80-message cap, so its restrictions survive a reload.

### What is deliberately not persisted

ATHENA transcript history is **not** written to `localStorage`, URLs, caches, a database, the server or a cloud account. The only copy outside memory is the tab-scoped `sessionStorage` snapshot above. This is the final shipped boundary for Stage 4: memory plus the tab-scoped snapshot, nothing else.

The service worker never stores conversation data either (see *Installed app and offline behaviour* below): `/api/*` requests are network-only, and the transcript `.txt` and carer PDF are created as in-memory `blob:` URLs, which service workers do not intercept or cache.

Cloud transcript history and accounts are a separate future product/privacy decision, not an extension of the current route-continuity mechanism.

## Reset and privacy invalidation

`useAthenaSession` maintains a monotonically increasing generation token.

When ATHENA is reset or saved browser data is cleared:

1. the active stream is aborted and the generation increments;
2. transcript/draft/loading/pending state and the sessionStorage snapshot are reset;
3. anything still arriving from an older generation is ignored.

This prevents a late Gemini response from repopulating a conversation the user has already cleared.

### Cross-tab clear

Clear Saved Browser Data calls `broadcastSavedDataClear()`, which writes and immediately removes `fit-for-cancer-clear-signal` in `localStorage`. That fires a `storage` event in every other open tab even when no fatigue keys existed. `isSavedDataClearEvent()` accepts that signal, a `localStorage.clear()` (null key), or removal of the saved fatigue keys. Each receiving tab resets its ATHENA session and wipes its recovery snapshot. (The Stage 1 `/preview/athena` design harness was retired in Stage 4.)

`useFatigueState` suppresses persistence writes until initial browser-storage hydration is complete. This prevents a newly opened tab's temporary null state from looking like a genuine privacy clear to another tab.

## Fatigue score freshness and check-ins

Each saved score carries a `recordedAt` timestamp (`fit-for-cancer-fatigue-recorded-at`). A score is **fresh** if it was recorded within the last 12 hours or on the same local day. Older scores are **stale**, scores with no timestamp (saved before this change) are **unconfirmed**, and timestamps more than 5 minutes in the future count as stale.

- A possible safety concern (new chest pain, trouble breathing, gasping for breath, fainting, fever, bleeding…) always goes straight to Athena as ordinary chat: never held behind a check-in, never parsed as a score, never answered with cards.
- Freshness is re-checked when a message is sent, not only when the page last rendered.
- Score, zone and timestamp are always read from the same storage area, so an old untimestamped score never borrows a newer timestamp.
- A food or movement request without a fresh score is held behind a one-time check-in prompt (0–10 buttons, "Confirm N/10" for a stale score, or Skip). No network call is made until it resolves.
- The person can answer by tapping, or in free text ("About a 7, and no dairy" records 7/10 and sends the original request plus the restriction once). A topic pivot ("Forget food, I just want to talk") drops the held request and the reply shows zero cards.
- Skip keeps an old score stale; it never becomes today's score.
- Only intentional check-ins write. `utils/athenaTurnIntent.ts` rejects historical, hypothetical and quantity numbers ("I was 8/10 yesterday", "3 appointments"), decimals ("7.5/10"), and ratings of something else ("my pain is 8/10", "the soup is 8/10"). Messages sent while a request is held travel with it when it resolves. Opening Athena never records a check-in.
- The Energy Bank popover and the chat chips share one `recordFatigueCheckIn` path in `App.tsx`. Writes are keyed per turn (`turn:<id>`, `pending:<id>`), so retries never duplicate an Energy Bank entry.

## Swap exclusions

When someone asks for "another movement" or "a different recipe", the client derives `excludedMovementIds` / `excludedRecipeIds` from completed (not interrupted) turns and sends them in `ChatContext`. Exclusions are domain-scoped: asking for another movement never excludes recipes. A request to revisit an earlier option sends none. `api/gemini.ts` validates the lists (numeric IDs, at most 50 each) and enforces them in `executeBoundedRecommendationCalls` on both the legacy and SDK transports, JSON and streaming. Reset and clear drop them with the transcript.

## Browser-local health context

ATHENA chat history is memory-only apart from the tab-scoped recovery snapshot, but some supporting app context is deliberately browser-local:

- cancer type is stored by `utils/patientContextStorage.ts` with a 14-day expiry;
- Energy Bank history is browser-local and capped to the most recent 30 entries;
- fatigue score, fatigue zone, its `recordedAt` timestamp and daily-check-in state are persisted for continuity.

The logo menu on Athena (**Privacy > Clear Saved Browser Data**) and the Resources page expose the saved-data clear path, which clears browser-local context/history and resets ATHENA's in-memory session. In the logo menu the action opens a separate alert dialog ("Clear saved browser data?") rather than a second step inside the menu. Cancel gets focus first, Tab and Shift+Tab move between Cancel and Clear data, and focus returns to the logo button afterwards.

## Gemini/provider boundary

The browser never calls Gemini with an exposed API key.

`services/geminiService.ts` sends the current `ChatMessage[]` plus `ChatContext` to `/api/gemini`. For ATHENA, it requests `text/event-stream` and consumes app-level SSE events. The serverless handler owns:

- `GEMINI_API_KEY`;
- optional access-password verification;
- request-size/history validation;
- rate limiting;
- prompt construction;
- Gemini `streamGenerateContent` orchestration;
- first-party function declarations and execution;
- Gemini stream parsing and app-level SSE output.

The endpoint currently accepts at most 32 history messages, with per-message and total-character limits.

The same 25-second request timeout covers the full turn, including a second synthesis stream when a first-party tool is used.

The production project uses a billing-enabled paid Gemini API service. Under Google's current paid-service data terms, prompts and responses are not used to improve Google products by default. Fit For Cancer configures Gemini API project logging for 14 days; those provider-side logs may be reviewed by the operator for quality/safety evaluation and troubleshooting and can be deleted from project storage.

The app itself does not operate a server-side transcript database. Requests are still transmitted to Gemini to generate a response, so provider-side data handling is distinct from Fit For Cancer's browser-storage model.

## Streaming contract

ATHENA's app-level SSE response uses a deliberately small, strict contract:

- `event: delta` — carries the next text fragment;
- `event: reset` — clears any text/recommendations accumulated from a provisional first pass before a tool-backed synthesis response;
- `event: error` — carries a user-safe error once a stream has already begun;
- `event: done` — marks successful completion and carries structured recommendation refs.

Authentication, request validation and rate limiting run before the SSE response starts. If those checks fail, `/api/gemini` can still return an ordinary HTTP/JSON error response.

If Gemini returns normal conversational text on the first pass, those chunks are forwarded as they arrive. If a later function call appears in that same upstream stream, Fit For Cancer resets the client-visible provisional text, executes the deterministic tool, and streams the second synthesis response. Function calling is disabled on the synthesis pass.

### Stream-integrity rules

The client/server stream parsers deliberately fail closed rather than accepting a superficially complete but malformed response.

Current invariants include:

- CRLF boundaries are normalised without losing a split trailing `\r`;
- malformed JSON or invalid app-level event shapes poison the stream;
- unknown app-level events are rejected;
- `done` is terminal and later non-empty events invalidate the stream;
- a stream that ends without a valid `done` is rejected;
- upstream Gemini blocks must contain consumable text/function-call content or a valid terminal finish reason;
- empty text does not count as consumable upstream content;
- upstream completion is accepted only when the Gemini finish reason is valid for a completed response;
- malformed/truncated upstream data cannot be rescued by a later apparently valid block.

These checks are intentionally defensive because ATHENA updates user-visible health-related conversation incrementally.

## First-party recommendation tools

ATHENA currently exposes two deterministic app tools to Gemini:

- `recommend_movement`
- `recommend_recipe`

Their implementation is in `utils/athenaRecommendations.ts`.

### Division of responsibility

**Gemini owns:**

- understanding the user's natural-language intent;
- deciding whether a first-party recommendation tool is useful;
- choosing a small preference enum such as `walking`, `strength`, `zero_prep` or `high_protein`;
- explaining returned options conversationally.

**Fit For Cancer owns:**

- the current fatigue band;
- the eligible catalogue;
- item IDs and titles;
- the actual deterministic selection;
- canonical card content and safety notes;
- whether a requested preference matched.

Gemini must not invent an in-app item or override the server-side fatigue band.

### Quantity and compound requests

Each recommendation tool accepts an optional `count` of 1–3. If the user does not specify a quantity, the existing default remains up to three recommendations. The application validates and clamps explicit integer counts; invalid values fall back to the existing default.

A single user turn may request both recommendation domains. Gemini should emit at most one `recommend_movement` call and one `recommend_recipe` call in the same first-pass tool response. Fit For Cancer executes both against the same authoritative fatigue state and combines their canonical refs for the existing synthesis pass.

The server preserves function-response correlation if duplicate same-domain calls are emitted, but only the first operation for that domain is executed. Later duplicate operations are returned to Gemini as skipped and cannot multiply recommendation cards.

For conversational novelty requests such as "another recipe" or "something different", Gemini may set `avoid_previous: true`. Fit For Cancer derives the actual prior canonical IDs from structured recommendation refs already present in the current in-memory conversation and excludes same-domain IDs before deterministic selection. Gemini never supplies the exclusion IDs. If all eligible same-band items have already been shown, the tool reports no new result rather than repeating an old card.

This remains one bounded tool round followed by one synthesis call with function calling disabled. It is not an autonomous or recursive agent loop.

If the streamed first-pass selection finishes with `STOP` but produces neither usable text nor a complete tool call, ATHENA may retry that same selection once with unary `generateContent`. Gemini 3.6 Flash uses medium thinking on every generation call, including recovery, with a provisional 4096-token ceiling shared by thinking and output. Thinking text is excluded from user-visible replies. See the archived [Gemini 3 migration record](archive/athena-gemini3-migration.md) for the original validation gate, and the [model evaluation](evaluations/athena-model-quality-2026-11-04.md) for the current model choice. The recovered result returns to the existing bounded tool/synthesis flow, and no further retry loop is permitted.

If that recovery still produces no usable text/tool output, the server logs only response-shape metadata (finish reason, candidate/part counts and part kinds) for troubleshooting. Prompt text, response text, function arguments, fatigue/cancer context and conversation history are not included in that diagnostic.

### Fatigue-band behaviour

The current Green/Yellow/Red band is authoritative for recommendation selection.

A generic request such as “recommend an exercise” uses `preference: any`. ATHENA must not infer a seated or lying-down recommendation merely because the user has cancer or is receiving treatment.

If a specific preference has no match in the current band, the function returns other same-band items and marks the preference as unmatched rather than silently crossing into another band.

If no current fatigue band exists, the recommendation functions return no items instead of guessing an effort level.

## Catalogue parity

The serverless recommendation projection intentionally omits frontend-only assets such as images and detailed instructions.

`MOVEMENT_RECOMMENDATION_CATALOG` and `RECIPE_RECOMMENDATION_CATALOG` mirror the fields needed by the Gemini tool round. Regression tests compare those copied fields against the canonical frontend `MOVEMENTS` and `RECIPES` data so catalogue drift is detected.

Current recommendation coverage is 21 Movement items and 17 Nutrition recipes.

## Structured recommendation refs

The streamed completion event may contain refs shaped as:

```ts
{ kind: 'movement' | 'recipe', id: string }
```

The browser validates and deduplicates these refs. It does not trust Gemini-provided presentation data.

In the chat, `components/athena/AthenaCompactCard.tsx` resolves each ref against the canonical client-side catalogue and renders a compact card in the same shape as the Food and Movement cards: thumbnail, title and one meta line (zone dot and word, then items joined with "·", built by `components/athena/RecommendationMeta.tsx`). Unknown/stale IDs render nothing.

Tapping a card opens `components/detail/AthenaDetailSheet.tsx` over the chat, using the same `RecipeDetailContent` and `MovementDetailContent` as the library pages, so the safety note (Movement's collapsed "Before you start") and the source popover are the same everywhere. The sheet traps focus, returns focus to the card that opened it, restores the chat scroll position and uses a transient history entry so the phone back gesture closes it. The shared UI patterns are in the [Front-end UI guide](frontend-ui.md).

The older `AthenaRecommendationCard` (`components/AthenaRecommendationCard.tsx`, with an "Open in Movement" or "Open in Nutrition" button) is no longer rendered in the chat; only tests use it now. The deep-link behaviour it relied on still works: `?athena=<id>` on `/exercise` or `/nutrition` temporarily exposes the target even if an old manual filter would hide it, focuses/highlights it, and returns control to normal filtering as soon as the user changes a filter/search control.

Conversation export resolves recommendation refs back through the canonical catalogue so exported text contains the same recommendation details shown in the UI.

## Installed app and offline behaviour

`vite.config.ts` configures `vite-plugin-pwa`. The installed app is named **Fit for Cancer**, opens at `start_url: "/"` (Athena), and uses icons in `public/` generated from the logomark: `pwa-192x192.png`, `pwa-512x512.png`, `maskable-512x512.png` (Android adaptive icons), `apple-touch-icon.png` (180×180, iOS) and `favicon.ico` / `favicon.svg`.

What the service worker stores (Workbox precache, after one successful online visit):

- the app shell (`index.html`, JavaScript, CSS) and the bundled catalogue — recipes, movements and resources ship inside the JavaScript — plus their images, so Food, Movement and Resources keep working with no signal;

What it never stores:

- `/api/*` responses (passed through to the network), so no Athena reply is cached;
- `/baseline`: navigations are excluded from the offline fallback and the admin page's code is left out of the precache;
- transcript and carer PDF exports (in-memory `blob:` URLs);
- Google Fonts (the site's CSP `connect-src 'self'` would block the service worker from fetching them), so offline text uses the system font.

A first visit with no connection cannot load; offline support starts after one online visit.

**Offline in Athena.** `hooks/useOnlineStatus.ts` follows `navigator.onLine`. When offline, Athena shows a calm note, keeps any typed message in the box unsent, disables Send and Retry, and points to Food, Movement and Resources. "Just a chat" still works because it is local.

**Safe updates.** A new service worker downloads in the background and waits. Any tab on Athena's welcome screen with no conversation or unsent draft can request activation. Each tab still waits for its own safe moment before reloading. The worker (`sw.ts`) keeps older builds' fingerprinted assets available for tabs that still run the older app, so their offline links keep working. Each set of old assets is kept while any window that was open when it was set aside is still open; once those windows have closed or reloaded, the next activation removes it, and an activation with no open app windows removes them all. If no tab requests activation, the browser activates the update after all app windows close.

## Route and scroll behaviour

Normal entry to the Movement or Nutrition routes resets the document to the top. This prevents React Router's retained document scroll position from making a newly opened catalogue appear to start halfway down or at the bottom.

An explicit ATHENA recommendation deep link (`?athena=<id>`) is the intentional exception. That route skips the top reset so the page can focus and scroll to the exact recommended card.

Changing a filter or search control after arriving through ATHENA clears the deep-link exception and returns the page to normal filtering behaviour.

## Chat surface and exports

The visual conversation layer is source-owned and adapted from official Vercel AI Elements components. See [ATHENA + AI Elements](athena-ai-elements.md) for details, and the [Front-end UI guide](frontend-ui.md) for the wider UI rules.

The current surface includes:

- `Conversation` with a definite responsive, internally scrollable viewport;
- live-edge following for streamed responses;
- `Message` and `MessageContent` (the user's bubble is chartreuse fill with dark text);
- `PromptInput` multiline composer (chartreuse send button with dark text);
- `Suggestion` starter actions;
- an overlaid jump-to-latest control outside the scrolling viewport;
- voice dictation, currently switched off (see [Voice input](voice-input.md));
- compact recommendation cards attached to the assistant message that produced them, opening a detail sheet.

### Header and menu

`components/athena/AthenaHeader.tsx` is a three-part header: the logo menu on the left, "Athena" in the middle and an Energy Bank check-in popover on the right. The logo menu is the same Base UI menu used on every other page (`components/LogoMenu.tsx`), with extra groups for the chat:

| Group | Items |
|---|---|
| Browse (shared) | Athena, Browse Food, Browse Movement, Energy Bank, Australian Resources |
| Conversation & Data | Download chat transcript (.txt), Carer summary PDF, Start a new conversation |
| Project (shared) | About Fit for Cancer, Data & Roadmap, Support Fit for Cancer |
| Privacy | Clear Saved Browser Data (opens the alert dialog described above) |

A once-per-tab hint under the logo ("Tap the logo anytime...") fades after ten seconds or when dismissed.

### Exports

Per-message download controls are intentionally omitted. Both exports live in the logo menu under **Conversation & Data**, and they have different purposes:

- **Download chat transcript (.txt)** exports the current conversation plus canonical recommendation metadata through `utils/chatExport.ts`. It is disabled until there is something to export.
- **Carer summary PDF** generates a structured caregiver summary from the current fatigue score and browser-local Energy Bank history through `utils/caregiverPdf.ts`. It is not an ATHENA transcript.

Both files are generated in the browser. The caregiver PDF includes defensive page-flow handling for long check-in notes and ASCII-safe transliteration because jsPDF's built-in Helvetica font is not fully Unicode-capable.

The textarea remains editable while ATHENA is responding so the user can draft their next message. The submit control (and the voice control, when switched on) remains blocked during the active request, and `onSendMessage` also rejects concurrent sends.

## Public information architecture

Athena is the home screen at `/`. Every other page shares one `Layout` in `App.tsx`: a light `AppHeader` (logo menu, the section name and a "Back to Athena" button) and a slim footer with Resources, About, Data & Roadmap and Support links. There is no tab bar. The logo menu is the single way to move around.

| Route | Page |
|---|---|
| `/` | Athena (own layout, with `AthenaHeader`) |
| `/assistant` | Redirects to `/`, keeping any query string and hash |
| `/nutrition` | Food: recipe library |
| `/exercise` | Movement: movement library |
| `/energy-bank` | Energy Bank history and chart |
| `/resources` | Australian Resources (privacy card at `/resources#privacy`) |
| `/about`, `/data`, `/support` | Project pages |
| `/why-free` | Redirects to `/about` |
| `/baseline` | Admin console, behind its own sign-in, outside both layouts |
| anything else | Redirects to `/` |

With the `legacy` home entry (`VITE_HOME_ENTRY=legacy`) Home returns at `/` and Athena moves to `/assistant`.

Support is external through Ko-fi; the app does not operate an in-app payment flow or live fundraising tracker.

## Testing expectations

Changes to ATHENA should preserve regressions around:

- server request validation and error handling;
- SSE chunk parsing, `reset` semantics and incremental client rendering;
- malformed/truncated/post-terminal app stream handling;
- malformed/semantically invalid upstream Gemini stream handling;
- direct streamed replies and streamed tool synthesis;
- treatment-information and blood-cancer routing;
- deterministic same-band recommendation selection;
- explicit recommendation cardinality while preserving the default maximum of three;
- mixed Movement + Nutrition requests in one bounded tool round;
- duplicate same-domain call suppression and compound-call failure isolation;
- catalogue parity;
- Gemini function-call/function-response correlation;
- structured recommendation refs and stale-ref handling;
- cards/deep links/filter hand-off;
- normal Movement/Nutrition page-entry scroll vs explicit ATHENA targeting;
- chat transcript export (from the logo menu) and absence of repeated per-message download actions;
- caregiver-PDF layout, pagination and text-sanitisation;
- route-level transcript/draft continuity;
- local and cross-tab privacy clears;
- stale in-flight response invalidation;
- storage hydration safety;
- AI Elements keyboard, focus and scroll behaviour;
- the logo menu, clear-data alert dialog and compact-card source rules (`tests/athena-ui-refresh.test.tsx`);
- About/Support routing and canonical `/why-free` redirect behaviour when those public surfaces change.

For behavioural changes run:

```bash
pnpm test
pnpm lint
pnpm build
```

A green Vercel production/preview build validates the build/package path but does not mean the Vitest suite ran.

## Future boundary

ATHENA may become even more central to navigation and first-party Fit For Cancer capabilities, but future tools should follow the same rule established here:

> **ATHENA can interpret and explain; Fit For Cancer owns deterministic app state, content and safety-critical selection.**

Accounts or durable cloud chat history must be scoped separately with explicit retention, deletion, consent and privacy decisions rather than being added implicitly to the current session hook.

## SDK rollout and offline review

The server-only `ATHENA_TRANSPORT` setting chooses one adapter at request start:
`legacy` (the default during review) or `sdk`. Both use stable
`gemini-3.6-flash`, no sampling overrides, a provisional 4096-token maximum and medium thinking.
The SDK uses an explicit direct Google provider with the existing server key.
AI Gateway and Interactions are not used; Google usage, project logging and
billing remain separate from application diagnostics.

The SDK adapter must preserve the bounded selection/tool/synthesis workflow,
shared 25-second timeout, at most one empty-selection recovery and the existing
JSON and SSE contracts. Automatic provider retries are disabled. Provider text
from reasoning parts is excluded from visible replies. Invalid or incomplete
streams must not produce a successful app completion.

The synthetic-only offline review workflow is documented in
[ATHENA review workflow](athena-review-workflow.md). It provides a versioned
proposed baseline, advisory structured evaluator findings and at most three
examples for Billy. Baseline/evaluator results require human review. It does
not add production sample capture, patient-data imports, cloud storage, an
external evaluator service or autonomous configuration/deployment decisions.
