# Any Stretch

Pick any stretch of an NBA game and get the box score, shot chart and plus-minus for exactly that
stretch: a 12-0 run, the last six minutes, or the time a player was on the floor.

There are two versions of the page, for comparing interaction styles:

- `index.html`: **direct manipulation.** Drag across the game chart to select a stretch, drag the
  selection to slide it, pull its edges, or click a player's bar to select one of his stints. Edges
  snap to the quarter lines when dropped near them. Click empty space to go back to the whole game.
- `index.html?mode=preset`: **preset filters.** Buttons for the whole game, each
  quarter (and overtime), the last 5:00, and the game's best and worst runs.

The chart, box score and shot chart are the same in both.

The address keeps the team, game and stretch (for example `?team=GSW&game=0022501199&from=14400&to=21600`),
so a stretch can be bookmarked or linked to a study task.

## Running it

From this folder (or its parent), run `python -m http.server 8000` and open
http://localhost:8000/ (or http://localhost:8000/any-stretch/ from the parent).
Opening `index.html` directly does not work, because browsers block loading `data/` from a file.

## Files

| File | What it holds |
| --- | --- |
| `index.html` | The page layout: controls, preset buttons, the game chart, box score, shot chart |
| `style.css` | All styling |
| `app.js` | The page's behavior: state, dragging, computing the stretch, updating the screen |
| `gametime.js` | Game-time helpers: the clock, score margins, on-court intervals, box-score lines |
| `data.js` | Loads the game files, lists teams and games, and holds team names and colors |
| `court.js` | Drawing the half court for the shot chart |
| `data/flow-2025-26.json` | Every game's score margin each time it changed |
| `data/rotations-2025-26.json` | When every player checked in and out of every game, plus player names |
| `data/events-2025-26-GSW.json`, `-LAC.json`, `-SAC.json` | Every shot, rebound, assist and so on, with its time, for two games only (see below) |

## The events files (needed for points, shots and the shot chart)

`data/` includes events for two games:

| Game | In the events files for |
| --- | --- |
| GSW at LAC, 2026-04-12 (`0022501199`, L 110-115) | GSW, LAC |
| GSW at SAC, 2026-04-10 (`0022501184`, L 118-124) | GSW, SAC |

The points in each file add up to the final scores. Every other game still works, but its box score
shows only minutes and plus-minus, with no shot chart.

To add more games, add their events to `data/events-2025-26-XXX.json`. A game must be in the file
of every team you will select it from, because the page loads only the chosen team's file.

Each event is `[time, side, playerId, code]`, plus `x, y` for shots. `side` is 0 for the file's
team and 1 for the opponent; the codes are listed in `gametime.js` (`CODES`).

## How the numbers are counted

- **Time** is in tenths of a second from tip-off (a quarter is 7200), as in NBA.com's feeds.
- **Minutes** are the overlap between each of a player's stints and the selected stretch.
- **Plus-minus** is the team's scoring margin during the player's minutes inside the stretch.
- A play at exactly the moment of a substitution counts for the players who were on the floor
  before it, since substitutions happen at dead balls after the play.
