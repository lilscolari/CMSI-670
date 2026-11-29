// app.js: the Any Stretch page.
//
// Two versions of the same page, chosen by the address:
//   index.html               direct manipulation: drag across the game to select any stretch,
//                            drag the selection to move it, pull its edges, or click a player's
//                            bar to select the minutes he was on the floor
//   index.html?mode=preset   preset filters: buttons for the whole game or one quarter

import { svgEl, drawCourtLines, toSvgY, pointerToSvg } from "./court.js";
import {
  clock, clockEnd, minutesSeconds, periods, marginPoints, marginAt, scoreDuring,
  intersect, totalLength, stintsOf, inIntervals, emptyLine, addEvent, isShot, isMade, bestRun, REGULATION,
} from "./gametime.js";
import { loadSeason, loadEvents, teamList, gamesFor, TEAMS } from "./data.js";

// Layout of the game chart, in SVG units (it scales to the page width).
const WIDTH = 940;
const LABEL = 120; // space on the left for player names
const RIGHT = 14;
const PLOT = WIDTH - LABEL - RIGHT; // width of the time axis
const MARGIN_HEIGHT = 150; // height of the score-margin chart
const ROW = 14; // height of one player's row
const HEAD = 22; // space for a team's name above its rows
const ROWS_PER_TEAM = 13;
const EDGE = 8; // a press this close to a selection edge grabs the edge
const SNAP = 8; // an edge this close to a quarter line snaps onto it

const params = new URLSearchParams(window.location.search);
const state = {
  mode: params.get("mode") === "preset" ? "preset" : "drag",
  team: params.get("team") || "GSW",
  gameId: params.get("game"),
  window: null, // the selected stretch { start, end } in tenths of a second, or null for the whole game
  hoverPid: null, // player highlighted from the chart or the box score
  hoverT: null, // time under the mouse on the chart
  shotSide: 0, // shot chart: 0 = our team, 1 = opponent
  sort: "min", // box score column to sort by (see COLUMNS)
};
if (params.get("to")) state.window = { start: Number(params.get("from")), end: Number(params.get("to")) };

let season = null; // all files, loaded once
let game = null; // everything worked out for the chosen game (see loadGame)
const chart = document.getElementById("game-chart");
const layers = {};

async function start() {
  season = await loadSeason();
  document.body.classList.add(`mode-${state.mode}`);
  document.getElementById("season").textContent = season.season;

  const teamSelect = document.getElementById("team");
  for (const team of teamList(season.rotations)) {
    teamSelect.add(new Option(team, team, false, team === state.team));
  }
  teamSelect.addEventListener("change", () => {
    state.team = teamSelect.value;
    state.gameId = null;
    state.window = null;
    loadGame();
  });
  document.getElementById("game").addEventListener("change", (e) => {
    state.gameId = e.target.value;
    state.window = null;
    loadGame();
  });
  for (const button of document.querySelectorAll("#shot-side button")) {
    button.addEventListener("click", () => {
      state.shotSide = Number(button.dataset.side);
      render();
    });
  }
  if (state.mode === "drag") listenForDragging();
  listenForHover();
  await loadGame();
}

async function loadGame() {
  const games = gamesFor(season, state.team);
  const gameSelect = document.getElementById("game");
  gameSelect.replaceChildren(...games.map((g) => new Option(
    `${g.date} ${g.home ? "vs" : "at"} ${g.opponent} (${g.ourScore > g.theirScore ? "W" : "L"} ${g.ourScore}-${g.theirScore})`, g.id)));
  const info = games.find((g) => g.id === state.gameId) || games[0];
  state.gameId = info.id;
  gameSelect.value = info.id;

  const points = marginPoints(season.flow.games[info.id], state.team);
  const stints = stintsOf(season.rotations.games[info.id], season.rotations.stintFields);
  let lastOut = 0;
  for (const map of Object.values(stints)) for (const list of map.values()) for (const [, out] of list) lastOut = Math.max(lastOut, out);
  const end = Math.max(REGULATION, points[points.length - 1][0], lastOut);

  // Each team's rows: its players, most minutes first.
  const sides = [state.team, info.opponent].map((team) => {
    const map = stints[team] || new Map();
    const ids = [...map.keys()].sort((a, b) => totalLength(map.get(b)) - totalLength(map.get(a))).slice(0, ROWS_PER_TEAM);
    return { team, map, ids };
  });

  const eventsFile = await loadEvents(state.team);
  game = {
    info,
    points,
    end,
    sides,
    events: eventsFile?.games?.[info.id]?.e || null,
    names: { ...(eventsFile?.names || {}), ...season.rotations.names },
    biggestLead: Math.max(10, ...points.map(([, m]) => Math.abs(m))),
    best: bestRun(points, 1), // our team's biggest run (for the preset buttons)
    worst: bestRun(points, -1), // the opponent's biggest run
  };
  buildPresetButtons();
  buildChart();
  render();
}

const xOf = (t) => LABEL + (t / game.end) * PLOT;
const tOf = (x) => Math.max(0, Math.min(game.end, ((x - LABEL) / PLOT) * game.end));
const name = (pid) => game.names[pid] || String(pid);
// "Stephen Curry" -> "S. Curry"
const shortName = (pid) => {
  const [first, ...rest] = name(pid).split(" ");
  return rest.length ? `${first[0]}. ${rest.join(" ")}` : first;
};

function buildChart() {
  let y = MARGIN_HEIGHT + 18;
  for (const side of game.sides) {
    side.top = y + HEAD;
    y = side.top + side.ids.length * ROW + 10;
  }
  const height = y;
  chart.setAttribute("viewBox", `0 0 ${WIDTH} ${height}`);
  chart.replaceChildren();
  game.height = height;
  game.rowGroups = new Map();

  drawMargin(svgEl("g", {}, chart));

  game.sides.forEach((side, sideIndex) => {
    svgEl("text", { x: 4, y: side.top - 7, class: "team-label" }, chart).textContent = side.team;
    side.ids.forEach((pid, i) => {
      const rowTop = side.top + i * ROW;
      const g = svgEl("g", {}, chart);
      game.rowGroups.set(pid, g);
      svgEl("text", { x: LABEL - 8, y: rowTop + ROW - 4, class: "row-label", "text-anchor": "end" }, g).textContent = shortName(pid);
      svgEl("line", { x1: LABEL, x2: WIDTH - RIGHT, y1: rowTop + ROW / 2, y2: rowTop + ROW / 2, class: "row-rule" }, g);
      for (const [inAt, outAt] of side.map.get(pid)) {
        svgEl("rect", {
          x: xOf(inAt), y: rowTop + 2, width: Math.max(1, xOf(outAt) - xOf(inAt)), height: ROW - 4, rx: 2,
          class: sideIndex === 0 ? "stint" : "stint opponent",
        }, g);
      }
    });
  });

  for (const p of periods(game.end).slice(1)) {
    svgEl("line", { x1: xOf(p.start), x2: xOf(p.start), y1: 0, y2: height, class: "quarter-line" }, chart);
  }
  layers.overlay = svgEl("g", { "pointer-events": "none" }, chart);
}

function drawMargin(g) {
  const y = (m) => MARGIN_HEIGHT / 2 - (m / game.biggestLead) * (MARGIN_HEIGHT / 2 - 8);
  let line = `M ${xOf(0)} ${y(0)}`;
  for (const [t, m] of game.points.slice(1)) line += ` H ${xOf(t)} V ${y(m)}`;
  line += ` H ${xOf(game.end)}`;
  const area = `${line} V ${y(0)} H ${xOf(0)} Z`;

  const defs = svgEl("defs", {}, g);
  svgEl("rect", { x: LABEL, y: 0, width: PLOT, height: y(0) }, svgEl("clipPath", { id: "above" }, defs));
  svgEl("rect", { x: LABEL, y: y(0), width: PLOT, height: MARGIN_HEIGHT }, svgEl("clipPath", { id: "below" }, defs));
  svgEl("path", { d: area, class: "lead-area", "clip-path": "url(#above)" }, g);
  svgEl("path", { d: area, class: "trail-area", "clip-path": "url(#below)" }, g);
  svgEl("line", { x1: LABEL, x2: WIDTH - RIGHT, y1: y(0), y2: y(0), class: "axis" }, g);
  svgEl("path", { d: line, class: "margin-line" }, g);
  svgEl("text", { x: LABEL - 8, y: 14, class: "row-label", "text-anchor": "end" }, g).textContent = `${state.team} ahead`;
  svgEl("text", { x: LABEL - 8, y: MARGIN_HEIGHT - 4, class: "row-label", "text-anchor": "end" }, g).textContent = `${game.info.opponent} ahead`;
  for (const p of periods(game.end)) {
    const mid = (xOf(p.start) + xOf(Math.min(p.end, game.end))) / 2;
    svgEl("text", { x: mid, y: MARGIN_HEIGHT + 12, class: "tick", "text-anchor": "middle" }, g).textContent = p.label;
  }
}

let presetButtons = [];

function presetChoices() {
  const choices = [{ label: "Whole game", window: null }];
  for (const p of periods(game.end)) choices.push({ label: p.label, window: { start: p.start, end: Math.min(p.end, game.end) } });
  choices.push({ label: "Last 5:00", window: { start: game.end - 3000, end: game.end } });
  const { best, worst } = game;
  if (best.points >= 6) choices.push({ label: `Best run +${best.points}`, window: { start: best.start, end: best.end }, tone: "hot" });
  if (worst.points >= 6) choices.push({ label: `Worst run −${worst.points}`, window: { start: worst.start, end: worst.end }, tone: "cold" });
  return choices;
}

function buildPresetButtons() {
  presetButtons = presetChoices().map((choice) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = choice.label;
    if (choice.tone) button.className = choice.tone;
    button.addEventListener("click", () => {
      state.window = choice.window;
      render();
    });
    return { button, window: choice.window };
  });
  document.getElementById("periods").replaceChildren(...presetButtons.map((p) => p.button));
}

function sameWindow(a, b) {
  if (a === null || b === null) return a === b;
  return Math.abs(a.start - b.start) < 1 && Math.abs(a.end - b.end) < 1;
}

// ---------------------------------------------------------------- dragging (direct manipulation)
let drag = null;

function snap(t) {
  for (const p of periods(game.end)) {
    for (const edge of [p.start, Math.min(p.end, game.end)]) {
      if (Math.abs(xOf(t) - xOf(edge)) <= SNAP) return edge;
    }
  }
  return t;
}

function rowAt(y) {
  for (const side of game.sides) {
    const i = Math.floor((y - side.top) / ROW);
    if (y >= side.top && i >= 0 && i < side.ids.length) return { side, pid: side.ids[i] };
  }
  return null;
}

function listenForDragging() {
  chart.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !game) return;
    const [x, y] = pointerToSvg(chart, event);
    if (x < LABEL - 4) return;
    const t = tOf(x);
    let kind = "new";
    const w = state.window;
    if (w) {
      if (Math.abs(x - xOf(w.start)) <= EDGE) kind = "left"; // grab the left edge
      else if (Math.abs(x - xOf(w.end)) <= EDGE) kind = "right"; // grab the right edge
      else if (t > w.start && t < w.end) kind = "move"; // grab the middle
    }
    drag = { kind, startX: x, startY: y, startT: t, original: w, moved: false };
    chart.setPointerCapture(event.pointerId);
  });

  chart.addEventListener("pointermove", (event) => {
    if (!drag) return;
    const [x] = pointerToSvg(chart, event);
    if (Math.abs(x - drag.startX) > 3) drag.moved = true;
    if (!drag.moved) return;
    const t = tOf(x);
    const shortest = 100; // a selection is at least 10 seconds long
    const w = drag.original;
    if (drag.kind === "new") {
      const start = snap(Math.min(drag.startT, t));
      const end = snap(Math.max(drag.startT, t));
      state.window = { start, end: Math.max(end, start + shortest) };
    } else if (drag.kind === "left") {
      state.window = { start: snap(Math.min(t, w.end - shortest)), end: w.end };
    } else if (drag.kind === "right") {
      state.window = { start: w.start, end: snap(Math.max(t, w.start + shortest)) };
    } else {
      const length = w.end - w.start;
      let start = Math.max(0, Math.min(game.end - length, w.start + (t - drag.startT)));
      if (snap(start) !== start) start = snap(start);
      else if (snap(start + length) !== start + length) start = snap(start + length) - length;
      state.window = { start, end: start + length };
    }
    render();
  });

  chart.addEventListener("pointerup", () => {
    if (drag && !drag.moved) {
      const hit = rowAt(drag.startY);
      const stint = hit && hit.side.map.get(hit.pid).find(([a, b]) => drag.startT >= a && drag.startT <= b);
      if (stint) state.window = { start: stint[0], end: stint[1] };
      else if (drag.kind === "new") state.window = null;
      render();
    }
    drag = null;
  });
}

function listenForHover() {
  chart.addEventListener("pointermove", (event) => {
    if (!game || drag) return;
    const [x, y] = pointerToSvg(chart, event);
    state.hoverT = x >= LABEL ? tOf(x) : null;
    const hit = rowAt(y);
    state.hoverPid = hit ? hit.pid : null;
    renderHover();
  });
  chart.addEventListener("pointerleave", () => {
    if (drag) return;
    state.hoverT = null;
    state.hoverPid = null;
    renderHover();
  });
}

function computeStretch() {
  const start = state.window ? state.window.start : 0;
  const end = state.window ? state.window.end : game.end;
  const span = [[start === 0 ? -1 : start, end]];
  const score = scoreDuring(game.points, span);

  const sides = game.sides.map((side, sideIndex) => {
    const rows = new Map();
    const rowFor = (pid) => {
      if (!rows.has(pid)) rows.set(pid, { pid, minutes: 0, plusMinus: 0, line: emptyLine(), onFloor: [] });
      return rows.get(pid);
    };
    for (const [pid, stints] of side.map) {
      const onFloor = intersect(stints, [[start, end]]);
      if (!onFloor.length) continue;
      const row = rowFor(pid);
      row.onFloor = onFloor;
      row.minutes = totalLength(onFloor) / 600;
      const s = scoreDuring(game.points, onFloor);
      row.plusMinus = (s.us - s.them) * (sideIndex === 0 ? 1 : -1);
    }
    const teamLine = emptyLine();
    const shots = [];
    for (const e of game.events || []) {
      const [t, eventSide, pid, code] = e;
      if (eventSide !== sideIndex || !inIntervals(span, t)) continue;
      if (pid) addEvent(rowFor(pid).line, code);
      addEvent(teamLine, code);
      if (isShot(code)) shots.push(e);
    }
    return { team: side.team, rows: [...rows.values()].sort((a, b) => b.minutes - a.minutes), teamLine, shots };
  });

  return { start, end, score, sides, marginBefore: marginAt(game.points, start), marginAfter: marginAt(game.points, end) };
}

let lastStretch = null;

function render() {
  if (!game) return;
  const stretch = computeStretch();
  lastStretch = stretch;
  renderOverlay();
  renderReadout(stretch);
  renderBox(stretch);
  renderShots(stretch);
  renderPresetButtons();
  saveToAddress();
}

function renderHover() {
  renderOverlay();
  for (const tr of document.querySelectorAll("#box tbody tr")) {
    tr.classList.toggle("on", Number(tr.dataset.pid) === state.hoverPid);
  }
  if (lastStretch) renderShots(lastStretch);
}

function renderOverlay() {
  const g = layers.overlay;
  g.replaceChildren();
  const w = state.window;
  if (w) {
    const left = xOf(w.start);
    const right = xOf(w.end);
    svgEl("rect", { x: LABEL, y: 0, width: left - LABEL, height: game.height, class: "dim" }, g);
    svgEl("rect", { x: right, y: 0, width: WIDTH - RIGHT - right, height: game.height, class: "dim" }, g);
    svgEl("rect", { x: left, y: 0, width: right - left, height: game.height, class: "window-tint" }, g); // tint inside the selection
    svgEl("line", { x1: left, x2: left, y1: 0, y2: game.height, class: "edge" }, g);
    svgEl("line", { x1: right, x2: right, y1: 0, y2: game.height, class: "edge" }, g);
    if (state.mode === "drag") {
      svgEl("rect", { x: left - 3, y: MARGIN_HEIGHT / 2 - 14, width: 6, height: 28, rx: 3, class: "handle" }, g);
      svgEl("rect", { x: right - 3, y: MARGIN_HEIGHT / 2 - 14, width: 6, height: 28, rx: 3, class: "handle" }, g);
    }
  }
  if (state.hoverT !== null && !drag) {
    const x = xOf(state.hoverT);
    svgEl("line", { x1: x, x2: x, y1: 0, y2: game.height, class: "hover-line" }, g);
    const m = marginAt(game.points, state.hoverT);
    svgEl("text", { x: Math.min(WIDTH - RIGHT - 90, x + 5), y: 12, class: "hover-text" }, g)
      .textContent = `${clock(state.hoverT)} · ${describeMargin(m)}`;
  }
  for (const [pid, row] of game.rowGroups) {
    row.setAttribute("opacity", state.hoverPid === null || state.hoverPid === pid ? 1 : 0.35);
  }
  if (state.mode === "drag" && state.hoverT !== null) {
    const x = xOf(state.hoverT);
    let cursor = "crosshair";
    if (w && (Math.abs(x - xOf(w.start)) <= EDGE || Math.abs(x - xOf(w.end)) <= EDGE)) cursor = "ew-resize";
    else if (w && state.hoverT > w.start && state.hoverT < w.end) cursor = "grab";
    chart.style.cursor = cursor;
  }
}

function describeMargin(m) {
  if (m === 0) return "tied";
  return m > 0 ? `${state.team} up ${m}` : `${state.team} down ${-m}`;
}

function renderReadout({ start, end, score, marginBefore, marginAfter }) {
  const diff = score.us - score.them;
  const label = state.window ? `${clock(start)} to ${clockEnd(end)}` : "Whole game";
  document.getElementById("readout").innerHTML = `
    <b>${label}</b>
    <span>${minutesSeconds(end - start)} of game time</span>
    <span>${state.team} <b>${score.us}</b>, ${game.info.opponent} <b>${score.them}</b>
      <em class="${diff > 0 ? "hot" : diff < 0 ? "cold" : ""}">${diff === 0 ? "even" : (diff > 0 ? "+" : "") + diff}</em></span>
    ${state.window ? `<span>${state.team} went from ${describeMargin(marginBefore).replace(state.team + " ", "")} to ${describeMargin(marginAfter).replace(state.team + " ", "")}</span>` : ""}`;
}

const COLUMNS = [
  { key: "min", label: "MIN", text: (r) => minutesSeconds(r.minutes * 600), value: (r) => r.minutes },
  { key: "pm", label: "+/-", text: (r) => (r.plusMinus > 0 ? "+" : "") + r.plusMinus, value: (r) => r.plusMinus },
  { key: "pts", label: "PTS", text: (r) => r.line.pts, value: (r) => r.line.pts },
  { key: "fg", label: "FG", text: (r) => `${r.line.fgm}-${r.line.fga}`, value: (r) => r.line.fgm },
  { key: "fg3", label: "3P", text: (r) => `${r.line.fg3m}-${r.line.fg3a}`, value: (r) => r.line.fg3m },
  { key: "ft", label: "FT", text: (r) => `${r.line.ftm}-${r.line.fta}`, value: (r) => r.line.ftm },
  { key: "reb", label: "REB", text: (r) => r.line.reb, value: (r) => r.line.reb },
  { key: "ast", label: "AST", text: (r) => r.line.ast, value: (r) => r.line.ast },
  { key: "stl", label: "STL", text: (r) => r.line.stl, value: (r) => r.line.stl },
  { key: "blk", label: "BLK", text: (r) => r.line.blk, value: (r) => r.line.blk },
  { key: "tov", label: "TOV", text: (r) => r.line.tov, value: (r) => r.line.tov },
];

function renderBox(stretch) {
  const box = document.getElementById("box");
  box.replaceChildren();
  const columns = game.events ? COLUMNS : COLUMNS.slice(0, 2); // without events: minutes and +/- only
  const sortBy = columns.find((c) => c.key === state.sort) || columns[0];
  document.getElementById("no-events").hidden = Boolean(game.events);

  stretch.sides.forEach((side, sideIndex) => {
    const wrap = document.createElement("div");
    wrap.className = "box-table";
    wrap.style.setProperty("--team", TEAMS[side.team]?.color || "var(--ink)");
    const table = document.createElement("table");
    wrap.appendChild(table);

    const head = table.createTHead().insertRow();
    const teamHeading = document.createElement("th");
    teamHeading.textContent = TEAMS[side.team]?.name || side.team;
    head.appendChild(teamHeading);
    for (const column of columns) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = column === sortBy ? "sort on" : "sort";
      button.textContent = column.label;
      button.addEventListener("click", () => {
        state.sort = column.key;
        render();
      });
      const th = document.createElement("th");
      th.appendChild(button);
      head.appendChild(th);
    }

    const rows = side.rows
      .filter((r) => r.minutes > 0 || r.line.fga || r.line.fta || r.line.reb || r.line.tov)
      .sort((a, b) => sortBy.value(b) - sortBy.value(a) || b.minutes - a.minutes);
    const body = table.createTBody();
    for (const r of rows) {
      const tr = body.insertRow();
      tr.dataset.pid = r.pid;
      if (state.hoverPid === r.pid) tr.className = "on";
      const nameCell = tr.insertCell();
      if (state.mode === "drag" && r.onFloor.length) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "name";
        button.title = "Select his minutes in this stretch";
        button.textContent = name(r.pid);
        button.addEventListener("click", () => {
          state.window = { start: r.onFloor[0][0], end: r.onFloor[r.onFloor.length - 1][1] };
          render();
        });
        nameCell.appendChild(button);
      } else {
        nameCell.textContent = name(r.pid);
      }
      for (const column of columns) {
        const td = tr.insertCell();
        td.textContent = column.text(r);
        if (column.key === "pm") td.className = r.plusMinus > 0 ? "hot" : r.plusMinus < 0 ? "cold" : "";
      }
      tr.addEventListener("mouseenter", () => { state.hoverPid = r.pid; renderHover(); });
      tr.addEventListener("mouseleave", () => { state.hoverPid = null; renderHover(); });
    }

    if (game.events) {
      const t = side.teamLine;
      const total = body.insertRow();
      total.className = "total";
      const cells = ["Team", "", "", t.pts, `${t.fgm}-${t.fga}`, `${t.fg3m}-${t.fg3a}`, `${t.ftm}-${t.fta}`, t.reb, t.ast, t.stl, t.blk, t.tov];
      for (const c of cells) total.insertCell().textContent = c;
    }
    box.appendChild(wrap);

    if (sideIndex === 0 && rows.length === 0) {
      const note = document.createElement("p");
      note.className = "note";
      note.textContent = "Nobody played in this stretch.";
      box.appendChild(note);
    }
  });
}

function renderShots(stretch) {
  const svg = document.getElementById("shot-chart");
  svg.replaceChildren();
  document.getElementById("shot-panel").hidden = !game.events;
  if (!game.events) return;
  for (const button of document.querySelectorAll("#shot-side button")) {
    button.textContent = Number(button.dataset.side) === 0 ? state.team : game.info.opponent;
    button.classList.toggle("on", Number(button.dataset.side) === state.shotSide);
  }
  svg.setAttribute("viewBox", "-255 -5 510 400");
  drawCourtLines(svg);
  const side = stretch.sides[state.shotSide];
  for (const [t, , pid, code, x, y] of side.shots) {
    if (y > 400) continue; // a heave from the other half of the court
    const made = isMade(code);
    const dot = svgEl("circle", {
      cx: x, cy: toSvgY(y), r: made ? 7 : 6, class: made ? "made" : "missed",
      opacity: state.hoverPid && state.hoverPid !== pid ? 0.15 : 1,
    }, svg);
    svgEl("title", {}, dot).textContent = `${name(pid)}: ${made ? "made" : "missed"} ${code >= 2 ? "3" : "2"}, ${clock(t)}`;
  }
  const l = side.teamLine;
  const pct = (m, a) => (a ? `${Math.round((100 * m) / a)}%` : "–");
  document.getElementById("shot-caption").textContent =
    `FG ${l.fgm}/${l.fga} (${pct(l.fgm, l.fga)}), 3P ${l.fg3m}/${l.fg3a} (${pct(l.fg3m, l.fg3a)})`;
}

function renderPresetButtons() {
  for (const preset of presetButtons) preset.button.classList.toggle("on", sameWindow(preset.window, state.window));
}

function saveToAddress() {
  const q = new URLSearchParams({ team: state.team, game: state.gameId });
  if (state.mode === "preset") q.set("mode", "preset");
  if (state.window) {
    q.set("from", Math.round(state.window.start));
    q.set("to", Math.round(state.window.end));
  }
  window.history.replaceState(null, "", `${window.location.pathname}?${q}`);
}

start().catch((error) => {
  document.getElementById("readout").textContent = `Could not start: ${error.message}. See README.md for how to run the page.`;
});
