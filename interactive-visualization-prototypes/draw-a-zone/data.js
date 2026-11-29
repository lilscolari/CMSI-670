// data.js: loads the shot file and reshapes it for the page.
// A "cells" list holds [cellIndex, attempts, makes, threesMade] for each cell where shots happened.

import { cellCenter, toSvgY, zoneOf } from "./court.js";

// Put a cells list into a flat array with 3 numbers per cell: [attempts, makes, threes made].
function toFlat(cellsList, cellCount, into = new Float64Array(cellCount * 3)) {
  for (const [c, fga, fgm, fg3m] of cellsList) {
    into[c * 3] += fga;
    into[c * 3 + 1] += fgm;
    into[c * 3 + 2] += fg3m;
  }
  return into;
}

export async function loadShots(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load ${url}`);
  const file = await response.json();
  const grid = file.grid;
  const cellCount = grid.cols * grid.rows;

  // One record per cell: where it is (court and SVG coordinates) and which preset zone it is in.
  const cells = [];
  for (let index = 0; index < cellCount; index++) {
    const { x, y } = cellCenter(index, grid);
    cells.push({ index, x, y, svgX: x, svgY: toSvgY(y), zone: zoneOf(x, y) });
  }

  // Combine each player's entries (one per team) into one player.
  const byId = new Map();
  for (const entry of file.players) {
    let player = byId.get(entry.id);
    if (!player) {
      player = { id: entry.id, name: entry.name, teams: [], fga: 0, cells: new Float64Array(cellCount * 3) };
      byId.set(entry.id, player);
    }
    player.teams.push(entry.team);
    player.fga += entry.fga;
    toFlat(entry.cells, cellCount, player.cells);
  }
  const players = [...byId.values()].map((p) => ({ ...p, team: p.teams.join("/") }));

  return {
    season: file.season,
    grid,
    cells,
    league: toFlat(file.league.cells, cellCount),
    leagueFga: file.league.fga,
    players,
  };
}

// Add up attempts, makes and threes made over a set of cell indexes.
export function totalsIn(flat, cellIndexes) {
  let fga = 0;
  let fgm = 0;
  let fg3m = 0;
  for (const c of cellIndexes) {
    fga += flat[c * 3];
    fgm += flat[c * 3 + 1];
    fg3m += flat[c * 3 + 2];
  }
  return { fga, fgm, fg3m };
}

// Points per shot: a made two is 2 points, a made three is 3, so points = 2 * makes + threes made.
export function pointsPerShot({ fga, fgm, fg3m }) {
  return fga ? (2 * fgm + fg3m) / fga : 0;
}
