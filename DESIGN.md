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
whole app's tone, not just an accent color. Same layout, same data, different palette and weight:

- **Calm** (a stressed day) — quieter contrast, rounder corners, lighter headings
- **Focused** (a productive day) — crisper contrast, tighter corners, bolder headings
- **Bright** (a good day) — warmer and livelier, still the same brand green family
- **Gentle** (low energy) — soft contrast, roomy corners, slightly larger type

It's real tokens changing, not a filter over the page: accent, background warmth, border contrast,
corner radius, and heading weight all shift per mood, applied via a `data-mood` attribute the same
way `data-theme` already handles light/dark — see `[data-mood='...']` in `tokens.css`. Mood and
theme compose independently (Calm + dark, Focused + light, etc.), though dark mode gets a lighter
touch per mood — re-deriving every neutral for four moods times two themes wasn't worth the
maintenance weight this needed to stay legible.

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
