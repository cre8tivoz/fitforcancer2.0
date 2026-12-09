# ATHENA + AI Elements

ATHENA's chat surface uses **source-owned components adapted from the official Vercel AI Elements project**.

Current local primitives live under `components/ai-elements/`:

- `Conversation`, `ConversationContent`, `ConversationScrollButton`
- `Message`, `MessageContent`, `MessageResponse`
- `PromptInput`, `PromptInputTextarea`, `PromptInputSubmit` and composition helpers
- `Suggestions`, `Suggestion` (still in the folder and tested, but the welcome screen no longer uses them; see *Starting a conversation* below)

The four files are `conversation.tsx`, `message.tsx`, `prompt-input.tsx` and `suggestion.tsx`. Each local file contains an upstream source reference so future changes can be compared deliberately against the official project.

## Why the source is adapted locally

Fit For Cancer is an existing Vite + React 19 + Tailwind 4 app with:

- its own Gemini transport;
- its own `ChatMessage` contract;
- memory-only ATHENA session ownership;
- first-party Movement/Nutrition recommendation cards (compact cards that open a detail sheet);
- existing Markdown rendering;
- established privacy/reset behaviour.

The useful part of AI Elements here is the **composition and interaction model**, not a framework/provider migration.

The local adaptations therefore remove upstream assumptions that Fit For Cancer does not need, including:

- Next.js;
- AI SDK message/transport state;
- alternate-response branches;
- attachments and model selection;
- Streamdown;
- Radix ScrollArea;
- AI-SDK-specific conversation-download typing.

There is no Next.js migration and no AI SDK transport migration in this integration.

## Current interaction behaviour

### Conversation

The conversation surface is an accessible `role="log"` region with a definite responsive viewport height and its own vertical scrolling.

- A newly submitted user turn moves the conversation to the live edge.
- ATHENA's response is rendered incrementally as streamed text arrives.
- If the user remains at the bottom, new streamed content follows naturally.
- If the user scrolls back while ATHENA is responding, the app does not forcibly yank them to the newest message.
- `ConversationScrollButton` appears when the user is away from the live edge.

The jump control is deliberately rendered through a portal into the non-scrolling conversation wrapper. This keeps it visually overlaid on the scrollport instead of allowing it to scroll away with a long transcript.

### Messages

ATHENA replies use `Message` / `MessageContent` composition while continuing to render existing Markdown through `MarkdownMessage`.

The pending assistant message is created when the user sends. Before the first text chunk arrives the UI can show the thinking state; once streaming starts, the same message is updated progressively rather than appending a sequence of partial messages.

If the server emits an app-level `reset` event because a first-pass Gemini stream later requests a first-party tool, the accumulated provisional text is cleared and the same pending message is reused for the streamed synthesis response.

First-party compact cards (`components/athena/AthenaCompactCard.tsx`) stay attached to the assistant message that produced their structured recommendation refs. Recommendation refs are attached when the streamed response completes. A card opens the shared detail sheet (`components/detail/AthenaDetailSheet.tsx`) rather than leaving the chat. See the [Front-end UI guide](frontend-ui.md) for how the cards are built.

Per-message download controls are intentionally not rendered inside ATHENA replies.

### Prompt input

ATHENA uses the `PromptInput` composition pattern with a multiline textarea.

- `Enter` sends.
- `Shift+Enter` inserts a newline.
- IME composition is respected before Enter is treated as submit.
- voice dictation is switched off until it works on iPhone and iPad. See [Voice input](voice-input.md).
- while ATHENA is responding, the textarea stays enabled so the next thought can be drafted without enabling a concurrent send. Keyboard submission can retain textarea focus; clicking the send button moves focus to that control and the current UI does not automatically refocus the textarea.
- submit (and voice, when switched on) controls remain blocked during the active request, and the page-level send handler also rejects concurrent requests.

### Export controls

ATHENA has two export actions. They are not interchangeable, and both now live in the logo menu in the header, under **Conversation & Data**:

- **Download chat transcript (.txt)** exports the current conversation and canonical recommendation metadata through `utils/chatExport.ts`.
- **Carer summary PDF** generates a structured fatigue/Energy Bank summary through `utils/caregiverPdf.ts` and does not contain the ATHENA transcript.

Keeping both out of individual `Message` components prevents repeated download actions from accumulating inside the conversation log.

### Starting a conversation

The welcome screen shows a row of direct destinations (Food, Movement, Australian Resources and "Just a chat") as ordinary links and a button in `AthenaAssistantPage.tsx`. They are not built from the `Suggestion` primitive.

## Styling rules for this surface

These match the rest of the app. The full guide is [Front-end UI guide](frontend-ui.md).

- **Chartreuse (`brand-lime`, `#c8e44a`) is a fill only.** In the chat it fills the user's message bubble and the send button, always with dark `brand-ink` text. It is also the fill of the logo-menu hint and the small "thinking" dot. It is never text, a border or a focus ring. `tests/athena-ui-refresh.test.tsx` fails if `ring-`, `border-`, `text-`, `outline-` or `divide-brand-lime` appears in the Athena UI files.
- **Focus uses `ring-ring`** (dark olive `#4d5c12`). The prompt box uses `focus-within:border-ring focus-within:ring-ring/30`.
- **Tap targets** are at least 44px (`min-h-11`, `min-w-11`) on buttons, including the jump-to-latest button and the send button.
- **No emoji or decorative icons.** Zones appear as a `ZoneDot` plus the word.
- **Reduced motion** is respected: the conversation uses `usePrefersReducedMotion` to switch smooth scrolling to instant, and the arrival highlight in `index.css` is switched off.

## State and transport boundaries

The AI Elements layer does **not** own chat state, persistence, model selection or network transport.

Those remain Fit For Cancer responsibilities:

- `useAthenaSession` owns transcript, draft, loading state and stale-request invalidation.
- `services/geminiService.ts` owns the browser request contract and consumes the app-level SSE response.
- `/api/gemini` owns Gemini orchestration, server-side streaming and first-party tool execution.
- Movement/Nutrition recommendation refs/cards remain Fit For Cancer data/UI (`AthenaCompactCard`, `AthenaDetailSheet`).
- privacy clear/reset and cross-tab invalidation remain app-owned behaviour.
- chat transcript and caregiver PDF generation remain Fit For Cancer-owned client utilities, not AI Elements features.

ATHENA requests `text/event-stream` from `/api/gemini`. The server can emit `delta`, `reset`, `error` and terminal `done` app-level events. If Gemini first requests a Movement/Nutrition tool, Fit For Cancer executes the deterministic tool before the second Gemini synthesis response is streamed. Function calling remains disabled on that second synthesis pass.

The browser transport retains a JSON fallback for non-streaming responses and test/backwards-compatible callers.

For the complete flow see [ATHENA architecture](athena-architecture.md).

## Updating the local adaptations

Do not blindly replace these files with a newer upstream snapshot.

When reviewing a future AI Elements update:

1. compare the relevant official component source against the local file;
2. identify useful interaction/accessibility improvements;
3. preserve Fit For Cancer's Vite/Gemini/session boundaries;
4. preserve the current export placement (logo menu, under Conversation & Data) unless there is an explicit product decision to change it;
5. avoid introducing AI SDK, Next.js or new runtime dependencies unless there is a separately approved architectural reason;
6. run the ATHENA UI/session/streaming regression suite after any behavioural change.

The local files are intentionally source-owned components, not frozen forks and not unrelated custom widgets.
