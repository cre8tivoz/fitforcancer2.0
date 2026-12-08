# UI refresh plan: de-slopping the non-Athena screens

_Drafted 8 December 2026. Decisions agreed the same day (see the end of this document)._

## What's wrong today (checked against the running app)

- **Too much on every card.** A Nutrition card has 2 badges, a prep/cook line, a "Why it may help" block, a "Key ingredients" block, a big lime button and a source line. A Movement card adds two icon-labelled benefit rows and a yellow "Things to watch" box. The Movement page is about 10,000px tall on desktop.
- **Chip clouds.** Filters are rows of pill chips. Every card repeats them as more pills (category and zone).
- **Decoration.** About 100 zone emoji (🟢🟡🔴) in the UI code, plus `Sparkles` and `Heart` icons scattered through About, Support, Resources, Data and the Athena header.
- **Images.** Movement cards squeeze a 4-frame sequence strip into a 16:9 box, so each person is a thin sliver. Recipe photos are cropped inconsistently.
- **Two different apps.** Athena has a light header with the logo menu. Every other page still uses the old dark six-tab bar and a big footer card.
- **No real component layer.** Only Athena's chat uses adapted shadcn/AI Elements parts. Everything else is hand-rolled Tailwind with old `neon-*` colour aliases. There's no `components.json`, no `cn()` helper and no shared Card, Badge, Tabs or Sheet.

## Direction

Calm, editorial and quiet, in line with the September research (`docs/card-ui-polish-mobbin-research.md`): Oura restraint, Crouton/Kitchen Stories recipe cards, Fitbit/Bloom session lists. A fresh Mobbin pass confirmed the pattern. Cards show **image, title and one meta line**. Everything else lives one tap away in a detail sheet.

**Card rules**

1. One status marker at most per card: the energy zone as a small coloured dot plus its word. No pills for categories.
2. No decorative icons or emoji. An icon only appears if it is a control.
3. Images always use a fixed aspect ratio with `object-cover`. Movement cards show one frame; the full sequence goes in the detail view.
4. The whole card is the button. There's no separate big "View Recipe" button.
5. Sources, "why it may help", ingredients and safety notes move into the detail sheet. That sheet already exists for Athena (`components/detail/*`), so library cards reuse it.

## Component foundation

- Set up shadcn properly: `components.json`, a `cn()` helper, and theme tokens mapped from the current brand colours. Retire the `neon-*` aliases.
- Primitive layer: **Base UI**. Recent shadcn reports name it the new default (Radix is still supported). Components are copied into the repo, so we own the code.
- Components to add: Card, Badge (used sparingly), ToggleGroup or Tabs (replace the chip filters and our hand-made radio-key helper), InputGroup (search), Drawer on mobile and Sheet on desktop (detail view), Accordion, Alert (safety notes), AspectRatio, Separator, Skeleton, Empty, Item (list rows), and Chart (wraps the Recharts we already use, for the Energy Bank).
- Extra registries, used selectively:
  - **coss ui** (formerly Origin UI) is plain, effect-free primitives and fits the brief best.
  - **ReUI** is a big catalogue to borrow the odd pattern from.
  - Avoid the animated registries (Magic UI, Aceternity and the like). They *are* the AI-slop look.
- Theme tuning with shadcn/create presets or tweakcn, then frozen in `index.css`.

## Phases (one PR each, before/after screenshots in every PR)

1. **Foundation**: shadcn setup, tokens, the base components above, and a `ZoneDot` component. Almost no visible change.
2. **Nutrition**: new card, ToggleGroup filters, search input, detail sheet. This one is the **sign-off screen**: I'll share a preview before rolling the pattern out.
3. **Movement**: same pattern. A compact list (thumbnail, title, duration) may suit it better than big cards; I'll mock both.
4. **Shell**: one header across the whole app, matching Athena's. Slim the footer, and clear the `Sparkles` and `Heart` icons from About, Support, Resources and Data.
5. **Energy Bank and Resources**: shadcn Chart, the Empty state, and Item rows for resources.
6. **Athena touch-ups**: make the recommendation cards and chips use the same Card and ZoneDot so everything matches.

## Guardrails

- No change to recommendation logic, content or fatigue-zone rules.
- Safety notes stay one tap away and are always shown in the detail view.
- Keyboard and screen-reader behaviour stays at least as good as now. ToggleGroup gives arrow keys for free, and the current tests get updated, not dropped.
- Reduced motion is respected. No new decorative animation.
- Watch the bundle size. Only add components a screen actually uses.

## Agreed decisions (8 December 2026)

1. **Inform and support, not caution.** No warnings, disclaimers or legalese up front. Movement safety notes move into the detail view inside a quiet, collapsed accordion ("Before you start"). Sources sit behind a small popover. Athena's red-flag symptom replies in chat stay as they are; that's chat behaviour, not page clutter.
2. **One menu everywhere.** Every page uses Athena's logo menu and light header. The dark six-tab bar and the big footer card are retired, and their links move into the logo menu.
3. **No chips.** The card pills go. Filters collapse into a single popover button per filter (for example "Energy: Yellow ▾"), not rows of pills.
4. **Component sources.** shadcn is the baseline. The Origin UI look for popovers comes via **coss ui** (Origin's successor, rebuilt on Base UI). **ReUI** (Base UI variants) supplies a few extras. One primitive layer only, Base UI, so we don't ship Radix and Base UI side by side.

## Chartreuse, used accessibly

`#c8e44a` is bright, so its role is fill only:

| Use | Colours | Contrast | OK? |
|---|---|---|---|
| Button or popover trigger fill with dark text | `#1a2821` on `#c8e44a` | 10.7:1 | Yes |
| Chartreuse text on white or cream | `#c8e44a` on `#ffffff` | 1.4:1 | Never |
| Focus ring or outline on light backgrounds | chartreuse alone | under 3:1 | No: use a dark olive `#4d5c12` ring (7.4:1) or a dark inner ring |
| Chartreuse on the dark nav colour | `#c8e44a` on `#1a2821` | 10.7:1 | Yes |

Links and small accents on light backgrounds use the dark olive or the existing green `#52796f` (4.9:1).

## Where popovers earn their place

- **Filter buttons**: one per filter, opening a short list.
- **Source**: a small "Source" button in the detail view opens the reference and its link.
- **Energy zone**: tapping the zone dot explains what the zone means, in one line.
- **Logo menu**: Athena's menu becomes a proper popover or dropdown menu on every page.
