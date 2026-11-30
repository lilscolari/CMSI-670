# Basketball interaction prototypes

Two basketball statistics prototypes for a study of direct manipulation versus preset filters.
Each folder is self-contained.

| Folder | What it does | Direct manipulation | Preset filters (baseline) |
| --- | --- | --- | --- |
| `draw-a-zone/` | Ranks NBA players by their shooting in an area of the court | Draw any shape on the court, drag it to move it | Pick one of six standard zones from a list |
| `any-stretch/` | Box score, shot chart and plus-minus for part of a game | Drag across the game timeline, pull the edges, or click a player's stint | Buttons for the whole game, a quarter, the last 5:00, or the best and worst runs |

Each folder has a `README.md`: how to run it, what each file does, and where the data comes from.

---

## Prototype 1: Draw a Zone

![Draw a Zone](screenshots/draw-a-zone.png)

**Website:** [Direct manipulation version](https://lilscolari.github.io/CMSI-670/interactive-visualization-prototypes/draw-a-zone/) · [Preset filter version](https://lilscolari.github.io/CMSI-670/interactive-visualization-prototypes/draw-a-zone/?mode=preset)

### Overview
This is a classic shot chart heatmap that showcases locations on the floor where players shoot the ball more frequently and effectively. Each square on the court represents a region of the court and an aggregate summary of the shots a player takes in that region. However, this is not a traditional shot chart as it shows relative rankings by selective region and not an individual player's map. The leaderboard gets updated and ranks the players in that region by the ranking key: makes, field-goal percentage, or points per shot. You can also slide a filter bar to input the minimum number of attempts from a single cell for a player to be considered for the leaderboard.

### How to Use
**Direct manipulation:** You can draw a shape on the court by holding down and moving the cursor around. Once a selected region is created, the leaderboard is generated to reflect the best player's in that region according to the sorting key. This region can be any size, from a single square to the entire court and it can be moved around by clicking the region and dragging it elsewhere. The leaderboard dynamically updates as the region is redrawn or moved. Hovering over a player's row in the leaderboard adds extra information inside the selected cells. A square is shown in each cell with a bigger size representing a larger volume of shots from that region. The color indicates the points per shot from that region relative to league average with red being higher and blue lower. If you select a player from the leaderboard, the squares will stay as you move or draw new zones, showing how that player's shot tendencies change across the court.

**Preset filters:** In this mode, you have the option to sort the leaderboard by the same 3 options, but you cannot draw your own region. You must select from 6 preset zones to update the highlighted region: restricted area, in the paint, mid-range, left corner 3, right corner 3, and above the break 3. The leaderboard functions the same way. 

### Design Choices
The _preset filters_ mode is an easy way to instantly select common regions of the court, but it is limited to those preset options. With the direct manipulation mode, you can select more complex regions and analyze more complex questions. Being able to draw your own zone allows you to investigate certain regions of the court that presets might not cover. You can see who is efficient from certain spots in the midrange, who is the best near the basket, and more. The red and blue colors were chosen to represent above average and below average points per shot because they do not commonly conflict among colorblind individuals and they have a direct world mapping to "hot" and "cold". The slider allows users to filter the leaderboard so that they can manage who is displayed: more frequent shooters or not. Using size allows us to showcase shot frequency. 

---

## Prototype 2: Any Stretch

![Any Stretch](screenshots/any-stretch.png)

**Website:** [Direct manipulation version](https://lilscolari.github.io/CMSI-670/interactive-visualization-prototypes/any-stretch/) · [Preset filter version](https://lilscolari.github.io/CMSI-670/interactive-visualization-prototypes/any-stretch/?mode=preset)

### Overview
This is a multi-layered chart that displays a game's scoring margins and the rotational minutes each player played during the game with a horizontal bar representing time on the floor for each player of each of the 2 teams in the game. The scoring margin chart is shaded red to represent when the selected team is leading and blue when they are trailing, highlighting the scoring trends of the game. Directly beneath, each player's minutes afrom each team re aligned with the game's margin to showcase who was on the floor during certain stretches. At the bottom, there is a box score table displaying the general statistics like points, total minutes, etc. and a shot chart that can be switched by team. The box score and shot chart dynamically update as different stretches are selected.

### How to Use
**Direct manipulation:** In this mode, you can drag anywhere on the main chart (above the box score and shot chart) and select a region to update the page. This region can later be adjusted by pulling its edges inward, expanding them further out, or dragging the entire selection to a different location. When dragging, the line snaps to the quarter lines if close enough to help with viewing general periods like an individual quarter. If there is a current selection, you can click a white spot anywhere else in the graph to reset the highlighted region. Clicking a player's bar instantly selects that region.

**Preset filters:** You cannot use direct manipulation to filter the data in this mode. However, you can select preset buttons to filter the box score and shot chart. These are common stretches like each quarter, the last 5 minutes of a game, a team's best run, and their worst run.

### Design Choices
The _preset filters_ mode is an easy way to instantly select common regions of a game, but it is limited to those preset options. The direct manipulation mode allows users to dynamically change their selection and explore how the box score and shot chart change across unique regions of the game. By allowing direct manipulation, users can be in control of the data they view and answer questions they want to answer. The red and blue colors were chosen to represent the best and worst runs because they do not commonly conflict among colorblind individuals and they have a direct world mapping to "hot" and "cold". Another good use of color is in the box score table. Each team's table has a header row colored by the team's signature color so users can instantly recognize which table belongs to who. Additionally, alternating rows are colored differently so a single row of data is easy to identify amongst many rows. Highlighting a player in either the box score of main graph fades the minute rotations of other player's so we can focus on the highlighted player and also filters the shot chart. Linking the graphs this way allows users to analyze a single player more closely and follow this analysis from graph to graph.

---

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
