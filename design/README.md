# jdanalytics

Sports stats, read at a glance. jdanalytics is a multi-sport analytics brand (hockey first, badminton next) whose product is numbers: player and team stats, trends and comparisons. The design system is **clean and analytical by default, sporty and energetic at the edges**. Calm ink-on-white data screens carry one jolt of colour, Volt, which marks what matters.

## Principles

1. **The number is the hero.** Stats are set large in Plus Jakarta Sans with tabular figures; chrome stays quiet (`border` hairlines, `surface` cards, no gradients).
2. **One volt moment per view.** Volt (`volt`, `volt-strong`) is Scout's leaf, and in the UI it marks the single most important thing: the active nav tab, the highlighted stat, the viewed player's table row. If two things are volt, neither is.
3. **Sport is a colour, not a theme.** Hockey is `sport-hockey` (ice blue), badminton is `sport-badminton` (court teal). They appear as dots, rules and chart series, never as page backgrounds, so every sport shares one product.
4. **Light for reading, dark for game day.** Both themes are first-class. Light is the default for browsing stats; dark suits live scores, broadcast overlays and marketing, where Volt shines brightest.

## Logo and mascot

The mascot is **Scout**: a compact, forward-leaning bird drawn from one teardrop, with a cut-out wing, a round eye and a **volt leaf** as its crest. "Birdie" is its nickname, after badminton's shuttle, and Scout works for every sport: quick, sharp-eyed and always looking ahead to the next play. Who Scout is and how Scout talks: the Scout section. The wordmark is **jdanalytics**: one continuous lowercase word in Plus Jakarta Sans, with **jd** in ExtraBold and **analytics** in Medium so the initials still lead. There are two monograms. The **jd monogram** sets the wordmark's own j and d (Plus Jakarta Sans ExtraBold) tight together, the d's bowl kissing the j's stem, with a round volt dot over the j: the same circle as Scout's eye. The **leafmark** is Scout reduced to its two signature shapes, the volt leaf and the round eye, on a rounded tile: no letters, pure brand language.

| File | Use |
|---|---|
| `assets/Logos/jdanalytics-horizontal.svg` / `-reversed` | Primary lockup, light / dark grounds |
| `assets/Logos/jdanalytics-stacked.svg` / `-reversed` | Square-ish spaces: slides, merch, social cards (the only place the name breaks into jd / analytics) |
| `assets/Logos/bird-mark.svg` / `-reversed` | The mascot alone, when the name is already on screen |
| `assets/Logos/jd-monogram.svg` / `-reversed` | Typographic mark without a tile: chart watermarks, handles |
| `assets/Logos/jd-monogram-light.svg` / `-dark.svg` | jd on a white / ink tile: avatars, docs, social |
| `assets/Logos/leafmark-light.svg` / `-dark.svg` | Leaf + eye on a white / ink tile: favicons, stickers, loading, pattern accents |
| `assets/Logos/app-icon-dark.svg` | App icon and avatar: ink tile, snow bird, volt leaf (default) |
| `assets/Logos/app-icon-light.svg` | App icon on light stores and docs |
| `assets/Logos/bird-circle.svg` | Favicon and profile disc: volt disc, ink bird |

In React use `JDA.Logo` (`variant="horizontal" | "stacked" | "bird" | "monogram" | "leafmark" | "square" | "circle"`; `tone="light" | "dark"` puts a monogram on its tile). The leaf is always volt (`volt-strong` on light grounds); the bird always faces right; minimum 20px tall for lockups, 16px for marks; clear space equals the leaf's length. Scout can appear alone in empty states and loading screens. Don't give it extra props, expressions or poses in product UI.

## Colour

Use tokens, never hex. Grounds: `bg` (page) → `surface` (cards, tables, nav) → `surface-sunken` (headers, footers, plot areas). Text: `ink` for primary, `ink-muted` for secondary, and `ink-subtle` only for icons and placeholders (it is 3:1, not text-safe).

- **Volt** `#d4ff3a` is a *fill*: put `ink-on-volt` text on it. On light grounds volt itself disappears, so lines and dots use `volt-strong` (deep volt on light, volt on dark). `volt-soft` is the quiet wash for a highlighted row.
- **Primary actions** use `primary`, which is ink in light and volt in dark, so the call to action always has the strongest contrast available.
- **Data series**: `data-1` blue → `data-2` orange → `data-3` teal → `data-4` slate (baseline/league average). Blue and orange differ in lightness as well as hue, so the first two series survive colour-blindness. Team colours from `utils/teamColors.js` are still fine for team-specific charts (radar, trend line) but never for UI chrome.
- **Status**: `positive` / `negative` / `warning`, with `positive-soft` and `negative-soft` behind delta chips. Every text pair meets 4.5:1 in both themes.

## Type

Two families, both bundled as woff2 under `fonts/` (OFL):

- **Plus Jakarta Sans** (`--font-display`) for the wordmark, headings, stat numbers and overlines. It is geometric and friendly, with enough weight at 700–800 to feel athletic. Styles: `display-xl`, `display-lg`, `heading-1`, `heading-2`, `stat-xl`, `overline`.
- **Inter** (`--font-text`) for everything you read: `body-lg`, `body`, `body-strong`, `label`, `table`, `caption`.

Numbers in tables and tiles always use `font-variant-numeric: tabular-nums`. Overlines are written in capitals with 0.08em tracking (`POINTS / GAME`). Headings are sentence case; tighten display sizes slightly (-0.01 to -0.02em).

## Space, shape, depth

A 4px grid: `space-1` 4 → `space-8` 64. Card padding `space-4`; grid gaps `space-3` (mobile) and `space-4` (desktop); sections `space-6`. Radii: `radius-sm` chips, `radius-md` controls, `radius-lg` cards and tables, `radius-pill` badges. Depth comes from borders; `shadow-sm` is optional at rest and `shadow-md` is for hover and tooltips.

## Voice

Short, factual, a little competitive. Lead with the number ("132 points, +12 on last season"), name the source and filter in a caption ("Regular season · min. 10 GP · NHL API"), and save exclamation marks for nothing.

- **Brand line:** *See the whole game.*
- **Sport lines** follow one pattern, the sport's stats plus one adverb: *NHL stats, elegantly.* · *BWF stats, beautifully.* · brand-wide *Sports stats, elegantly.*
- On a home page: wordmark, then the brand line, then the sport line.
- When the product speaks through the mascot (empty states, loading, insight callouts), it speaks as Scout. See the Scout section.

## Components

`window.JDA`: Logo, Navbar, Button, SegmentedControl, SearchInput, Select, SportBadge, StatTile, PlayerCard, DataTable. Styles in `components/bundle.css` (class prefix `jda-`), types in `components/index.d.ts`. Each folder's README says when to use it.

## Not synced

Built from `dereklwh/jdanalytics` at `main@283dcd7` (`fantasy/client`). The repo had no brand yet: its only styles were Tailwind defaults (`#213547` text, `indigo-500` actions, `yellow-400` hover), so the palette, type, logo and spacing here are **new designs**, not values copied from code. The Scout mascot, monograms and Plus Jakarta Sans pairing follow Derek's concept sketch (November 2026). Not carried over: the `btn-shine` conic-gradient hover animations, the per-team colour map (`utils/teamColors.js`, still used for team charts) and the chart components (`BubbleView`, `PerformanceTrend`, `PlayerRadarChart`, `TeamScatterPlot`). The components here are hand-written renditions of `nav.jsx`, `playerCard.jsx` and the Players and PlayerDetail page patterns, not a build of the repo. `jeffre-h/jdanalytics-badminton` was not reachable and is not included.
