# Draw a Zone

Draw any shape on a basketball half court and see which NBA players shot best, or most, from exactly
that area in the 2025-26 season. The leaderboard re-ranks while you draw or drag the shape.

There are two versions of the page, for comparing interaction styles:

- `index.html`: **direct manipulation.** Draw a shape, drag it to move it, or click to pick one 3-foot square.
- `index.html?mode=preset`: **preset filters.** Choose one of six standard zones (restricted area,
  paint, mid-range, left corner 3, right corner 3, above the break 3) from a dropdown.

Everything else (data, leaderboard, colors) is the same in both.

## Running it

From this folder (or its parent), run `python -m http.server 8000` and open
http://localhost:8000/ (or http://localhost:8000/draw-a-zone/ from the parent).
Opening `index.html` directly does not work, because browsers block loading `data/` from a file.
On GitHub Pages it works as is.

## Files

| File | What it holds |
| --- | --- |
| `index.html` | The page layout: header, controls, the court, the leaderboard |
| `style.css` | All styling, including the sliding leaderboard rows |
| `app.js` | The page's behavior: state, drawing, ranking, and updating the screen |
| `data.js` | Loads the shot file and reshapes it (combines traded players, flattens cells) |
| `court.js` | Court geometry: drawing the lines, cell positions, the preset zones, point-in-shape |
| `data/shots-2025-26.json` | Every NBA shot of 2025-26, counted by player and 3-foot square |

## The data

`data/shots-2025-26.json` is built from NBA.com's shot locations. It counts attempts, makes
and threes made for every player in every 3-foot square of the half court. Shots are only stored
by square, so a drawn shape snaps to whole squares: a square is in the shape if its center is.

## Changing it

- The six preset zones are defined in `court.js` (`PRESET_ZONES` and `zoneOf`).
- The number of leaderboard rows and the default minimum attempts are at the top of `app.js`.
- To use another season, change `DATA_URL` in `app.js` and put that season's shot file in `data/`.
