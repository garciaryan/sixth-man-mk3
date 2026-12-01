# Compare trend chart and player headshots — Design

Date: 2026-11-30. Status: approved approach, short design (small change).

## Intent

The league's managers use Sixth Man to make decisions that earn more fantasy points. The compare screen should lead
with fantasy points and show who is rising or fading, so pickups, trades and start/sit calls are easier ("buy low /
sell high"). Player headshots make the screens quicker to scan.

A written comparison summary was considered and dropped.

## Goals

- `/compare` opens with a trend chart of each player's fantasy points across the season, then FP/G by window.
- The chart is interactive: hover (or tap) a point to see that game; tap a legend entry to hide or show a player.
- Headshots appear on `/players`, `/compare` and `/player/[key]`.

## Non-goals

- No written summary, projections or opponent data.
- No new runtime dependencies (still only `next`, `react`, `react-dom`).
- No extra Yahoo requests.

## Anti-goals

- Fantasy points must not be pushed below the fold by decoration. On a phone the chart and FP/G table come first.
- The page must not render blank while JavaScript loads.

## Approaches

1. **Server-rendered SVG plus a small client component (chosen).** The chart is drawn on the server like the existing
   `Sparkline`, so it appears with the HTML. A small client component adds hover details and legend toggles. Costs
   about 150 lines of chart code we own.
2. Charting library (e.g. Recharts): less code, but breaks the three-dependency rule, adds page weight and renders
   only after hydration.
3. Static SVG with `<title>` tooltips only: simplest, but not the dynamic feel that was asked for.

## Design

### Compare page, top to bottom

1. Player headers: headshot, name (links to the player page), NBA team, positions, injury badge, and a colour swatch
   matching the chart line.
2. **Trend chart.** One line per player (up to 4, distinct colours that work in light and dark mode): a 5-game rolling
   average of fantasy points, plotted by game date from season start to yesterday. Each game is a faint dot behind
   the line. A gap in dates shows missed games. Hover or tap a point: date, that game's FP, rolling average. Legend
   entries toggle lines.
3. **FP/G by window:** rows = players, columns = Season, L30, L14, L7; best per column highlighted (the existing
   `fpts` rows, transposed).
4. Existing window tabs and per-stat tables (per game, and points by stat) stay below, unchanged.

The current "Last 15 games" sparkline row is replaced by the chart.

### Data

- `lib/view/compare.ts` returns, per player, the season's games as `{ date, fpts, rolling }` (pure, unit-tested;
  rolling = mean of the last up-to-5 games including this one).
- The chart's scale and paths are computed by a pure function (tested); the React component only renders them.

### Headshots

- Migration adds `players.headshot_url` (nullable).
- `parsePlayers` reads `headshot.url` (fallback `image_url`) from Yahoo's player resource; the daily players step
  already fetches it, so no new request. The hand-made fixture gains a headshot.
- Rendered with plain `<img>` (lazy, fixed size, `alt=""` since the name is beside it) and a neutral circle when
  missing. Sizes: about 28px in the players table, 48px on compare, 72px on the player page.
- Images load from Yahoo's image host (`s.yimg.com`); no tokens are involved.

## Left to the builder

Exact colours, chart dimensions and axis tick spacing; whether the hover layer uses pointer events on the SVG or
invisible hit targets; mobile layout details within the anti-goals above.
