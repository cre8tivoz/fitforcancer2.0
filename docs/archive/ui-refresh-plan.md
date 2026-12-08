# UI refresh plan (done)

> Archived 8 December 2026: historical record. Current guidance: [Front-end UI guide](../frontend-ui.md).

_Drafted 8 December 2026. All six phases have merged. This page is the historical record. The living guide is [Front-end UI guide](../frontend-ui.md)._

## What happened

| Phase | What changed | PR |
|---|---|---|
| 1. Foundation | shadcn on Base UI, tokens in `index.css`, `cn()`, the base components in `components/ui/`, and `ZoneDot`. Almost no visible change. | #110 |
| 2. Nutrition | New recipe card, filter menus, search box and detail sheet. This was the sign-off screen. | #111 |
| 3. Movement | Movement cards, the Energy filter menu and detail sheet. A compact list row on phones for Movement and Nutrition. | #113 |
| 4. Shell | One light header and logo menu on every page. Slim footer. The dark six-tab bar and big footer card are gone. | #115 |
| 5. Energy Bank and Resources | Chart, Empty state and Item rows. Calmer Resources and About. | #116 |
| 6. Athena | Compact recommendation cards, the shared header menu and a separate clear-data alert dialog. | #118 |

## Why we did it

Before the refresh, cards carried too much (badges, long blocks, big buttons), filters were rows of chips, about 100 emoji and decorative icons were in the UI, movement images were squeezed into thin slivers, Athena and the other pages looked like two different apps, and there was no shared component layer.

The direction was calm, editorial and quiet. A card shows an image, a title and one meta line. Everything else is one tap away in a detail sheet. The September research is kept in [the archive](card-ui-polish-mobbin-research.md).

## Agreed decisions (8 December 2026)

1. **Inform and support, not caution.** No warnings, disclaimers or legalese up front. Movement safety notes sit in the detail view inside a quiet, collapsed accordion ("Before you start"). Sources sit behind a small popover. Athena's red-flag symptom replies in chat stay as they are. That is chat behaviour, not page clutter.
2. **One menu everywhere.** Every page uses the logo menu and light header. The dark six-tab bar and the big footer card are retired, and their links moved into the logo menu.
3. **No chips.** Card pills are gone. Filters are a single menu button per filter (for example "Energy: Yellow").
4. **One primitive layer.** shadcn is the baseline, on Base UI. coss ui supplies the popover and menu look. ReUI supplies a few extras. No Radix.

## Chartreuse, used accessibly

`#c8e44a` is bright, so it is fill only.

| Use | Colours | Contrast | OK? |
|---|---|---|---|
| Button fill with dark text | `#1a2821` on `#c8e44a` | 10.7:1 | Yes |
| Chartreuse text on white or cream | `#c8e44a` on `#ffffff` | 1.4:1 | Never |
| Focus ring on light backgrounds | chartreuse alone | under 3:1 | No. Use the dark olive `#4d5c12` ring (7.4:1) |
| Chartreuse on the dark nav colour | `#c8e44a` on `#1a2821` | 10.7:1 | Yes |

Links and small accents on light backgrounds use dark olive (`text-link`).

## Where popovers earn their place

- **Filter buttons**: one per filter, opening a short list.
- **Source**: a small "Source" button in the detail view opens the reference and its link.
- **Logo menu**: a proper menu on every page.

The idea of tapping a zone dot to explain the zone was in the plan but was not built. A zone is a dot plus its word, and the page intro explains each zone.

## Guardrails that were kept

- No change to recommendation logic, content or fatigue-zone rules.
- Safety notes stay one tap away.
- Keyboard and screen-reader behaviour stays at least as good as before. Tests were updated, not dropped.
- Reduced motion is respected. No new decorative animation.
- Only add components a screen actually uses.
