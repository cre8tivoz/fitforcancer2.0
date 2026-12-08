# Front-end UI guide

This is the one place for how the Fit For Cancer screens are built and why. It is written for anyone who forks the repo or wants to help, including designers.

It replaces the scattered UI notes from before the refresh. The history of the refresh is in [UI refresh plan](archive/ui-refresh-plan.md). For diagrams of the app shell, routes and data, see [How it fits together](how-it-fits-together.md).

## Contents

1. [Design principles](#design-principles)
2. [Tokens: colours and type](#tokens-colours-and-type)
3. [Component layer](#component-layer)
4. [The app shell](#the-app-shell)
5. [Page patterns](#page-patterns)
6. [Accessibility rules](#accessibility-rules)
7. [How to add or change a UI piece](#how-to-add-or-change-a-ui-piece)
8. [How the UI is tested](#how-the-ui-is-tested)

## Design principles

These were agreed on 8 December 2026 and are all in the code now.

1. **Inform and support, not caution.** No warnings, disclaimers or legalese up front. Safety notes sit in a quiet, collapsed "Before you start" accordion in the Movement detail sheet. Athena's red-flag symptom replies in chat are chat behaviour and stay as they are.
2. **One menu everywhere.** Every page uses the same light header and logo menu. There is no tab bar.
3. **No chips.** Cards do not carry category pills. A filter is one menu button, for example "Energy: Yellow".
4. **Images fit their cards.** A fixed shape with `object-cover`, except step-strip images, which are shown whole (see [Library cards](#library-cards)).
5. **Sources sit behind a popover.** A small "Source" button in the detail sheet opens the reference and its link.
6. **A card is image, title and one meta line.** Everything else is one tap away in the detail sheet.
7. **No emoji and no decorative icons.** An icon appears only if it is a control. A zone is a coloured dot plus its word.
8. **Chartreuse (`#c8e44a`) is fill only.** Never text, never an icon, never a focus ring. Its contrast on white is 1.4:1.
9. **Links use `text-link`. Focus uses `ring-ring`.** Both are dark olive (`#4d5c12`).

## Tokens: colours and type

All of these live in `index.css`. Use the token names in classes (for example `bg-primary`, `text-muted-foreground`), not raw hex values.

### Semantic tokens (used by `components/ui/*`)

| Token | Value | Use |
|---|---|---|
| `background` | `#faf7f2` | Page background (cream) |
| `foreground` | `#1c1c1e` | Body text |
| `card`, `popover` | `#ffffff` | Card and popup surfaces |
| `primary` | `#c8e44a` | **Fill only.** Default button background |
| `primary-foreground` | `#1a2821` | Dark text on a primary fill |
| `secondary`, `muted` | `#f1eee7` | Quiet fills (selected menu row, placeholders) |
| `accent` | `#eef3d6` | Soft pale-green fill (defined for components that want it) |
| `muted-foreground` | `#5f6368` | Secondary text and meta lines |
| `ring` | `#4d5c12` | Focus ring (dark olive, 7.4:1 on white) |
| `link` | `#4d5c12` | Link text on light backgrounds |
| `border`, `input` | `#e4e0d6` | Borders and inputs |
| `destructive` | `#b42318` | Errors |
| `radius` | `0.75rem` | Base corner radius |

### Brand aliases

The older `brand-*` colours are still available as `brand-green`, `brand-lime`, `brand-blue`, `brand-cream`, `brand-surface`, `brand-ink`, `brand-text` and `brand-text-muted`.

| Alias | Value |
|---|---|
| `brand-green` | `#52796f` |
| `brand-lime` | `#c8e44a` (same as `primary`, so the same fill-only rule) |
| `brand-blue` | `#4a6fa5` |
| `brand-cream` | `#faf7f2` |
| `brand-surface` | `#ffffff` |
| `brand-ink` | `#1a2821` |
| `brand-text` | `#1c1c1e` |
| `brand-text-muted` | `#6b7280` |

The old `neon-*` aliases are gone.

### Zone colours

Set in `components/ui/zone-dot.tsx` (and repeated in the Energy Bank chart bands). All three are at least 3:1 against white and cream.

| Zone | Dot colour |
|---|---|
| Green | `#3f8f5a` |
| Yellow | `#b38600` |
| Red | `#c2412d` |

### Type

Inter for display and body (`--font-display`, `--font-body`). Headings use weight 700 with a slight negative tracking. Two small animations exist (`fade-in`, `slide-down`) and there is no other decorative motion.

## Component layer

**One primitive layer: Base UI** (`@base-ui/react`). Components are copied into `components/ui/` so we own the code. Radix is not installed and should not be added.

- **shadcn** is the baseline. `components.json` sets the `base-nova` style, `index.css` as the Tailwind CSS file, lucide icons and the `@/` aliases (`@/components`, `@/lib`, `@/hooks`).
- **coss ui** and **ReUI** supply some patterns (menus, popovers, input groups, items) that were copied in and adapted. Avoid animated registries.
- `lib/utils.ts` has `cn()` (class merging with `clsx` and `tailwind-merge`) and `mergeClassName()`, which merges a base class with a Base UI `className` that may be a function.
- Charts use Recharts through `components/ui/chart.tsx`.

### What is in `components/ui/`

| File | What it is for | Used in |
|---|---|---|
| `accordion.tsx` | Collapsed disclosure | Movement detail ("Before you start") |
| `alert.tsx` | Inline message box | Not used on a screen yet |
| `aspect-ratio.tsx` | Fixed-ratio box | Not used on a screen yet |
| `badge.tsx` | Small label (use sparingly) | Not used on a screen yet |
| `button.tsx` | All buttons. Variants: `default`, `outline`, `secondary`, `ghost`, `destructive`, `link` | Almost every page |
| `card.tsx` | Card surface | Food, Movement and Athena cards |
| `chart.tsx` | Chart container, tooltip and config around Recharts | Energy Bank |
| `drawer.tsx` | Bottom drawer | Not used on a screen yet |
| `empty.tsx` | Empty state (title, description, action) | Food (no results), Movement, Energy Bank |
| `input-group.tsx` | Input with add-ons and buttons | Food search box |
| `input.tsx`, `textarea.tsx` | Text fields. Used inside `input-group.tsx` | Food search |
| `item.tsx` | List row (title, description, media) | Energy Bank history, Resources |
| `menu.tsx` | Dropdown menu: items, groups, radio items | Logo menu, Energy and Category filters |
| `popover.tsx` | Small popup | Source button in detail sheets |
| `separator.tsx` | Divider. Used by `item.tsx` | Item groups |
| `sheet.tsx` | Side sheet built on Base UI Dialog | Food and Movement card detail |
| `skeleton.tsx` | Loading placeholder | Not used on a screen yet |
| `toggle.tsx`, `toggle-group.tsx` | Toggle buttons with arrow-key movement | Not used on a screen yet (tested in `ui-foundation.test.tsx`) |
| `zone-dot.tsx` | `ZoneDot` (coloured dot plus word) and `zoneFromLegacy()` | Cards, detail sheets, filters, Energy Bank, Resources, Athena |

Only add a component to the screen when it earns its place. Keep the bundle small.

Other building blocks outside `components/ui/`:

- `components/ai-elements/` has the Athena chat pieces. See [ATHENA + AI Elements](athena-ai-elements.md).
- `components/BrandLockup.tsx` is the logo mark used in the headers.
- `components/MarkdownMessage.tsx` renders Athena's replies.

## The app shell

| Piece | File | Notes |
|---|---|---|
| Header on every page except Athena | `components/AppHeader.tsx` | Logo menu on the left, section name in the middle, "Back to Athena" button on the right. Sticky and light. |
| Logo menu groups | `components/LogoMenu.tsx` | `LogoMenuBrowseGroup` (Athena, Browse Food, Browse Movement, Energy Bank, Australian Resources) and `LogoMenuProjectGroup` (About, Data & Roadmap, Support). Shared, so the order is identical everywhere. The current page gets `aria-current="page"` and a muted fill. |
| Athena header | `components/athena/AthenaHeader.tsx` | Same logo menu, plus two groups: **Conversation & Data** (download transcript, Carer summary PDF, Start a new conversation) and **Privacy** (Clear Saved Browser Data). Athena's title sits in the middle and the Energy Bank check-in popover on the right. |
| Clear-data confirmation | `AthenaHeader.tsx` | A separate Base UI alert dialog outside the menu, so Tab and Shift+Tab move between Cancel and Clear data. Cancel gets focus first and focus returns to the logo button afterwards. |
| Footer | `Layout` in `App.tsx` | Slim row: Resources · About · Data & Roadmap · Support. |

Athena renders on its own at `/`. `/baseline` also sits outside `Layout`. Every other route sits inside `Layout`, which supplies `AppHeader`, a `max-w-4xl` content column and the footer. If `VITE_HOME_ENTRY=legacy` is set, Athena moves to `/assistant` and the older Home page takes `/`. Routes are listed in [ATHENA architecture](athena-architecture.md#public-information-architecture).

The logo menu is also where a one-time hint appears on Athena ("Tap the logo anytime..."). It fades after ten seconds. That bubble is a chartreuse fill with dark text.

## Page patterns

### Library cards

`components/NutritionCard.tsx` and `components/MovementCard.tsx` share one shape.

- **Phones:** a compact list row. An 80px (`size-20`) square thumbnail, the title, and one meta line.
- **Tablet and up (`md`):** a picture card with a 4:3 image on top.
- **The whole card is the button.** The title is a `SheetTrigger` button with an invisible overlay (`after:absolute after:inset-0`), so there is no separate "View" button. Its label says what it opens, for example "Open recipe: ...".
- **Step-strip images.** Some movement images are 3 or 4 frames side by side. `utils/movementImages.ts` lists them in `isSequenceImage()`. From tablet up and in the detail sheet they use `object-contain` so no frame is cut. On a phone thumbnail they are cropped on purpose, because whole frames would be too small to read. When you add a new strip image, add its movement id to that list.
- **Meta line.** Zone dot and word, then items each joined with "·". The "·" is inside a `whitespace-nowrap` span with its text, so a dot never dangles alone at the end of a wrapped line. `components/athena/RecommendationMeta.tsx` does the same for Athena.

### Filters

Food and Movement have an **Energy** menu button. Food also has a **Category** menu and a search box (`input-group.tsx`).

- Built from `Menu` with `MenuRadioGroup` and `MenuRadioItem closeOnClick`. Arrow keys, Escape and focus return come from Base UI.
- The trigger reads "Energy: All" or "Energy: Yellow". It uses the filled `default` button style when a filter is active, and `outline` otherwise.
- If the person is following their own zone, it adds "(yours)", with matching screen-reader text.
- A "Clear all filters" link button appears only while something is filtered.
- Triggers are `min-h-11` on phones and `sm:min-h-9` from small screens up.

### Detail sheets

- Food and Movement open a `Sheet` (side sheet) from the card. Athena's chat uses `components/detail/AthenaDetailSheet.tsx`, which shows the same content in its own dialog (full height on phones, centred from `sm` up) and sits above the other layers at `z-[100]`. Popovers are `z-[110]`, so the Source popover still opens on top of it.
- Both use `components/detail/RecipeDetailContent.tsx` and `MovementDetailContent.tsx`, so a recipe or movement looks the same wherever it opens.
- Content order for Movement: image, title and meta, How to do it, Why it may help, **Before you start** (collapsed accordion), Source popover.
- Recipes show a "Treatment-side-effect note" section when the recipe has one, then ingredients, instructions and the Source popover.
- The close button is 44px and has a clear label ("Close movement", "Close recipe").

### Zone: dot plus word

Use `ZoneDot` (`components/ui/zone-dot.tsx`). The dot is hidden from screen readers and the word is read out. `showLabel={false}` keeps the word as `sr-only` text for tight spaces such as the Athena header. `zoneFromLegacy()` turns older strings such as "🟢 Green" into a zone, because the data files still use those strings. Do not show those emoji in the UI.

### Energy Bank

- `components/EnergyBank.tsx` plots the latest 30 saved check-ins (there is no date cut-off) with `ChartContainer` and Recharts. Green, yellow and red bands sit behind the line.
- The chart has `role="img"`, an `aria-label`, and an `sr-only` paragraph (linked by `aria-describedby`) that summarises the span of saved check-ins.
- The history log is an `ItemGroup` of `Item` rows with a `ZoneDot`, a muted date and the note.
- With no history, it shows an `Empty` state ("No check-ins yet") and a button to check in with Athena.

### Resources

`components/Resources.tsx` lists links as `Item` rows. The title is the link. Every link that opens a new tab has `target="_blank"`, `rel="noopener noreferrer"` and an `sr-only` " (opens in new tab)". The privacy card is collapsed unless you arrive at `/resources#privacy`.

### Athena recommendation cards

- `components/athena/AthenaCompactCard.tsx` is the card shown inside Athena's replies. Same shape as the library cards: 64px thumbnail, title, one meta line from `RecommendationMeta`. The whole card opens the detail sheet.
- `components/AthenaRecommendationCard.tsx` is the older card with an "Open in Movement/Nutrition" button. The chat no longer renders it. Only tests use it.

### Not yet refreshed

`HomePage.tsx` (only used with the `legacy` home entry) and `BaselinePage.tsx` (the admin console) keep their older styling.

## Accessibility rules

These are what the code does now. Keep them true.

- **44px tap targets.** Buttons and links that people tap use `min-h-11` (and `min-w-11` for icon buttons). The Food and Movement filter buttons drop to `sm:min-h-9` on wider screens. The footer links are small text links.
- **`aria-current="page"`** marks the current page in the logo menu.
- **Focus.** Every interactive element shows `ring-ring` on `focus-visible`. Cards show a ring when their title button is focused (`has-[:focus-visible]:ring-2`). Menus, popovers and sheets come from Base UI, which handles Escape, focus trapping and returning focus to the trigger. The Athena detail sheet restores focus to the card that opened it.
- **Accessible names.** Card buttons say what they open ("Open movement: ..."). The Source buttons name the item ("Source for ..."). Icons that are not controls are `aria-hidden`.
- **Screen-reader text.** `sr-only` carries the chart summary, the "(opens in new tab)" note, the "following your current zone" note and hidden zone words.
- **Reduced motion.** Card shadows use `motion-reduce:transition-none`. `usePrefersReducedMotion` switches smooth scrolling to instant in Movement, Food and the Athena chat. The arrival highlight in `index.css` is switched off under `prefers-reduced-motion: reduce`. Do not add decorative animation.
- **Text size on phones.** `index.css` sets form fields to 16px below 768px so iOS does not zoom when you focus them. Pinch zoom is untouched.
- **Colour is never the only signal.** A zone always has its word.

## How to add or change a UI piece

1. **Look first.** Check `components/ui/` and the patterns above. Reuse before you build.
2. **Need a new primitive?** Add it with shadcn (`components.json` is set up) from the Base UI style, or copy it from coss ui or ReUI. Do not add Radix. Keep the file in `components/ui/` and use `cn()` and `data-slot`.
3. **Use tokens.** `bg-primary` with `text-primary-foreground` for a fill. `text-muted-foreground` for secondary text. `text-link` for links. `ring-ring` for focus. No raw hex, except zone colours.
4. **Keep cards quiet.** Image, title, one meta line. Put the rest in the detail sheet.
5. **Check the rules:** no emoji, no chips, no chartreuse text or ring, 44px tap targets, a label on every control.
6. **Write or update a test** (see below). Update tests rather than dropping them.
7. **Verify:**

```bash
pnpm lint    # tsc --noEmit
pnpm test    # vitest
pnpm build   # vite build
```

A passing build does not mean the tests ran. Run all three.

For anything that changes navigation, routes or the information architecture, open an issue first, as set out in [CONTRIBUTING](../CONTRIBUTING.md).

## How the UI is tested

Tests live in `tests/` and use Vitest with Testing Library. Some tests read source files and check rules by text search, so a rule cannot slip back in quietly.

| Test file | What it guards |
|---|---|
| `tests/ui-foundation.test.tsx` | Base components: default button, no chartreuse link text, toggle-group arrow keys, popovers open above Athena's sheet, accordion starts collapsed, `ZoneDot`, `Item` semantics, menu highlight ring |
| `tests/athena-ui-refresh.test.tsx` | Athena cards and header menu: same menu items and order as the shared header, `aria-current`, Escape returns focus, clear-data dialog (Cancel first, Shift+Tab, confirm), `ZoneDot` not emoji. Source rules: no `Heart` or `Sparkles`, no `ring-`, `border-`, `text-`, `outline-` or `divide-brand-lime`, no zone emoji in Athena UI files |
| `tests/mobile-navigation.test.tsx` | Logo menu: two groups, keyboard open and arrows, `aria-current`, Escape, navigation, section name, "Back to Athena", slim footer and no old nav bar |
| `tests/movement-ux.test.tsx` | Movement: no emoji, Energy menu, "(yours)" label, keyboard use, "Clear all filters" |
| `tests/nutrition-ux.test.tsx` | Food: no emoji, plain-language wording, Red order, Energy and Category menus, search and the empty state |
| `tests/movement-images.test.ts` | `isSequenceImage()` only flags movements that exist and have an image |
| `tests/energybank-smoke.test.tsx` | Energy Bank: empty state, chart name and screen-reader summary, history rows with `ZoneDot` and no emoji |
| `tests/resources-privacy-deeplink.test.tsx` | Resources: privacy deep link, no warning-coloured boxes or chartreuse text, new-tab `sr-only` text, `ZoneDot` guidance |
| `tests/about-support.test.tsx` | About and Support in the menu and footer, Ko-fi support page, `/why-free` redirect, no rose or pink accents |
| `tests/mobile-responsive-layout.test.tsx` | 16px form-field guard, three-part Athena header, filter buttons wrapping inside the viewport |
| `tests/focus-keyboard-and-limits.test.tsx` | Search keeps focus while typing, dialog focus return and Tab trap, filter menus by keyboard |
| `tests/athena-detail-sheet.test.tsx` | Athena detail sheet: focus trap, scroll and focus restore, back-gesture history |
| `tests/athena-recommendation-cards.test.tsx` | Cards resolve from the catalogue, stale refs render nothing, deep links, reduced-motion scrolling |
| `tests/athena-ai-elements.test.tsx` | Chat conversation, message and composer behaviour |
| `tests/page-entry-scroll.test.tsx` | Normal page entry scrolls to the top. An Athena deep link does not |

If you change a shared pattern, search `tests/` for the component name first.
