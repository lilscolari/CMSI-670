# Basketball interaction prototypes

Two basketball statistics prototypes for a study of direct manipulation versus preset filters.
Each folder is self-contained: it can be uploaded to its own GitHub repository and served with
GitHub Pages as is, with no build step and no libraries.

| Folder | What it does | Direct manipulation | Preset filters (baseline) |
| --- | --- | --- | --- |
| `draw-a-zone/` | Ranks NBA players by their shooting in an area of the court | Draw any shape on the court, drag it to move it | Pick one of six standard zones from a list |
| `any-stretch/` | Box score, shot chart and plus-minus for part of a game | Drag across the game timeline, pull the edges, or click a player's stint | Buttons for the whole game, a quarter, the last 5:00, or the best and worst runs |

Each folder has a `README.md`: how to run it, what each file does, and where the data comes from.

## Running either prototype on your computer

Browsers will not load the data files from a page opened by double-clicking `index.html`.
Serve the folder instead:

```
cd <this folder>
python -m http.server 8000
```

Then open:

- http://localhost:8000/draw-a-zone/ (direct manipulation)
- http://localhost:8000/draw-a-zone/?mode=preset (preset filters)
- http://localhost:8000/any-stretch/
- http://localhost:8000/any-stretch/?mode=preset

Stop the server with Ctrl+C.
