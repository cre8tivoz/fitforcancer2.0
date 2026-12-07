# Fit for Cancer · Athena app unification

Design and architecture handover · 7 December 2026 · Exploration against main at `c013c52`

## The experience to build

Open **Fit for Cancer** and Athena is there. A person can talk about their day, ask for something practical, or go straight to the food, movement and resources they already know. When Athena suggests something from the catalogue, the person can use it where they are. Fit for Cancer remains the name on the website and phone icon.

**First design decision:** make conversation optional and practical help immediately reachable. On a difficult day, typing “what can I eat?” and tapping “Food” should both be reasonable ways in. On a day when someone just wants company, Athena should be able to hear them out without offering a card.

## What the journeys tell us

| Evidence | What happened | Consequence for the design |
|---|---|---|
| Earlier treatment-day test conversations, August, recovered through prior-chat summaries | Testers described being heard, asking about treatment and preparing questions for the team. Repeated reassurance could feel scripted. | Allow a plain conversation with no check-in gate. Keep sources and carer export within reach without decorating every reply with controls. |
| Earlier mixed food and movement test, August, reported in a previous chat | One combined request ended in a streaming error. Later requests returned separate cards. Changing fatigue mid-chat was another reported trouble spot. | Test recovery and a changed score in the same conversation. A successful first reply alone tells us little about either. |
| Recorded November synthetic run, case `repeat`, Flash-Lite | At fatigue 7, three consecutive turns completed. Movement IDs were 16, 17, 18 and recipe IDs were 10, 11, 12. Each turn produced one of each. | Use this exact fixture as a design walkthrough. Six cards must stay distinguishable and usable. This recording establishes the handler output on its tested revision. Opening, closing and scrolling those six cards on a phone still needs demonstration. |
| November assessment across configurations | In the original comparison, prose sometimes mentioned fewer items than the cards showed. Earlier meal requests produced drinks. The patched assessment recorded 54 completed replies from 54 on full Flash 3.6. | Count and label cards from the actual results. Retain “no suitable meal” as a useful outcome. A completed stream alone says nothing about whether the answer fits the request. |

### A conversation worth preserving · 27 November

The three overlapping Gemini 3.6 Flash records document one conversation. After selecting fatigue 3/10 and choosing “Just a chat”, the tester talked about how frustrating it felt when people assumed they were well. Athena listened. When the tester asked for words they could use in response, Athena offered three short options in different tones. The tester explicitly said they were helpful and might try them. This is an observed outcome for one person. The records show the dialogue; they do not show the phone interface.

| Moment | Design implication |
|---|---|
| A low fatigue score and a difficult day coexisted. The person asked what Athena could do, then chose to vent. | Let users skip the score and chat immediately. Offer a short orientation on request. Clear starter choices once the person is talking. |
| Listening turned into practical help when the person asked for words to say. | Keep this within ordinary chat. Offer a few short lines that sound natural to say aloud. Leave the choice of tone with the person. Review any suggested line that introduces a medical claim or implies the speaker can control another person’s reaction. |
| After the tester said the suggestions helped and thanked Athena, she asked about their plans. The tester then said they were leaving. | Let thanks stand as a possible ending. A brief acknowledgement can close a useful exchange. Keep the composer available for anyone who chooses to continue. |
| After saying goodbye, the tester came back with one last question about Athena’s name. Athena answered it. | Keep “Athena” visible in the conversation header with Fit for Cancer as the product name. Test whether a newcomer can identify both after scrolling. The question is a reason to test discoverability; it does not establish what was visible. |

**Acceptance journey.** Enter with a low score, vent, ask for a sentence to use, thank Athena, then come back for one last question. Check that Athena follows each change without a fresh check-in, a catalogue suggestion or a new session. Verify that the suggested wording is easy to scan on a phone and that a goodbye leaves the person free to stop or type again. Repeat with the check-in skipped.

### From recommendations back to conversation · Gemini 2.5 Flash

Two additional owner-supplied request/response records identify Gemini 2.5 Flash. They capture consecutive points in one conversation. The first ends with Athena accepting a switch to chat. The second carries that exchange forward and includes her answer to a question about keeping a cancer diary. These records show a longer journey than the earlier instructions-only extract.

| What happened in the exchange | What the builder should test |
|---|---|
| The first combined request produced a streaming error. After rephrasing, the person received text naming two movements and a recipe, then requested the categories in reverse order and later one of each. | Offer retry on the original turn. Honour requested order and quantities in both prose and cards. Verify the structured IDs and rendered cards separately; the supplied history establishes the wording. |
| The old interface called the score “energy”. After changing it from 4 to 1, the person asked for something gentle. Athena described a 15–30 minute brisk walk as gentle. | Label the scale consistently as fatigue and show its endpoints. A low fatigue score still permits a request for something gentle. Apply that preference within the eligible options and describe the selected item accurately. |
| Asking for another recipe returned the same muffins. Pointing out the repeat elicited an acknowledgement and a question. Asking specifically for meat finally produced a different dish. | Treat a repeat correction as a request to act. Exclude the previous recipe ID, carry forward relevant constraints, and return a different eligible option or explain that the catalogue is exhausted. Leave the movement choice alone. |
| The person then asked to chat and raised the idea of keeping a diary. Athena followed the change of subject and explained several possible uses while leaving the decision with the person. | Exercise the whole transition within one session. Earlier cards stay available in the transcript. Subsequent conversation can proceed without additional recommendation cards, a new check-in or a switch to a separate chat screen. A diary question can be answered conversationally. |

Use this as a historical regression journey. Replay it on the proposed experience before drawing conclusions about the current model or the implementation. The earlier 3.6 example covers a different conversation, so neither establishes a head-to-head model comparison. Raw exports remain private.

The November evaluation covers 34 distinct synthetic scenarios across 194 trials, including repeats. Its fixtures include venting, brain fog, a restriction mentioned before a food request, an infusion-day topic change and a new symptom after a movement suggestion. Start with these. [Evaluation and method](evaluations/athena-model-quality-2026-11-04.md) · [Recorded results](evaluations/athena-food-fix-results-2026-11-04.json) · [Journeys and expectations](../tests/fixtures/athena-model-quality.json)

**Provider logs.** The project owner reports a 55-day history in AI Studio. The project log view could not be inspected in this review. Google documents configurable retention up to 55 days and project-specific logging settings. Before the window rolls forward, a builder with project access can locate known synthetic test requests by date and prompt, match the turns against the fixtures, and record additional design findings. Distinguish separate selection and synthesis calls from separate conversations. Keep raw production conversations out of the public handover. The app’s operations console records limited SDK attempt metadata over a 28-day window and cannot reconstruct these journeys. [Google log settings](https://ai.google.dev/gemini-api/docs/logs-datasets) · [App operations](athena-operations.md)

## What goes where

| Surface today | Proposed destination and behaviour |
|---|---|
| Home and `/assistant` | One Athena entry at `/`. Keep the assistant URL working. First visit shows a short introduction, an immediately usable composer and compact access to Check in, Food and Movement. Once the conversation starts, reclaim the welcome space. |
| Fatigue check-in and Energy Bank | Offer a labelled 0–10 check-in inside Athena when relevant. State that higher means more fatigue. Show the last score as previously recorded until its timing is known. Keep trends and history at `/energy-bank`. Opening the app must never create a check-in. |
| Movement and Nutrition | Open suggested items inside the conversation. Keep `/exercise` and `/nutrition` for deliberate browsing, filtering, existing bookmarks and shared item links. “Browse all” is a secondary action. |
| Evidence, About, Data & Roadmap, Support | Keep direct pages and stable links. Give Evidence & Resources a visible path from the opening screen, including for a carer who never messages Athena. Label the project support link clearly so it cannot be mistaken for treatment support. |
| Transcript, carer PDF and clear data | Offer exports from a conversation actions menu with distinct labels. Keep clear-data access discoverable from Resources and the chat menu. Describe what will be cleared before the user acts. |
| `/baseline` | Retain the separate authenticated admin route and its existing access controls. Patient navigation does not need an admin entry. |

## One complete mobile walkthrough

This is a proposed interaction script. The checks below extend the recorded journeys with interface actions.

1. Open Fit for Cancer and type “Something to eat and one movement please”. If there is no usable score, Athena asks once how tired the person feels. Keep the original request pending while they tap **7/10**. Complete it without making them type it again. Permit a person to skip and browse.
2. Present a short reply and two compact cards. Show the item name, effort or preparation time where available, and an action such as **View recipe** or **View movement**. Use text alongside the existing fatigue colours. Keep the catalogue’s relevant safety wording with the instructions.
3. Tap **View recipe**. Show ingredients and method in a detail panel. Closing it restores the same card, scroll position and keyboard focus. Opening details is local and makes zero AI calls. Use the same interaction for movement instructions. Only one detail panel is open at a time.
4. Type “Another movement please”. Return one eligible movement, retain the previous recipe and exclude previously suggested movements where possible. If the eligible list is exhausted, say so. If both were requested, return both or account for the missing result.
5. Change fatigue to **4/10**. Acknowledge the new score once. New recommendations use the yellow band. Keep earlier cards attached to their original turn and identify their earlier score where needed. If a response to the old score is still in flight, prevent its result from appearing as a current suggestion.
6. Switch to “Actually, I just want to talk”. Athena follows the topic. Visit Resources and return. The current tab retains the transcript and draft. A full relaunch follows the existing memory-only chat policy.

**Accessibility and fatigue.** Prototype the panel as a full-height sheet on a narrow phone and a dialog on a larger screen. Provide a visible Close button, Escape, focus containment and return to the invoking button. Opening the keyboard must keep the composer and send action reachable. Check large text, screen reader order, reduced motion and one-handed use. New text follows the bottom only while the reader is already there. Opening a detail panel, reading an older turn or receiving a new card must never pull focus to the latest message. Test voice input with typing available as a fallback. [Existing card design research](card-ui-polish-mobbin-research.md)

## Architecture and ownership

| Area | Builder’s change |
|---|---|
| Routes and session | Keep a single `useAthenaSession` above route changes in `App.tsx`. Render the same Athena experience at the home entry and support old links. Split first-visit UI from the chat page’s current score-dependent starter choices. Preserve deep-link filters and back navigation. |
| Card data and presentation | Keep the server’s catalogue selection and structured `{kind, id}` references. Resolve each ID against the existing catalogue on the client. Extract reusable detail content from `MovementCard` and `NutritionCard`; let `AthenaRecommendationCard` invoke it from a compact summary. Mount the panel outside the scrolling transcript. Audit the recipe component’s mount-time focus and body-scroll effects before reuse across multiple messages. |
| Fatigue and current context | Use the existing fatigue state and Energy Bank write path. A tap and an explicit score in chat should update the same state. Distinguish an intentional recorded check-in from displaying an old score or retrying a request. Capture score and band with the recommendation turn in memory. Higher fatigue means less available energy: 0–3 green, 4–6 yellow, 7–10 red. |
| Follow-up and failure | Keep meal restrictions, requested quantities and earlier catalogue references across follow-ups. Preserve the bounded tool round and final synthesis. Attach cards only after a valid terminal response. On interruption offer retry, retain the user’s turn and draft, and avoid duplicate cards or check-ins. Clear/reset must invalidate outstanding replies and dismiss open details. |
| Privacy and continuity | Keep active chat in memory, including historical turn context. Preserve existing browser-local fatigue/history controls and cross-tab clears. Keep patient text, scores and dietary or treatment details out of URLs and analytics. Check that exports reflect completed turns and their original recommendations after a score change. |

Implementation anchors: [routes and state](../App.tsx) · [chat](../components/AthenaChatPage.tsx) · [recommendation hand-off](../components/AthenaRecommendationCard.tsx) · [movement](../components/MovementCard.tsx) · [nutrition](../components/NutritionCard.tsx) · [session contract](athena-architecture.md)

## SDK work and phone installation

**SDK.** The checked-in configuration selects Gemini 3.6 Flash. The server switch `ATHENA_TRANSPORT` chooses the Vercel AI SDK path when set to `sdk` and otherwise selects legacy. The migration record specifies Generate Content. An Interactions API migration, especially one introducing provider-managed conversation state, would be a separate architecture decision. The production switch and published tuning were not verified here. The first card prototype can use recorded references without depending on either transport. [Current configuration](../api/_lib/athenaConfig.ts) · [Migration record and release checks](athena-gemini3-migration.md)

For SDK verification, record the revision, transport, model and tuning version. Use the same synthetic inputs against both paths in preview. Cover direct text, the three-turn paired request, restrictions, a corrected meal request, a change in fatigue, a topic change and interrupted synthesis. Check final IDs, quantities, voice, time to first visible response, completion and retry. Include multiple follow-ups to exercise the provider’s tool history. Separate interface defects from handler defects by replaying the same recorded references through the UI. Switch transport independently of making Athena the homepage.

**Home-screen installation.** The Vite configuration already declares a manifest and Workbox precaching. It lists the same logo URL at two sizes and a recovery-focused app description. Inspect the built asset URLs, actual icon sizes and launch path. Test adding Fit for Cancer to an iPhone and an Android home screen, opening directly into Athena, updating and reopening. Choose the offline promise after verifying what the built service worker serves. A sensible first target is an app shell and bundled catalogue text after a successful online visit. Show connection status and a retry action for chat. Keep API replies, admin data and exports out of caches. Test first visit offline separately from repeat visit offline, and an update during a chat or open recipe. [PWA configuration](../vite.config.ts)

## State contracts and mobile PWA guardrails

Use these contracts across the interface, session and server handler.

| Edge case | Required behaviour |
|---|---|
| Score freshness | A timestamped score is usable if it was recorded within the past 12 hours or on the same local calendar day. Test both a recent score across midnight and a same-day score older than 12 hours. Show an older score with its age, for example *Last recorded yesterday · 7/10*. Treat unknown timestamps as needing confirmation. When a recommendation needs a fresh score, ask once and offer three actions: confirm the previous score, choose a new value, or skip and browse. |
| Waiting for a score | Store the outstanding request in structured session turn context. “About a 7, and no dairy” should supply the score and add the restriction before continuing the original request. “Forget food, I just want to talk” should cancel the pending recommendation and continue the chat without cards. |
| Energy Bank writes | Record an intentional current check-in through an explicit score tap or a structured current-fatigue field. Key the write by turn ID so a retry records it once. Replace client-side number extraction from chat prose. Past or hypothetical scores must never overwrite current fatigue or create history entries. |
| Swapping an item | Derive `excludedMovementIds` and `excludedRecipeIds` from completed turns in `useAthenaSession`. Pass them into the server catalogue filter on both `legacy` and `sdk`. Apply the exclusion to the requested category. Reset clears both sets. An explicit request to revisit an item makes that item eligible again. |
| Score change or reset during a reply | Give each active stream an `AbortController`. A score change or **Clear data** aborts the stream immediately. Invalidate its turn so late payloads cannot restore text or cards. On a score change, record and acknowledge the new value once. Let the person explicitly retry or send the next message. |
| Back from a detail sheet | At `/`, push a transient sheet marker with `history.pushState`, preserving router state and keeping the URL free of patient text, score and item details. Dismiss on `popstate` and restore focus to the invoking card. The Close button consumes the same history entry once. Test Android hardware Back and iOS edge-swipe, including after repeated opens. |
| iOS background reload and privacy | Test a 10–15 minute screen lock with an open recipe in Safari and the installed app, and separately force a reload. Evaluate tab-scoped `sessionStorage` for the active transcript and draft. Keep memory-only behaviour as the baseline until reload recovery, tab closure, session restoration and cross-tab **Clear data** have been tested. Clear data must immediately wipe memory and any recovery copy. Exclude local storage, URLs, caches and server storage as transcript recovery mechanisms. Document the chosen boundary in `athena-architecture.md`. |

**Model portability and Vercel runtime.** Keep model selection in `api/_lib/athenaConfig.ts` and exercise the SDK through `ATHENA_TRANSPORT=sdk`. Evaluate candidate models such as `gemini-4-hydrogen` against the 34 synthetic scenarios before changing production defaults. The historical comparison comprised 194 trials including repeats. On Vercel Hobby, verify Fluid Compute is enabled and check the deployed function’s effective duration alongside Athena’s own request deadline. Exercise a bounded tool round and streaming synthesis through terminal completion on preview.

## Build order and sign-off

| Stage | Evidence to bring back |
|---|---|
| 1. Mobile design preview | Clickable first visit, returning visit, vent-only conversation, two-card reply, open detail, changed fatigue and connection failure. Try finding a recipe and an Australian support resource without typing. Record where someone hesitates or loses their place. |
| 2. Working slice on the existing assistant route | Replay the worked journey with the real shared card components. Demonstrate that opening details needs no model request, a swap honours scope, and returning from Resources preserves the draft. Verify with large text and keyboard or screen reader. |
| 3. SDK and regression check | Record pass/fail by scenario and transport. Reuse the existing streaming, recommendation, session-persistence and food-constraint tests. Add targeted coverage for shared details, duplicate check-ins, stale in-flight responses and focus restoration. |
| 4. Home entry and installation | Change the home route after the slice works. Check existing URLs, exported content, clear data, phone installation, offline limits and updates. Keep the previous home entry reversible independently of the transport setting. |

The first review decision for the project owner is whether someone who is tired can open a recommendation, use it, and resume talking to Athena without having to remember where they were. The longer-term decisions are how prominently to show browsing on the home screen and which catalogue content to promise offline. Both can be settled with the mobile preview.
