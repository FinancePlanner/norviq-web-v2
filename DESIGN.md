---
name: Norviq
description: Financial intelligence for people who plan before they act. Champagne gold on obsidian navy, numbers first.
colors:
  deep-gold: 'oklch(0.513 0.082 79.4)'
  champagne-gold: 'oklch(0.788 0.089 80.1)'
  precision-gold: 'oklch(0.857 0.092 80.1)'
  warm-page: 'oklch(0.968 0.009 84.6)'
  card-white: 'oklch(1 0 0)'
  warm-raised: 'oklch(0.941 0.012 84.6)'
  sidebar-warm: 'oklch(0.947 0.013 86.8)'
  warm-hairline: 'oklch(0.896 0.017 84.6)'
  warm-control-border: 'oklch(0.622 0.025 84.6)'
  midnight-navy: 'oklch(0.221 0.035 259.5)'
  slate-secondary: 'oklch(0.447 0.034 261.3)'
  obsidian: 'oklch(0.172 0.023 260.4)'
  armor-blue: 'oklch(0.28 0.047 260)'
  deep-graphite: 'oklch(0.281 0.026 253.3)'
  platinum: 'oklch(0.933 0.005 106.5)'
  muted-silver: 'oklch(0.73 0.026 254)'
  navy-control-border: 'oklch(0.57 0.042 262)'
  gain-light: 'oklch(0.482 0.091 164.9)'
  loss-light: 'oklch(0.507 0.152 19.7)'
  warning-light: 'oklch(0.498 0.101 67.9)'
  info-light: 'oklch(0.491 0.097 246.1)'
  flat-light: 'oklch(0.491 0.024 250.6)'
  gain-dark: 'oklch(0.707 0.118 169.2)'
  loss-dark: 'oklch(0.674 0.145 17.5)'
  warning-dark: 'oklch(0.787 0.113 72.9)'
  info-dark: 'oklch(0.706 0.093 243.3)'
  flat-dark: 'oklch(0.75 0.019 253.4)'
typography:
  display:
    fontFamily: 'Geist Sans, -apple-system, BlinkMacSystemFont, Segoe UI, system-ui, sans-serif'
    fontSize: '2.5rem'
    fontWeight: 600
    lineHeight: 1.05
    letterSpacing: '-0.02em'
    fontFeature: 'tnum'
  headline:
    fontFamily: 'Geist Sans, -apple-system, BlinkMacSystemFont, Segoe UI, system-ui, sans-serif'
    fontSize: '2rem'
    fontWeight: 700
    lineHeight: '2.375rem'
    letterSpacing: '-0.025em'
  display-serif:
    fontFamily: 'Brygada 1918, Iowan Old Style, Georgia, serif'
    fontSize: '2rem'
    fontWeight: 600
    lineHeight: '2.375rem'
    letterSpacing: '-0.025em'
  title:
    fontFamily: 'Geist Sans, -apple-system, BlinkMacSystemFont, Segoe UI, system-ui, sans-serif'
    fontSize: '1.0625rem'
    fontWeight: 600
    lineHeight: 1.3
  body:
    fontFamily: 'Geist Sans, -apple-system, BlinkMacSystemFont, Segoe UI, system-ui, sans-serif'
    fontSize: '1.0625rem'
    fontWeight: 400
    lineHeight: '1.375rem'
  subhead:
    fontFamily: 'Geist Sans, -apple-system, BlinkMacSystemFont, Segoe UI, system-ui, sans-serif'
    fontSize: '0.9375rem'
    fontWeight: 400
    lineHeight: '1.25rem'
  label:
    fontFamily: 'Geist Sans, -apple-system, BlinkMacSystemFont, Segoe UI, system-ui, sans-serif'
    fontSize: '0.8125rem'
    fontWeight: 600
    lineHeight: '1.125rem'
  caption:
    fontFamily: 'Geist Sans, -apple-system, BlinkMacSystemFont, Segoe UI, system-ui, sans-serif'
    fontSize: '0.75rem'
    fontWeight: 400
    lineHeight: '1rem'
  mono:
    fontFamily: 'JetBrains Mono, SF Mono, ui-monospace, Menlo, monospace'
    fontSize: '0.8125rem'
    fontWeight: 400
    lineHeight: 1.5
rounded:
  sm: '0.5rem'
  control: '0.75rem'
  card: '1rem'
  hero: '1.25rem'
  pill: '999px'
spacing:
  '1': '0.25rem'
  '2': '0.5rem'
  '3': '0.75rem'
  '4': '1rem'
  '6': '1.5rem'
  '8': '2rem'
  card-pad: '1rem'
  card-pad-md: '1.25rem'
  stack-gap: '1.25rem'
components:
  button-primary:
    backgroundColor: '{colors.deep-gold}'
    textColor: '{colors.card-white}'
    rounded: '{rounded.card}'
    padding: '0.625rem 1rem'
    typography: '{typography.label}'
  button-primary-dark:
    backgroundColor: '{colors.champagne-gold}'
    textColor: '{colors.obsidian}'
    rounded: '{rounded.card}'
    padding: '0.625rem 1rem'
  input:
    backgroundColor: '{colors.warm-raised}'
    textColor: '{colors.midnight-navy}'
    rounded: '{rounded.control}'
    padding: '0.625rem 0.875rem'
    typography: '{typography.subhead}'
  card:
    backgroundColor: '{colors.card-white}'
    textColor: '{colors.midnight-navy}'
    rounded: '{rounded.card}'
    padding: '{spacing.card-pad}'
  card-dark:
    backgroundColor: '{colors.midnight-navy}'
    textColor: '{colors.platinum}'
    rounded: '{rounded.card}'
    padding: '{spacing.card-pad}'
  chip-subnav:
    textColor: '{colors.slate-secondary}'
    rounded: '{rounded.control}'
    padding: '0.375rem 0.75rem'
    typography: '{typography.label}'
  badge-pro:
    backgroundColor: '{colors.deep-gold}'
    textColor: '{colors.card-white}'
    rounded: '{rounded.pill}'
    padding: '0.125rem 0.5rem'
  nav-item-active:
    textColor: '{colors.deep-gold}'
    rounded: '{rounded.sm}'
---

# Design System: Norviq

## Overview

**Creative North Star: "The Night Desk"**

An analyst's desk after the close. The room is dark and quiet, one lamp is on, and the light falls on the figures that matter. Norviq's flagship scope is dark (obsidian page, midnight-navy surfaces, platinum type); the light scope is the same desk in daylight, warm paper with navy ink. Both scopes share one rule: nothing decorative competes with a number. Gold is the lamp. It lands on the one primary action, the active place in the navigation, the focus ring, and occasionally the one insight worth noticing, and nowhere else.

Density is medium. Pages are working documents rather than dashboards of tiles: a clear title, then content set as rows, tables and figures separated by hairline rules. Surfaces are flat at rest. Depth is tonal (page, card, raised surface step through one hue axis per scope) and real shadows are kept for things that float above the page. Motion is short and decelerating, and every screen must stay legible and correct with all motion and effects off.

The system rejects the trading-app register: no confetti, no glow, no neon, no gradient text, no mesh backgrounds, no celebratory motion around gains or losses, and no SaaS hero-metric tiles.

**Key Characteristics:**

- Dark-first, with a full warm light scope; one OKLCH hue axis per scope (navy 260, warm paper 85).
- Champagne/deep gold as a rare accent; green and red only for financial direction.
- Geist Sans for the interface and every number, tabular wherever numbers meet; Brygada 1918 only for page titles, the greeting and the brief.
- Flat surfaces, hairline rules, tonal layering; shadows only for overlays.
- Restrained and exact controls: crisp edges, quiet fills, one gold action per view.

## Colors

A two-scope palette on a single hue axis each: navy darks, warm-paper lights, with gold as the only brand accent and a separate, strictly semantic set for financial direction.

**Token source.** Every colour is a token in `design/tokens.json` (DTCG; light `$value`, dark `$extensions.norviq.dark`, plus the CSS property and iOS colour set it feeds). `bun run tokens` (`scripts/tokens/build.mjs`) writes `src/lib/styles/legacy/theme.tokens.css`, the chart fallbacks and the theme-color metas from it, and CI fails when they are stale. iOS keeps a byte-identical copy and generates its `Vigil*` colour sets from it; `scripts/check-tokens-drift.sh` catches a copy that drifts. To change a colour, edit `tokens.json`, never `theme.css`. The OKLCH values in this file's front matter are what the generator emits, and a test keeps them equal. Spacing, radius, type and motion live there too and are checked against the CSS.

### Primary

- **Deep Gold** (deep-gold): the accent in the light scope. Primary button fill (carries white at 5.0:1), active nav text, links, focus ring, selected state, and accent text on the warm page (5.2:1). Chosen over champagne because champagne is 1.8:1 on the light page.
- **Champagne Gold** (champagne-gold): the accent in the dark scope and the brand gold of the logo. Primary button fill with obsidian ink on top (9.7:1). Never carries white text (1.96:1).
- **Precision Gold** (precision-gold): the dark scope's focus ring and selected highlight; the brightest gold, used only for state.

### Neutral

- **Warm Page** (warm-page): light-scope page background.
- **Card White** (card-white): light-scope cards and tables that need to lift off the page.
- **Warm Raised** (warm-raised): light-scope raised fills, calculated read-only cells, muted chips.
- **Sidebar Warm** (sidebar-warm): the light sidebar, one step off the page.
- **Warm Hairline** (warm-hairline): light borders and dividers; decorative, well under 3:1.
- **Warm Control Border** (warm-control-border): outlines a user must find (inputs, toggles); 3.6:1 on card.
- **Midnight Navy** (midnight-navy): light-scope primary text (15.7:1) and the dark scope's card surface.
- **Slate Secondary** (slate-secondary): light-scope secondary text, labels, table headers (6.9:1).
- **Obsidian** (obsidian): dark-scope page background and ink on gold.
- **Armor Blue** (armor-blue): dark-scope raised panels, popovers, read-only cells.
- **Deep Graphite** (deep-graphite): dark-scope supporting fills.
- **Platinum** (platinum): dark-scope primary text (12.0:1 on Armor).
- **Muted Silver** (muted-silver): dark-scope secondary text (6.1:1).
- **Navy Control Border** (navy-control-border): dark-scope input and control outlines (3.3:1 on Armor). Dark hairlines are alpha (`oklch(0.8 0.04 257.9 / 12%)`) so one token reads on page, card and sidebar.

### Financial semantics

Separate from brand, defined per scope, each ≥4.5:1 as text on the page and on a 12% chip of itself.

- **Gain** (gain-light / gain-dark): positive direction only.
- **Loss** (loss-light / loss-dark): negative direction only.
- **Warning** (warning-light / warning-dark): attention that is not a market move, e.g. over budget.
- **Information** (info-light / info-dark): neutral notices.
- **Flat** (flat-light / flat-dark): unchanged values.

### Named Rules

**The Lamp Rule.** Gold covers about 10% of a screen: the primary action, the active nav item, the focus ring, the selected row, at most one key insight. If two things on a screen are gold and neither is an action or a state, one of them is wrong.

**The Gold Is Not Money Rule.** Gold never means profit. Green and red mean direction and nothing else, and direction is never colour alone: it always carries a sign (+ / −), an arrow (▲ / ▼) or an accessible label.

## Typography

**Display Font:** Brygada 1918 (with Iowan Old Style, Georgia, serif; `--font-display`, token `font.display`), self-hosted, weights 400–700. Only for the page title on Document pages, the Overview (Today) greeting, and the brief and its exports. Never for numbers, tables, controls or body text.
**UI Font:** Geist Sans (with -apple-system, Segoe UI, system-ui), for everything else, including the hero figure
**Label/Mono Font:** JetBrains Mono, for code, identifiers and API keys only

**Character:** One neutral grotesque in several weights carries the interface and every number, so hierarchy comes from size and weight. A single editorial serif, Brygada 1918 (owner's choice, 2026-11-24), gives a reading page its title and nothing more. Numbers set in tabular figures read as columns even outside tables.

### Hierarchy

- **Display** (600, 2.5rem, 1.05, -0.02em, tabular): the hero figure on a page, such as a portfolio value. One per view.
- **Headline** (700, 2rem, 2.375rem, -0.025em): the page title (`text-title1`). Balanced wrapping; a document page may scale it with clamp down to about 1.625rem. On a Document page and for the Overview greeting it is set in Brygada 1918 at 600 (`display-serif`); it wraps and never truncates, so long pt-PT titles take two lines.
- **Title** (600, 1.0625rem, 1.3): panel and section headings.
- **Body** (400, 1.0625rem, 1.375rem): card titles and primary row text. Reading prose (narratives, explanations) sits at 1rem with 1.6 line height and a 65ch measure.
- **Subhead** (400, 0.9375rem, 1.25rem): secondary copy, form fields, subtitles under a page title.
- **Label** (600, 0.8125rem): table headers, chips, small controls, notes under a row (often in secondary colour at weight 400–500).
- **Caption** (400, 0.75rem, 1rem): disclaimers, timestamps, fine print.

### Named Rules

**The Tabular Rule.** Any number that can sit next to another number (prices, P&L, percentages, budgets, dates in a column) uses tabular figures and right alignment in tables. A changing value in a table is never animated.

**The Sentence-Case Rule.** Headings and labels are sentence case and literal. No uppercase tracked eyebrows above sections. A module's code in the [Intelligence register](#intelligence-register) is an exception.

**The Brief Masthead Exception.** Uppercase tracked labels are allowed only in the brief's masthead, its section headers and its exports (owner-approved 2026-11-24). Nowhere else in the product.

**The Serif Never Counts Rule.** Brygada 1918 never sets a figure. A page title that sits in an `h1` gets the serif through its title class (`.vigil-page-title`, `.cc-greeting`), never through an `h1` selector, because some pages put a figure in an `h1`. Tailwind's `font-display` utility (from `--font-display`) follows the same rule: titles and the greeting only, never a figure.

## Layout

Pages live inside an app shell: a 16rem sidebar on desktop (collapsible to an icon rail), a top bar and five-tab bottom bar below 1024px, and a main area padded 1rem (1.25rem from 1024px). Every page column starts at the same left edge as the main gutter; pages never centre their own column, so the title does not move between pages.

Three page grammars set the column width:

- **Document** (54rem): reading and settings pages; digests, achievements, settings.
- **Deck** (72rem): working pages with panels and tables; notifications, portfolio, expenses.
- **Canvas / Overview** (up to 92rem from 1500px, 104rem from 1800px): the dashboard and markets.

Every signed-in page follows one spacing rule. The allowed steps are 4, 8, 12, 16, 20, 24 and 32px, from existing tokens.

| What                                                                   | Value                                                                                                                           |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Gap between cards, which equals the padding inside them (`--card-gap`) | 16px on phones, 20px from 768px. The stock page stacks cards, so its blocks use this too. Intelligence modules: 12 and 16px     |
| Page title to content, and between page sections (`--page-gap`)        | 24px                                                                                                                            |
| Inside a card: title to content, between groups, between lines         | 12, 16, 8px                                                                                                                     |
| Card title                                                             | `vigil.PanelHeader`: title on the left, one control on the right. No other `h2` style in a card                                 |
| Cards side by side (`.card-row`)                                       | Same height and top edge; one column below 1024px                                                                               |
| A list that is itself the card (`.card-line`)                          | Each row reaches the card’s edges and takes its padding, 12px above and below. The card gives up its own at that end            |
| A few figures that need no card (`.figure-strip`)                      | Between two hairlines. On a phone one line each, label left and figure right; one row from 640px                                |
| The one control of a section’s title in Money (`HeadAction`)           | A link in the tint colour, or a button that opens a form. A 44px touch height that pushes the title no further from its content |
| Numbers                                                                | Right-aligned and tabular; label above or to the left, never mixed in one card                                                  |

The space between a page's blocks is set once, on the direct children of `.app-page-content` (and of the settings shell inside it), in `shell.css`. It wins over `mt-*`, `mb-*` and `space-y-*`, so do not add them there. Things that belong closer together than 24px, such as a total and its caption, go in one wrapper element. A link that opens a page leads back and stays 8px above what follows. Mind the settings shell, which is a flex column: a wrapper with two conditional children keeps a space between them when both are absent, so it is not `:empty`, still takes a slot and doubles the gap. Those wrappers use `class="contents"`.

Full-height pages keep their own layout: the assistant (`.assistant-page`), the terminal (`.terminal-page`) and group chat (`.groups-page`).

Tables collapse into horizontal scroll inside their own wrapper on narrow screens; the page itself never scrolls sideways.

### Named Rules

**The One Edge Rule.** Every app page starts at the main gutter, under the banner and beside the sidebar. Width varies by grammar; the left edge does not.

## Elevation & Depth

Flat by default. Depth comes from tonal steps on one hue axis (page → card → raised) and from hairline rules between sections. Inside a document, sections are separated by a 1px hairline rather than wrapped in cards. Cards are for discrete objects a user acts on (an achievement, a notification, a settings entry), never as the default wrapper for content. Shadows exist in three levels and belong to things that float: popovers, menus, dialogs, toasts. The current card style (1px border plus the low shadow) is the incumbent and stays where it is; new work should not add shadows to resting surfaces.

### Shadow Vocabulary

- **Panel** (`box-shadow: 0 1px 2px oklch(0.221 0.035 260 / 6%), 0 4px 10px oklch(0.221 0.035 260 / 4%)`; dark: `0 1px 2px oklch(0 0 0 / 24%), 0 6px 14px oklch(0 0 0 / 18%)`): the existing card; the ceiling for anything at rest.
- **Panel MD** (`0 2px 4px … / 6%, 0 8px 20px … / 6%`): popovers, dropdown menus.
- **Panel LG** (`0 4px 8px … / 8%, 0 16px 40px … / 8%`): dialogs and modal panels only.

### Named Rules

**The Rule-Over-Card Rule.** If content is read rather than acted on, separate it with a hairline, not a card. Nested cards are never allowed. A module in the [Intelligence register](#intelligence-register) is the exception to the first sentence.

**The No-Glow Rule.** No glow, blur-as-decoration, mesh gradients or neon in either scope.

### Exception: 3D Vig (beta-only experiment, BRD-001)

On **staging only**, the desktop sign-in brand panel may show Vig as a real-time 3D bust. It is
gated by `VIG_3D_MODEL_URL`, which is empty in production, so production renders the flat image and
loads no three.js. The flat Vig image is the first paint and stays under reduced motion,
Save-Data, no WebGL, or a failed load. The canvas replaces it only after a frame is drawn. Motion
comes only from `design/vig-motion.json` (entrance, a ±4° sway, tilt toward the pointer). There is
no blink, no light animation and no glow (The No-Glow Rule still holds), and lights use brand
tokens. Canonical rule: `../docs/precision-identity.md` "Exception: 3D Vig". Architecture:
`docs/vig-3d.md`.

## Shapes

Gently rounded, never soft. Cards and primary buttons use a 1rem radius, controls 0.75rem, small elements 0.5rem, and the hero surface 1.25rem. Pills (999px) are only for badges and status chips. Borders are 1px; the only heavier mark is the 2px gold inset rule on the active sidebar item, drawn as an inset shadow so the row never shifts.

## Components

### Buttons

Restrained and exact: one filled gold action per view, everything else quiet.

- **Shape:** gently rounded (1rem).
- **Primary:** deep-gold fill with white text in light; champagne-gold fill with obsidian ink in dark. 0.625rem × 1rem padding, label weight. Full width on phones, auto width from 40rem.
- **Hover / Focus / Active:** brightness up 5% on hover; focus is the gold ring; disabled at 65% opacity. Loading shows an inline spinner and blocks the pointer.
- **Secondary (accent outline):** a 9% gold wash on the card with gold text and a hairline border; used for "add" and in-panel actions.

### Chips

- **Section sub-nav:** hairline border, secondary text, 0.75rem radius, label size. Active: gold text on the soft gold wash.
- **Pro badge:** a gold pill with white (light) or obsidian (dark) text at 10px bold. Static; no shimmer.
- **Direction pill:** sign + arrow + value on a 12–14% wash of gain, loss or flat.

### Cards / Containers

- **Corner Style:** 1rem.
- **Background:** card-white (light), midnight-navy (dark).
- **Shadow Strategy:** the Panel level at most (see Elevation & Depth).
- **Border:** 1px hairline.
- **Internal Padding:** 1rem, 1.25rem from 768px.

### Intelligence register

A second register for screens that are about market data: one bordered **module** per question, each with its own source.

**Where it applies.** Markets, Economy, Calendar, News, Rates, stock detail and Who Owns?. Never Today, Money, Wealth or Plan.

**Exceptions.** A module is a card around content that is read, so this register is the one exception to the Rule-Over-Card Rule. A module's code (3 or 4 capital letters) is its exception to the Sentence-Case Rule: the code only, never translated and never read aloud. JetBrains Mono may set the code. Titles and labels stay sentence case.

**Look.** `surface/card`, a 1px `border/separator`, radius 16, no shadow, no glass. No new colour or size token.

- Padding 12px on phones, 16px from 600px. Gap 12px inside a module; between modules 12px on phones, 16px wider.
- Code: mono 12px semibold, no extra letter spacing. Title: 15px semibold. Figures: label 12px regular, value 17px semibold tabular, change 12px semibold. Insight: 13px. Source line: 12px.
- `text/tertiary` is too faint for anything small in a module; `text/secondary` is the floor.
- The direction colours keep their one job, so an arrow (▲ or ▼) comes with them and a badge picks from flat, info and warning. No figure is ever set in gold.
- Figures sit straight on the module surface, divided by hairlines. A boxed tile there would be a card inside a card.

**Body.** One module has one body (a chart, a table or a list) and never a card inside it.

**Source line.** `intelligence.SourceFooter` says who the data is from, what date it describes and how often it changes. Any module with data on screen prints it in plain sight, not behind a hover. When the API names a cadence this build has no word for, the line simply stops after the date. A 1px `border/separator` rule sets it off from the body.

**States.** A module handles [the six states](#the-six-states) in one card that stays mounted. The caller passes its final height as `minHeight`, so nothing below it moves when data arrives. Where a module differs from the general list:

- While loading, its header is already there and only the body is a placeholder.
- With nothing to show, it says so in the middle of the card. A failure and the Pro gate have an icon above the words.
- A failure affects that module alone and offers its own retry; the rest of the page carries on.
- Old data (including after a failed refresh) stays readable: the source line adds the words "Out of date" after the date, both in the warning colour, and the changes and the insight are withheld. The caller keeps changes out of the body too.
- Behind Pro, the reader gets the title and the benefit in a sentence before the gate, never made-up or blurred numbers.

### Inputs / Fields

- **Style:** grouped-field look: a 4% foreground fill, transparent 1px border, 0.75rem radius, subhead size.
- **Focus:** the border turns gold; no glow ring.
- **Error / Disabled:** error text in loss colour under the field; disabled uses the disabled token and no fill change.

### Navigation

- **Rows:** 15px. Active item: gold text, a 6% gold wash and a 2px gold inset rule on the leading edge.
- **Structure:** groups, bottom bar, top bar and palette are in Navigation (DS 2.0) below.

### Document Section (signature)

The digest pattern: a page title, a period line in the reader's locale, an optional narrative at a 65ch measure, a contents row of plain links, then sections separated by hairlines, each with a title and its figures as rows or a table. Arriving at a section from a deep link tints it with the soft gold wash for about two seconds; under reduced motion there is no tint.

## Components (DS 2.0)

The canonical set from spec § 6.1. A page uses the canonical component; a row marked legacy still ships and is absorbed in the phase named, so do not build new screens on it. Every canonical web component is shown in both themes at `/__dev/kit`.

| Semantic component                | Web component                                                   | Status                                                                                |
| --------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Page                              | `vigil.DocumentPage`, `vigil.DeckPage`, `vigil.CanvasPage`      | canonical                                                                             |
| Section (a rule, not a card)      | `vigil.Section` (hairline, title, action)                       | canonical                                                                             |
| Card (actionable object only)     | `vigil.Panel`                                                   | canonical                                                                             |
| MoneyText / DeltaText             | `vigil.MoneyText`, `vigil.DeltaText`, on `src/lib/money.ts`     | canonical; `vigil.HeroDelta` is legacy, absorbed by `DeltaText` in P4                 |
| MetricTile                        | `vigil.Metric`                                                  | canonical; `StatPill` and `InsightKPIStrip` are legacy (P4/P5)                        |
| DataTable                         | `vigil.DataTable`                                               | canonical; `tui/table` is legacy (P4/P5)                                              |
| RangeControl                      | `vigil.RangeControl`                                            | canonical                                                                             |
| SegmentedControl                  | `SegmentedControl`                                              | canonical (the existing component, kept)                                              |
| Chart                             | `EChart` + the builders in `src/lib/charts`                     | canonical                                                                             |
| EmptyState                        | `EmptyState`                                                    | canonical                                                                             |
| Skeleton / ErrorRetry / StaleData | `SkeletonBlock`, `vigil.ErrorRetry`, `vigil.AsOf`               | canonical                                                                             |
| Buttons                           | `PrimaryButton`, `SecondaryButton`, `GhostButton`, `IconButton` | canonical; `NativeButton` and `SecondarySubmitButton` are legacy (P4/P5)              |
| Toast                             | `UnlockToast` on the `.achievement-toast` layer                 | placement canonical; `ToastBanner` (inline) and the sonner wrapper are legacy (P4/P5) |
| Floating action zone              | `QuickAssistant` on `--float-offset`                            | canonical; at 1024px and up Q is the "Ask Q" button in `DesktopTopBar`                |
| Module (Intelligence register)    | `intelligence.Module`                                           | canonical                                                                             |
| SourceFooter                      | `intelligence.SourceFooter`                                     | canonical                                                                             |
| RegimeBadge                       | `intelligence.RegimeBadge`                                      | canonical                                                                             |
| InsightLine                       | `intelligence.InsightLine`                                      | canonical                                                                             |
| ModuleGrid                        | `intelligence.ModuleGrid`                                       | canonical                                                                             |

### Money, change and staleness

- `vigil.MoneyText` and `vigil.DeltaText` format only through `money`, `signedMoney`, `compactMoney` and `signedPercent` in `src/lib/money.ts`. A delta carries its sign, its ▲/▼ and its basis label, and reads its amount aloud. `DeltaText` requires `basis`; the percent is spoken without a sign ("down 3.2%").
- `vigil.AsOf` shows "Prices as of {date}" in place of a change. `src/lib/as-of.ts` decides: the last point is stale when it is more than 4 calendar days old, counted as UTC civil dates so SSR and the browser agree.
- `vigil.Section` is the signature page division. `vigil.ErrorRetry` is the error state: a message and a retry button that reloads the page data (`invalidateAll`) unless the caller passes `onRetry`.

### Range vocabulary

- One vocabulary on every chart: `1D 1W 1M 3M YTD 1Y 5Y ALL`, always uppercase in the UI. `src/lib/ranges.ts` owns it: `RANGE_KEYS`, `PORTFOLIO_RANGES` (`1W 1M 3M 1Y ALL`; YTD stays hidden until API R4), `parseRange` and `rangeHref`.
- The range lives in the URL query, so a chart never shows a range it did not fetch. `parseRange` reads it case-insensitively and falls back to the page default; a feature that talks to its backend in another spelling maps at its own boundary.
- `vigil.RangeControl` takes `ranges`, `active`, `param`, `url` and `label`. It renders one link per range and `rangeHref` keeps every other query param. The default param is `range` (the coin page and the portfolio hero); Crypto Markets passes `param="tf"`. Segments are 44px tall on phones and at least 24px elsewhere.

### The six states

Every data view handles each of these, or says why it cannot occur. A module in the [Intelligence register](#intelligence-register) draws its own error and uses `SourceFooter`, instead of `ErrorRetry` and `AsOf`:

1. **Loading:** a skeleton at the final size.
2. **Empty (first-time):** what the view is for and the one action that fills it.
3. **Empty (filtered):** says the filter hid the rows, and offers to clear it.
4. **Error with retry:** `vigil.ErrorRetry`.
5. **Stale:** `vigil.AsOf`, when the as-of date is older than the data should be.
6. **Pro-gated:** the `ProGate` family, with the benefit stated.

### Floating layer

Below 1024px, toasts own the top of the viewport and the Q button owns the bottom-right corner, so the two never overlap. At 1024px and up there is no floating Q: "Ask Q" sits in the desktop top bar (`DesktopTopBar.svelte`) and opens the Q card top-right, just below that bar. The card and the toast share that slot: an open Q card covers the toast by design, because the card is a modal the user opened, in the top layer, and the toast is still announced as a status.

| Viewport      | Rule                                                                                                                                                                                                              |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Below 1024px  | Toasts sit at the top, just below the top bar (`--app-topbar-height`, plus the notch inset). Q is bottom-right, above the tab bar by `--float-offset`. The page ends with room for it, so it covers no control.   |
| 1024px and up | The desktop top bar (`--app-desktop-topbar-height`) holds Q. Toasts sit top-right, 0.75rem below that bar and 1.5rem from the right edge. The Q card opens top-right, 0.5rem below the bar. No floating Q button. |

`--float-offset` (0.5rem), `--app-topbar-height` and `--app-desktop-topbar-height` (4.25rem) are defined in `src/lib/styles/legacy/theme.css`; a new floating control uses them and does not invent its own offsets.

### Motion

The motion tokens (`--motion-fast` and the rest) are live. The global `prefers-reduced-motion: reduce` rule in `src/lib/styles/legacy/styles.css` kills transitions and animations, except short opacity fades on dialogs, popovers and toasts, where a hard cut would read as broken. It stays; a test guards it.

## Navigation (DS 2.0)

Norviq has six domains, in this order, and each answers one question. `src/lib/nav/destinations.ts` is the source of names: a destination has one name on every surface. The design record is `docs/superpowers/plans/2026-11-25-ds2-p3-destinations.md`.

| Domain       | Question                                       |
| ------------ | ---------------------------------------------- |
| Today        | Where do I stand, what changed, what needs me? |
| Money        | Where does my money go?                        |
| Wealth       | What do I own and how is it doing?             |
| Planning     | Where am I heading?                            |
| Intelligence | What's happening in markets and why?           |
| Community    | What are others doing?                         |

- **Sidebar:** one group per domain. A group lists its picks (★): at most 7, in table order, chosen by editors, not by usage. Each group ends with "All in {domain} →", a link to the `/{domain}` index page, which lists every destination in the domain with a one-line description. The foot holds "Search and commands ⌘K", Settings and the account row. Settings is not a group.
- **Mobile (under 1024px):** a five-tab bottom bar: Today `/dashboard`, Money `/expenses`, Wealth `/portfolio`, Plan `/planning`, More `/more`. The active tab is gold. More is the index of everything else. Above it, a top bar holds the logo and icon buttons, and a section sub-nav of chips sits under the banner. The chips are the active destination's own sub-pages; where it has none (Overview, Holdings), they are its domain's picks, the active one marked, then "All in {domain} →", so a phone reaches every pick without search.
- **Desktop top bar (1024px and up):** on the left "{Domain} · {weekday day month}". On the right a search button, "Search holdings, pages, actions" with ⌘K, then notifications, then "Ask Q".
- **⌘K palette:** loaded on demand, not in the first bundle. It searches actions, destinations and symbols. A row locked behind Pro shows the Pro badge.
- **Gated destinations:** when a feature gate is off, its destinations are absent from every surface: sidebar, index pages, bottom bar and palette. Nothing is greyed out.

## Today (DS 2.0 P4)

`/dashboard` is one calm page, in DOM order: the guided-start card, the greeting (the h1) with a one-line summary and the prices-as-of line, then a grid. At 1280px and up the grid is two columns (`2fr 1fr`): the value hero beside "Your focus today"; below them three tiles (Spending this month, Goals, the market brief, which is unchanged); then Recent activity, full width, with one "All activity →" link. Below 1280px it is one column in the same order. The page root is `today-page`: it drops the legacy `overview-modern-page` class (Pulse still uses it) and sets its own measure, 92rem, and 104rem from 1800px.

- **Focus** is computed on the client from the loaded data and the device's dismissals (a skeleton holds the space until mount). The rules and their order live in `src/lib/features/dashboard/today/focus.ts`, proven by the shared fixture `today/__fixtures__/focus.json`.
- **As-of** shows once per section: the header carries the prices-as-of date; the hero repeats it only when its data is stale.
- **Decisions (D1-D10)**: the hero says "Portfolio value" (not "Net worth") and has no Investments/Cash/Other row; the inbox ("Needs you now"), the attention panel, asset search, the liquid-reserve metric, the tools panel, the Connect-agent pill and the "Open period"/"Full activity" links are removed (⌘K reaches search, tools and "Connect your agent"); the brief is kept as the third tile; `?range=` carries portfolio range keys (`1W 1M 3M 1Y ALL`, default `1M`); the Goals tile is financial goals, not weekly focus points.

## Money and numbers

One formatting contract on every platform (spec § 5.4), implemented on web by `src/lib/money.ts` and proven by the shared golden fixtures (`src/lib/__fixtures__/money.json`, a byte copy of `docs/design-system-fixtures/money.json`, also copied into the iOS and Android tests).

- **Currency comes from the data**: the holding's currency, the portfolio's base currency, or the user's display currency for cross-portfolio totals. Never the device locale, never a default of USD. A missing code renders the number with "—" in place of a currency.
- **Locale decides only separators**, the decimal mark and the symbol's position (en, pt-PT).
- **Symbol or code**: the symbol when it is unambiguous for the locale (€, £, $ for USD in en), the code otherwise (US$ in pt-PT, CHF). One formatter decides; call sites never build money strings.
- **Decimals per currency** (2 for EUR and USD, 0 for JPY). Compact form (`€1.24M`) only in tiles and axes, never in tables.
- **Sign**: U+2212 minus. A leading + only on deltas, which also carry ▲/▼ plus colour and an accessible label ("down 2.4 percent").
- **Percent**: the API and formatter take fractions; one decimal by default, two in tables.
- **Every delta names its basis** ("vs previous close", "30 days", "vs budget"). A figure based on market prices says "as of 16:00 ET" or "delayed 15 min" once per section.
- **Mixed currencies are never silently summed**: a converted total shows "≈" and its rate and date; without FX provenance the page shows per-currency subtotals.

## Charts

Charts follow spec § 5.5; ECharts on web (slim bundle).

- **Real time axes**: dates as dates, ticks chosen by range, no first/last-only labels.
- **Money axes and tooltips** use the series' currency through the money contract. The tooltip shows value, date and change from the start of the range.
- **The range control belongs to the chart** and is part of its query: a chart never shows a range it did not fetch. One vocabulary on every platform, **1D 1W 1M 3M YTD 1Y 5Y ALL**, each chart offering only the subset its data supports.
- **Line colour follows direction** over the visible range for a portfolio or net-worth value: gain if the end is at or above the start, else loss. Anything without a direction (spending, a price, a projection) is drawn in ink (`--chart-line`). Never gold, never fixed green.
- **A benchmark or comparison line** is dashed secondary ink with a legend.
- **States**: a skeleton at the final size while loading; "No history yet. Your first snapshot is taken tonight." when empty; points, not a line, under 3 points; a retry on error. Never synthetic data.
- **Every chart has a text summary** for assistive tech, e.g. "Portfolio up 3.2 percent over 1 month, from €93,110 to €96,320".

## Do's and Don'ts

### Do:

- **Do** keep gold to the primary action, active nav, focus and selection (The Lamp Rule).
- **Do** use the gain/loss tokens with a sign or arrow for every directional figure.
- **Do** set numbers in tabular figures and right-align numeric table columns.
- **Do** separate read-only content with hairline rules; reserve cards for things a user acts on.
- **Do** start every app page at the main gutter and pick its width from Document, Deck or Canvas.
- **Do** use the motion tokens (140 / 240 / 320ms, decelerating) and make every animation degrade to nothing under reduced motion.
- **Do** check both scopes; light is a first-class user setting.

### Don't:

- **Don't** use gold to mean profit, or green and red as decoration.
- **Don't** put white text on champagne gold (1.96:1).
- **Don't** add glow, neon, mesh gradients, gradient text or decorative circuitry.
- **Don't** nest cards, or wrap every section in a card by default (modules in the [Intelligence register](#intelligence-register) are the exception to the second).
- **Don't** add shadows to resting surfaces beyond the Panel level.
- **Don't** put uppercase tracked eyebrows above sections (outside the Brief Masthead Exception).
- **Don't** set a number in Brygada 1918, or use the serif for controls, tables or body text.
- **Don't** animate changing values in tables, or celebrate gains and losses with motion.
- **Don't** gate content visibility on an animation; content is visible by default and motion only enhances it.
