# ajwa-in — design system

## Brief

A study tracker for one stressed student managing a semester: subjects, a board, a plan for
later, a focus timer, spaced-repetition review. The existing mark — a seedling breaking a bound
page, "Plan · Track · Achieve" — is the actual design brief here, not a blank page. Every choice
below is grown from that mark rather than from a generic dashboard template.

## Palette

| Role       | Light     | Dark      | Notes                                          |
| ---------- | --------- | --------- | ----------------------------------------------- |
| Background | `#F1F3EA` | `#161C14` | Warm sage paper, not cream — a herbarium sheet, not a coffee-shop menu |
| Surface    | `#FFFEFB` | `#1D2419` | Card/panel background                          |
| Border     | `#D7DCC6` | `#2D3627` | Warm green-gray, not the cool blue-gray of most SaaS neutrals |
| Ink        | `#1E2A1C` | `#DBE4D2` | Deep forest-black, not blue-black              |
| Accent     | `#245F3A` | `#8FC46F` | The logo's forest green, unchanged — this was never the part that needed to move |
| Danger     | `#B3452F` | `#E08469` | Warm clay-red                                  |
| Warning    | `#A6762A` | `#D9A94A` | Warm ochre                                     |

Four subject hues (violet, deep teal, plum, seed-brown) stay clear of the brand green so a
subject's color is never confused with "this is accented/active."

## Type

Three faces, three jobs:

- **Fraunces** (display) — headings, page titles, the nav wordmark. A serif with a slightly
  organic optical axis; used at a handful of sizes, never for body copy.
- **IBM Plex Sans** (body/UI) — everything you read and everything you click.
- **IBM Plex Mono** (data) — issue keys, durations, streak counts, scores. Reserved specifically
  for numbers and codes that were *measured*, so a glance at the typeface tells you whether
  something is prose or a logged fact.

## Layout & geometry

Structure leans **square**: cards, panels and inputs use a 2–4px radius, reading as a logged
entry in a ledger rather than a floating SaaS card. Tags and chips go the opposite way — fully
round, like a stamp pressed onto that entry. The contrast between the two is deliberate: square
holds information, round labels it.

Shadows are quiet — a single soft 1–2px lift tinted with the ink color, not a stack of elevation
levels. Borders do most of the work that shadows would otherwise carry.

## Guided tour

After creating their first group, a first-time user gets a real spotlight tour — not a static
slideshow describing features, but an actual overlay that highlights the real nav elements (Home,
Board, Later, Focus, Review) wherever they're actually rendered (the desktop rail or the mobile
bottom nav, whichever the viewport is showing), with Next/Back/Skip. It's re-triggerable anytime
from Settings > "Take the tour."

## Mood themes

Settings has a mood picker — Neutral, Calm, Focused, Bright, Gentle — and picking one shifts the
whole app's tone, not just an accent color. Each mood gets its own hue family rather than a
lighter or darker shade of the brand green, since that's what makes five options actually read as
different skins instead of near-duplicates:

- **Neutral** — the brand forest green
- **Calm** (a stressed day) — cool teal-blue: quieter contrast, rounder corners, lighter headings
- **Focused** (a productive day) — deep indigo-slate: crisper contrast, tight corners, bold headings
- **Bright** (a good day) — warm amber-gold: genuinely vibrant, not just "green but warmer"
- **Gentle** (low energy) — soft dusty rose: roomy corners, slightly larger type

Background, surface, border, text, accent, and the growth-ring gradient all move together per
mood — real tokens changing, not a filter over the page — applied via a `data-mood` attribute the
same way `data-theme` handles light/dark (see `[data-mood='...']` in `tokens.css`). Mood and theme
compose independently (Calm + dark, Focused + light, etc.); dark mode gets its own full palette
per mood now, not just an accent swap, so switching moods reads as a real change in either theme.

## Restraint at rest, energy on interaction

An earlier pass toward "clean and quiet" flattened shadows and motion everywhere, evenly — which
reads as *lifeless*, not calm. Those aren't the same thing. The fix isn't to add noise back
everywhere; it's to be quiet where nothing is happening and genuinely responsive where something
is: cards lift and gain real shadow on hover, the primary button has actual tactile press feedback
instead of just a color change, and the growth ring visibly grows in from empty on load rather than
appearing pre-filled. The resting state of the app should feel calm; touching it should feel alive.

## Signature: the growth ring

Every progress indicator in the app — the logged-time ring on an issue card, the countdown in
Focus mode, the productivity score — is one component (`ProgressRing`), drawn as a **growth
ring**: a cross-section of a tree, where each ring marks a season. A light-to-dark green gradient
fills the arc as progress accumulates, over a pair of faint concentric lines that read as texture,
not data.

It's the one place this design spends real boldness. Everywhere else stays quiet and disciplined
on purpose — a stressed student needs calm chrome, not a UI competing for attention with the exam
it's supposed to help them prepare for.

`src/styles/tokens.css` is the single source of truth: every semantic variable is defined once,
and every component restyles from those same names.
