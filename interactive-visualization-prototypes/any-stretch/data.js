// data.js: loads the game files.
//
//   data/flow-2025-26.json        every game's score margin over time (see gametime.js, marginPoints)
//   data/rotations-2025-26.json   when every player checked in and out, plus player names
//   data/events-2025-26-XXX.json  (optional, one per team) every shot, rebound, assist, steal, block
//                                 and turnover with its time.

const SEASON = "2025-26";

// Team nicknames and colors, for the box score headers.
export const TEAMS = {
  ATL: { name: "Hawks", color: "#C8102E" }, BOS: { name: "Celtics", color: "#007A33" },
  BKN: { name: "Nets", color: "#000000" }, CHA: { name: "Hornets", color: "#1D1160" },
  CHI: { name: "Bulls", color: "#CE1141" }, CLE: { name: "Cavaliers", color: "#860038" },
  DET: { name: "Pistons", color: "#C8102E" }, IND: { name: "Pacers", color: "#002D62" },
  MIA: { name: "Heat", color: "#98002E" }, MIL: { name: "Bucks", color: "#00471B" },
  NYK: { name: "Knicks", color: "#006BB6" }, ORL: { name: "Magic", color: "#0077C0" },
  PHI: { name: "76ers", color: "#006BB6" }, TOR: { name: "Raptors", color: "#CE1141" },
  WAS: { name: "Wizards", color: "#002B5C" }, DAL: { name: "Mavericks", color: "#00538C" },
  DEN: { name: "Nuggets", color: "#0E2240" }, GSW: { name: "Warriors", color: "#1D428A" },
  HOU: { name: "Rockets", color: "#CE1141" }, LAC: { name: "Clippers", color: "#C8102E" },
  LAL: { name: "Lakers", color: "#552583" }, MEM: { name: "Grizzlies", color: "#5D76A9" },
  MIN: { name: "Timberwolves", color: "#0C2340" }, NOP: { name: "Pelicans", color: "#0C2340" },
  OKC: { name: "Thunder", color: "#007AC1" }, PHX: { name: "Suns", color: "#1D1160" },
  POR: { name: "Trail Blazers", color: "#E03A3E" }, SAC: { name: "Kings", color: "#5A2D81" },
  SAS: { name: "Spurs", color: "#000000" }, UTA: { name: "Jazz", color: "#002B5C" },
};

async function getJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load ${url}`);
  return response.json();
}

export async function loadSeason() {
  const [flow, rotations] = await Promise.all([
    getJson(`data/flow-${SEASON}.json`),
    getJson(`data/rotations-${SEASON}.json`),
  ]);
  return { season: SEASON, flow, rotations };
}

// Events are optional: return null if this team's file is not there.
const eventCache = new Map();
export async function loadEvents(team) {
  if (!eventCache.has(team)) {
    eventCache.set(team, getJson(`data/events-${SEASON}-${team}.json`).catch(() => null));
  }
  return eventCache.get(team);
}

// Every team that appears in the rotation file, alphabetically.
export function teamList(rotations) {
  const teams = new Set();
  for (const game of Object.values(rotations.games)) for (const team of Object.keys(game.teams)) teams.add(team);
  return [...teams].sort();
}

// One team's games, newest first, with the opponent and final score from that team's side.
export function gamesFor(season, team) {
  const games = [];
  for (const [id, game] of Object.entries(season.rotations.games)) {
    if (!game.teams[team] || !season.flow.games[id]) continue;
    const home = game.home === team;
    games.push({
      id,
      date: game.date,
      home,
      opponent: home ? game.away : game.home,
      ourScore: home ? game.homePts : game.awayPts,
      theirScore: home ? game.awayPts : game.homePts,
    });
  }
  return games.sort((a, b) => b.date.localeCompare(a.date));
}
