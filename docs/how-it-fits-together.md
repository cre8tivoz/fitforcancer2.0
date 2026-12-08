# How Fit For Cancer fits together

Five small pictures that show how the app hangs together. They are written for anyone who forks or helps on the project, including people who do not write code. The pictures are drawn with Mermaid, which GitHub shows automatically, so you do not need any special tools to see them.

Each picture has a short "Where this lives in the code" list so you can jump to the real files.

## 1. App shell and pages

Fit For Cancer is a single web page that swaps its content as you move around. ATHENA, the treatment-day companion, is the front door at `/`. Almost every other page sits inside a shared frame with one header and a slim footer. The older baseline page at `/baseline` is the exception and has no frame. Old links such as `/assistant` and `/why-free` are sent to their new homes so bookmarks keep working.

```mermaid
flowchart TD
  A["Browser opens the app"] --> B{"Which address?"}
  B -->|"/"| C["ATHENA page<br/>own header: AthenaHeader"]
  B -->|"/assistant"| D["Redirect to /"]
  B -->|"/why-free"| E["Redirect to /about"]
  B -->|"/baseline"| J["Baseline page<br/>no shared frame"]
  B -->|"a known page"| F["Shared frame<br/>AppHeader + footer"]
  B -->|"unknown address"| D2["Redirect to /"]
  D --> C
  D2 --> C
  E --> F
  F --> G["Movement /exercise<br/>Food /nutrition<br/>Energy Bank /energy-bank"]
  F --> H["Resources, About<br/>Data and Roadmap, Support"]
  G --> I["Item detail sheet"]
```

Good to know:

- ATHENA does not use the shared frame. She has her own header (`AthenaHeader`), and the page fills the screen.
- The shared frame (`Layout` in `App.tsx`) has the sticky `AppHeader`, the page, and a slim footer with Resources, About, Data & Roadmap and Support. Both headers open the same logo menu (`LogoMenu`).
- Unknown addresses go back to `/`.
- There is a "legacy" switch. If the app is built with `VITE_HOME_ENTRY=legacy`, the old home page returns at `/` and ATHENA moves to `/assistant`. The default is ATHENA at `/`.
- The ATHENA conversation lives above the routes, so visiting Food or Resources and coming back keeps your chat.

Where this lives in the code:

- `App.tsx` for the routes, redirects, `Layout` and footer
- `utils/homeEntry.ts` for the `HOME_ENTRY` switch
- `components/athena/AthenaHeader.tsx` and `components/AppHeader.tsx` for the two headers
- `components/LogoMenu.tsx` for the shared menu
- `components/MovementCard.tsx` and `components/NutritionCard.tsx` for the detail sheets

## 2. How a question to ATHENA travels

When you send a message, the app sends your chat and a small summary of your context to its own server. The server checks the request, asks the AI model, and streams the answer back word by word. If the model wants a Movement or Nutrition suggestion, the server looks it up in Fit For Cancer's own catalogue and asks the model to write the final reply around it.

```mermaid
flowchart TD
  A["You type a message"] --> B["useAthenaSession<br/>services/geminiService.ts"]
  B -->|"POST /api/gemini<br/>(streamed)"| C["api/gemini.ts checks:<br/>rate limit, optional password,<br/>request shape"]
  C --> D["Model first pass"]
  D -->|"no suggestion needed"| G["Stream the reply"]
  D -->|"wants a suggestion"| E["Catalogue lookup<br/>by Fit For Cancer code"]
  E --> F["Model second pass<br/>writes the reply"]
  F --> G
  G -->|"delta, reset, error, done"| H["Message and compact<br/>recommendation cards"]
  H --> I["Tap a card: the detail sheet<br/>opens over the chat"]
```

Good to know:

- There is one catalogue round at most per message. It is not an open-ended agent.
- If the model starts writing and then asks for the catalogue, the server sends a `reset` event so the half-written text is dropped.
- The server can run the model through either of two transports, chosen by the `ATHENA_TRANSPORT` setting (`sdk` or the default `legacy`). Both follow the same steps and the same catalogue tools.
- If the server needs a chat password, the app asks once and keeps it for the tab only.
- Too many requests from one place get a "please wait" reply.

Where this lives in the code:

- `hooks/useAthenaSession.ts` and `hooks/useAthenaAssistant.ts` for the conversation and turn logic
- `services/geminiService.ts` for the request, password prompt and stream reading
- `api/gemini.ts` for checks, both transports and the stream events
- `api/rateLimit.ts` for the rate limit
- `api/_lib/athenaConfig.ts` for `ATHENA_TRANSPORT`
- `components/athena/AthenaCompactCard.tsx` for the cards in the chat, and `components/detail/AthenaDetailSheet.tsx` for the sheet they open (via local state in `components/AthenaAssistantPage.tsx`, without changing the page)
- `/exercise?athena=ID` and `/nutrition?athena=ID` are direct links: the library page scrolls to that item's card and moves focus to it. They do not open the detail sheet
- Deeper detail: `docs/athena-architecture.md`

## 3. Who decides what

ATHENA's model and Fit For Cancer's own code each do a different job. The model listens and explains. Fit For Cancer decides which exercise or recipe is allowed and shown.

```mermaid
flowchart LR
  subgraph M["The AI model"]
    M1["Understands what you asked"]
    M2["Explains in friendly words"]
  end
  subgraph F["Fit For Cancer code"]
    F1["Owns the Movement and<br/>Nutrition catalogue"]
    F2["Applies green, yellow<br/>and red rules"]
    F3["Applies safety notes<br/>and food limits"]
    F4["Picks the final items"]
  end
  M1 -->|"asks for a suggestion"| F1
  F1 --> F2 --> F3 --> F4
  F4 -->|"chosen items"| M2
```

Good to know:

- Suggestions shown as cards always come from the catalogue lookup, never from the model's own wording.
- The zone, any food restrictions and items you have already seen (so "another one" gives something new) are passed to the catalogue lookup.
- ATHENA is not a doctor. She does not tell anyone which treatment to choose, or change doses or timing.

Where this lives in the code:

- `api/gemini.ts` runs the lookup (`executeAthenaRecommendationTool`) and passes in zone, exclusions and food restrictions
- `utils/athenaRecommendations.ts` holds the catalogue lookup rules
- `movements.ts` and `constants.ts` hold the catalogue
- `types.ts` (`ChatContext`) lists what the client sends
- `docs/athena-recommendation-correctness.md` explains how correctness is checked

## 4. What stays on your device

There are no accounts and no Fit For Cancer database of chats or health history. Your Energy Bank and settings live in your browser. Your chat is sent through the Fit For Cancer server to the AI provider so ATHENA can reply, and is not saved by the app.

```mermaid
flowchart TD
  subgraph D["On your device"]
    L["Browser storage that stays:<br/>cancer type, last 30 Energy Bank<br/>check-ins, current score and zone"]
    S["This tab only:<br/>chat recovery copy,<br/>chat password if asked"]
    R["In memory:<br/>your chat and draft"]
  end
  R -->|"chat and context<br/>for each reply"| V["Fit For Cancer server<br/>no database for chats"]
  V --> P["AI provider"]
  D -.->|"separate, anonymous"| A["GoatCounter<br/>page and event counts"]
  X["Clear Saved Browser Data"] -->|"also tells other open tabs"| D
```

Good to know:

- Browser storage (`localStorage`): cancer type (expires after 14 days), Energy Bank history (latest 30 entries), current fatigue score, zone and time and the "check-in logged" flag (the app also keeps a tab-only copy of these), and a few small markers such as the clear signal.
- Tab-only storage (`sessionStorage`): a recovery copy of your chat so a reloaded tab does not lose it (normally the last 80 messages; a message still waiting for its reply, and anything after it, is always kept, and the copy is dropped if it grows past about 250 KB), and the chat password if the server asks for one. The browser throws both away when the tab closes.
- The server does not store chats. The provider keeps logs for a limited time under its own terms; see `SECURITY.md`.
- Analytics are anonymous page views and a few events. One of them records the cancer category when someone changes the cancer-type selector (`trackCancerTypeSelected` in `utils/analytics.ts`). They never include your fatigue score, notes or chat.
- Clearing saved data resets the chat and removes the cancer type, Energy Bank history, fatigue keys, recovery copy and the repeat check-in marker, then tells every other open tab to do the same. It does not remove the chat password; that goes when the tab closes.

Where this lives in the code:

- `utils/patientContextStorage.ts` for cancer type and Energy Bank history
- `hooks/useFatigueState.ts` for score, zone and the clear signal
- `hooks/useAthenaSession.ts` for the recovery copy
- `services/geminiService.ts` for the chat password
- `utils/analytics.ts` for what analytics may send
- `App.tsx` (`clearSavedData`) for the clear
- `SECURITY.md` for the full privacy notes

## 5. From fatigue check-in to suggestions

A check-in is one number from 0 (no fatigue) to 10 (worst fatigue). The number becomes a traffic-light zone, and that zone shapes what the app shows.

```mermaid
flowchart TD
  A["Check-in: score 0 to 10"] --> B{"Zone"}
  B -->|"0 to 3"| G["Green"]
  B -->|"4 to 6"| Y["Yellow"]
  B -->|"7 to 10"| R["Red"]
  G --> C["Saved score, zone and time"]
  Y --> C
  R --> C
  C --> H["Energy Bank history<br/>latest 30 entries"]
  C --> M["Movement and Food pages<br/>start on your zone"]
  C --> T["ATHENA context<br/>score and zone"]
```

Good to know:

- Only a clear check-in is written to Energy Bank: a tap on the score picker, or a chat message that plainly states a score.
- Changing your score during a reply stops that reply, so the answer matches your new score.
- On the Movement and Food pages you can pick another zone, or show all.
- A score counts as fresh for 12 hours or the same local day. Older scores are treated as stale and ATHENA asks you to confirm or update before using them.

Where this lives in the code:

- `utils/fatigueScore.ts` for the zone rule and score detection
- `App.tsx` (`recordFatigueCheckIn`) for the single save path
- `utils/patientContextStorage.ts` for Energy Bank history
- `components/EnergyBank.tsx` for the history page
- `components/ExercisePage.tsx` and `components/NutritionPage.tsx` for the zone filters
- `docs/athena-architecture.md` for score freshness and check-in rules
