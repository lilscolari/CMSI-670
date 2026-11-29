// app.js: the Draw a Zone page.
//
// Two versions of the same page, chosen by the address:
//   index.html               direct manipulation: draw any shape on the court
//   index.html?mode=preset   preset filters: pick one of the fixed zones from a list

import { svgEl, drawCourtLines, pointerToSvg, pointInPolygon, PRESET_ZONES } from "./court.js";
import { loadShots, totalsIn, pointsPerShot } from "./data.js";

const DATA_URL = "data/shots-2025-26.json";
const TOP_N = 10; // rows for leaderboard
const ROW_HEIGHT = 46;


const params = new URLSearchParams(window.location.search);
const state = {
  mode: params.get("mode") === "preset" ? "preset" : "draw",
  polygon: [], // the drawn shape, as SVG points [[x, y], ...] (draw mode)
  presetZone: "", // the chosen zone key (preset mode)
  sortBy: "fgm", // "fgm" (makes), "fgPct" or "pps" (points per shot)
  minFga: 25, // minimum attempts in the selection to appear in the leaderboard
  hoverId: null, // player under the mouse in the leaderboard
  pinnedId: null, // player clicked in the leaderboard
};

let data = null;
const svg = document.getElementById("court");
const layers = {}; // SVG groups, drawn in this order (later ones on top)
const boardRows = new Map(); // player id -> leaderboard row element, reused so rows can slide

// ---------------------------------------------------------------- start up
async function start() {
  data = await loadShots(DATA_URL);
  document.getElementById("season").textContent = data.season;
  buildCourt();
  buildControls();
  if (state.mode === "draw") listenForDrawing();
  render();
}

function buildCourt() {
  svg.setAttribute("viewBox", "-255 0 510 390");
  layers.density = svgEl("g", {}, svg);
  layers.selection = svgEl("g", {}, svg);
  drawCourtLines(svg);
  layers.focus = svgEl("g", {}, svg);
  layers.shape = svgEl("g", {}, svg);

  // Faint squares show where the league shoots most, so users can see what they are drawing over.
  // This layer never changes, so it is drawn once here.
  let most = 0;
  for (const cell of data.cells) most = Math.max(most, data.league[cell.index * 3]);
  for (const cell of data.cells) {
    const attempts = data.league[cell.index * 3];
    if (!attempts) continue;
    svgEl("rect", {
      x: cell.svgX - 14, y: cell.svgY - 14, width: 28, height: 28, rx: 3,
      class: "density", opacity: 0.08 + 0.5 * Math.sqrt(attempts / most),
    }, layers.density);
  }
}

function buildControls() {
  document.body.classList.add(`mode-${state.mode}`);

  // Preset mode: fill the zone dropdown.
  const zoneSelect = document.getElementById("zone");
  for (const zone of PRESET_ZONES) {
    const option = document.createElement("option");
    option.value = zone.key;
    option.textContent = zone.label;
    zoneSelect.appendChild(option);
  }
  zoneSelect.addEventListener("change", () => {
    state.presetZone = zoneSelect.value;
    render();
  });

  document.getElementById("sort").addEventListener("change", (e) => {
    state.sortBy = e.target.value;
    render();
  });

  const minInput = document.getElementById("min-fga");
  minInput.addEventListener("input", () => {
    state.minFga = Number(minInput.value);
    document.getElementById("min-fga-label").textContent = state.minFga;
    render();
  });

  document.getElementById("clear").addEventListener("click", () => {
    state.polygon = [];
    state.presetZone = "";
    zoneSelect.value = "";
    render();
  });
}

// ---------------------------------------------------------------- drawing (direct manipulation)
// Press on empty court and drag: draw a new shape.
// Press inside the current shape and drag: move it.
// Click without dragging: select just the 3-foot square under the pointer.
let drag = null; // what the current press is doing
let frameRequested = false;

function listenForDrawing() {
  svg.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    const point = pointerToSvg(svg, event);
    if (state.polygon.length >= 3 && pointInPolygon(point, state.polygon)) {
      drag = { kind: "move", start: point, original: state.polygon.map((p) => [...p]) };
    } else {
      drag = { kind: "draw", points: [point] };
    }
    svg.setPointerCapture(event.pointerId); // keep getting moves even if the pointer leaves the court
  });

  svg.addEventListener("pointermove", (event) => {
    if (!drag) return;
    const [x, y] = pointerToSvg(svg, event);
    if (drag.kind === "draw") {
      const [lastX, lastY] = drag.points[drag.points.length - 1];
      if (Math.hypot(x - lastX, y - lastY) < 6) return; // skip tiny moves
      drag.points.push([x, y]);
      state.polygon = drag.points;
    } else {
      const dx = x - drag.start[0];
      const dy = y - drag.start[1];
      state.polygon = drag.original.map(([px, py]) => [px + dx, py + dy]);
    }
    renderSoon();
  });

  svg.addEventListener("pointerup", (event) => {
    if (drag && drag.kind === "draw") {
      const [x0, y0] = drag.points[0];
      const farthest = Math.max(...drag.points.map(([x, y]) => Math.hypot(x - x0, y - y0)));
      if (drag.points.length < 3 || farthest < 12) {
        // A click, not a drag: select the square under the pointer.
        const [x, y] = pointerToSvg(svg, event);
        const cell = nearestCell(x, y);
        state.polygon = [
          [cell.svgX - 15, cell.svgY - 15], [cell.svgX + 15, cell.svgY - 15],
          [cell.svgX + 15, cell.svgY + 15], [cell.svgX - 15, cell.svgY + 15],
        ];
      }
    }
    drag = null;
    render();
  });
}

function nearestCell(x, y) {
  let best = data.cells[0];
  for (const cell of data.cells) {
    if (Math.hypot(cell.svgX - x, cell.svgY - y) < Math.hypot(best.svgX - x, best.svgY - y)) best = cell;
  }
  return best;
}

// Redraw at most once per screen frame, so a fast drag doesn't re-rank hundreds of times a second.
function renderSoon() {
  if (frameRequested) return;
  frameRequested = true;
  requestAnimationFrame(() => {
    frameRequested = false;
    render();
  });
}

// ---------------------------------------------------------------- the core computation
function selectedCells() {
  if (state.mode === "preset") {
    return data.cells.filter((cell) => cell.zone === state.presetZone).map((cell) => cell.index);
  }
  if (state.polygon.length < 3) return [];
  // A cell is in the shape if its center is.
  return data.cells.filter((cell) => pointInPolygon([cell.svgX, cell.svgY], state.polygon)).map((cell) => cell.index);
}

// Every player's totals inside the selection, filtered and sorted.
function rankPlayers(selected) {
  const rows = [];
  for (const player of data.players) {
    const t = totalsIn(player.cells, selected);
    if (t.fga < Math.max(1, state.minFga)) continue;
    rows.push({ ...t, id: player.id, name: player.name, team: player.team, fgPct: t.fgm / t.fga, pps: pointsPerShot(t) });
  }
  rows.sort((a, b) => b[state.sortBy] - a[state.sortBy] || b.fga - a.fga);
  return rows;
}

// ---------------------------------------------------------------- drawing the screen
function render() {
  const selected = selectedCells();
  const league = totalsIn(data.league, selected);
  const ranked = rankPlayers(selected);
  renderSelection(selected);
  renderShape();
  renderFocus(selected, ranked);
  renderSummary(selected, league, ranked.length);
  renderBoard(ranked.slice(0, TOP_N), pointsPerShot(league));
}

function renderSelection(selected) {
  layers.selection.replaceChildren();
  for (const index of selected) {
    const cell = data.cells[index];
    svgEl("rect", { x: cell.svgX - 15, y: cell.svgY - 15, width: 30, height: 30, class: "selected" }, layers.selection);
  }
}

function renderShape() {
  layers.shape.replaceChildren();
  if (state.mode !== "draw" || state.polygon.length < 2) return;
  const d = "M " + state.polygon.map(([x, y]) => `${x} ${y}`).join(" L ") + " Z";
  svgEl("path", { d, class: drag && drag.kind === "draw" ? "shape drawing" : "shape" }, layers.shape);
}

// When a leaderboard row is hovered or pinned, show that player's shots inside the selection:
// bigger squares for more attempts, red where he scores better than the league from that cell, blue where worse.
function renderFocus(selected, ranked) {
  layers.focus.replaceChildren();
  const id = state.hoverId ?? state.pinnedId;
  const player = id == null ? null : data.players.find((p) => p.id === id);
  if (!player) return;
  const totalInSelection = totalsIn(player.cells, selected).fga || 1;
  for (const index of selected) {
    const attempts = player.cells[index * 3];
    if (!attempts) continue;
    const cell = data.cells[index];
    const mine = pointsPerShot({ fga: attempts, fgm: player.cells[index * 3 + 1], fg3m: player.cells[index * 3 + 2] });
    const leagues = pointsPerShot({ fga: data.league[index * 3], fgm: data.league[index * 3 + 1], fg3m: data.league[index * 3 + 2] });
    // Small samples are pulled toward zero difference: 2-for-2 should not look like the best spot on the floor.
    const difference = ((mine - leagues) * attempts) / (attempts + 8);
    const size = 8 + 20 * Math.sqrt(attempts / totalInSelection);
    svgEl("rect", {
      x: cell.svgX - size / 2, y: cell.svgY - size / 2, width: size, height: size, rx: 2,
      fill: colorFor(difference / 0.3),
    }, layers.focus);
  }
}

// -1 (much worse than the league) ... 0 (same) ... +1 (much better), as a color.
function colorFor(t) {
  const amount = Math.round(Math.min(1, Math.abs(t)) * 100);
  return `color-mix(in oklab, ${t > 0 ? "var(--hot)" : "var(--cold)"} ${amount}%, var(--neutral))`;
}

function renderSummary(selected, league, qualifying) {
  const percent = (v) => `${(100 * v).toFixed(1)}%`;
  const summary = document.getElementById("summary");
  if (!selected.length) {
    summary.textContent = state.mode === "draw"
      ? "Draw a shape on the court to choose an area."
      : "Choose a zone from the list.";
    return;
  }
  summary.textContent =
    `${selected.length} square${selected.length === 1 ? "" : "s"} selected. ` +
    `League: ${league.fga.toLocaleString()} shots here (${percent(league.fga / data.leagueFga)} of all shots), ` +
    `${league.fga ? percent(league.fgm / league.fga) : "–"} FG, ${pointsPerShot(league).toFixed(2)} points per shot. ` +
    `${qualifying} players qualify.`;
}

function renderBoard(top, leaguePps) {
  const list = document.getElementById("board-rows");
  list.style.height = `${top.length * ROW_HEIGHT}px`;
  const keep = new Set(top.map((r) => r.id));
  for (const [id, row] of boardRows) {
    if (!keep.has(id)) {
      row.remove();
      boardRows.delete(id);
    }
  }
  top.forEach((r, i) => {
    let row = boardRows.get(r.id);
    if (!row) {
      row = document.createElement("div");
      row.className = "row";
      row.addEventListener("mouseenter", () => { state.hoverId = r.id; render(); });
      row.addEventListener("mouseleave", () => { state.hoverId = null; render(); });
      row.addEventListener("click", () => { state.pinnedId = state.pinnedId === r.id ? null : r.id; render(); });
      list.appendChild(row);
      boardRows.set(r.id, row);
    }
    row.style.transform = `translateY(${i * ROW_HEIGHT}px)`;
    row.classList.toggle("pinned", state.pinnedId === r.id);
    row.innerHTML = `
      <span class="rank">${i + 1}</span>
      <span class="who"><b>${r.name}</b><small>${r.team}</small></span>
      <span class="${state.sortBy === "fgm" ? "lead" : ""}">${r.fgm}–${r.fga}</span>
      <span class="${state.sortBy === "fgPct" ? "lead" : ""}">${(100 * r.fgPct).toFixed(1)}%</span>
      <span class="${state.sortBy === "pps" ? "lead" : ""}">
        <i class="swatch" style="background:${colorFor((r.pps - leaguePps) / 0.3)}"></i>${r.pps.toFixed(2)}
      </span>`;
  });
  document.getElementById("board-empty").hidden = top.length > 0 || selectedCells().length === 0;
}

start().catch((error) => {
  document.getElementById("summary").textContent = `Could not start: ${error.message}. See README.md for how to run the page.`;
});
