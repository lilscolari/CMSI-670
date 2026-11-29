// gametime.js: game clocks, score margins, who was on the floor, and box-score lines.
//
// Time is measured in tenths of a second from tip-off, the unit NBA.com's feeds use.

export const QUARTER = 7200;
export const REGULATION = 4 * QUARTER;
export const OVERTIME = 3000;

// 4230 tenths -> "Q1 4:57" (the time left on the game clock in that period).
export function clock(t) {
  if (t < REGULATION) {
    const q = Math.min(4, Math.floor(t / QUARTER) + 1);
    return `Q${q} ${minutesSeconds(q * QUARTER - t)}`;
  }
  const ot = Math.floor((t - REGULATION) / OVERTIME) + 1;
  return `${ot > 1 ? "OT" + ot : "OT"} ${minutesSeconds(REGULATION + ot * OVERTIME - t)}`;
}

// The end of a stretch: the last moment of a period reads "Q2 0:00", not "Q3 12:00".
export function clockEnd(t) {
  if (t > 0 && t <= REGULATION && t % QUARTER === 0) return `Q${t / QUARTER} 0:00`;
  if (t > REGULATION && (t - REGULATION) % OVERTIME === 0) {
    const ot = (t - REGULATION) / OVERTIME;
    return `${ot > 1 ? "OT" + ot : "OT"} 0:00`;
  }
  return clock(t);
}

export function minutesSeconds(tenths) {
  const total = Math.max(0, Math.round(tenths / 10));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

// The periods of a game that ended at `end`: [{ label: "Q1", start: 0, end: 7200 }, ...].
export function periods(end) {
  const list = [1, 2, 3, 4].map((q) => ({ label: `Q${q}`, start: (q - 1) * QUARTER, end: q * QUARTER }));
  for (let k = 0; REGULATION + k * OVERTIME < end - 1; k++) {
    list.push({ label: k ? `OT${k + 1}` : "OT", start: REGULATION + k * OVERTIME, end: REGULATION + (k + 1) * OVERTIME });
  }
  return list;
}

export function marginPoints(flowGame, team) {
  const sign = flowGame.home === team ? 1 : -1;
  const points = [[0, 0]];
  for (let k = 0; k < flowGame.m.length; k += 2) points.push([flowGame.m[k], sign * flowGame.m[k + 1]]);
  return points;
}

// The margin right after time t.
export function marginAt(points, t) {
  let margin = 0;
  for (const [time, m] of points) {
    if (time > t) break;
    margin = m;
  }
  return margin;
}

// Points each side scored during a set of time intervals.
export function scoreDuring(points, intervals) {
  let us = 0;
  let them = 0;
  for (let i = 1; i < points.length; i++) {
    const [t, margin] = points[i];
    if (!inIntervals(intervals, t)) continue;
    const change = margin - points[i - 1][1];
    if (change > 0) us += change;
    else them -= change;
  }
  return { us, them };
}

// Returns { points, start, end }: "outscored them by `points`" between start and end.
export function bestRun(points, sign, span = 3000) {
  let best = { points: 0, start: 0, end: 0 };
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length && points[j][0] - points[i][0] <= span; j++) {
      const swing = sign * (points[j][1] - points[i][1]);
      if (swing > best.points) best = { points: swing, start: points[i][0], end: points[j][0] };
    }
  }
  return best;
}

// An interval is [start, end]. A list of intervals is kept sorted and non-overlapping.
export function inIntervals(intervals, t) {
  for (const [start, end] of intervals) if (t > start && t <= end) return true;
  return false;
}

// The overlap of two interval lists: when both are true at once.
export function intersect(a, b) {
  const out = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    const start = Math.max(a[i][0], b[j][0]);
    const end = Math.min(a[i][1], b[j][1]);
    if (end > start) out.push([start, end]);
    if (a[i][1] < b[j][1]) i++;
    else j++;
  }
  return out;
}

export function totalLength(intervals) {
  return intervals.reduce((sum, [start, end]) => sum + end - start, 0);
}

// Each rotation row is [playerId, in, out, points, plusMinus] (the order is in stintFields).
export function stintsOf(rotationGame, stintFields) {
  const inAt = stintFields.indexOf("in") + 1;
  const outAt = stintFields.indexOf("out") + 1;
  const result = {};
  for (const [team, rows] of Object.entries(rotationGame.teams)) {
    const byPlayer = new Map();
    for (const row of rows) {
      const id = row[0];
      if (!byPlayer.has(id)) byPlayer.set(id, []);
      byPlayer.get(id).push([row[inAt], row[outAt]]);
    }
    for (const list of byPlayer.values()) list.sort((x, y) => x[0] - y[0]);
    result[team] = byPlayer;
  }
  return result;
}

// Each event in an events file is [time, side, playerId, code, (x, y for shots)].
// side is 0 for the file's team and 1 for the opponent. The codes:
export const CODES = {
  TWO_MADE: 0, TWO_MISSED: 1, THREE_MADE: 2, THREE_MISSED: 3, FT_MADE: 4, FT_MISSED: 5,
  OFF_REBOUND: 6, DEF_REBOUND: 7, ASSIST: 8, TURNOVER: 9, STEAL: 10, BLOCK: 11, FOUL: 12,
};
export const isShot = (code) => code <= 3;
export const isMade = (code) => code === CODES.TWO_MADE || code === CODES.THREE_MADE;

export function emptyLine() {
  return { pts: 0, fgm: 0, fga: 0, fg3m: 0, fg3a: 0, ftm: 0, fta: 0, reb: 0, ast: 0, stl: 0, blk: 0, tov: 0 };
}

// Add one event to a box-score line.
export function addEvent(line, code) {
  switch (code) {
    case CODES.TWO_MADE: line.fga++; line.fgm++; line.pts += 2; break;
    case CODES.TWO_MISSED: line.fga++; break;
    case CODES.THREE_MADE: line.fga++; line.fgm++; line.fg3a++; line.fg3m++; line.pts += 3; break;
    case CODES.THREE_MISSED: line.fga++; line.fg3a++; break;
    case CODES.FT_MADE: line.fta++; line.ftm++; line.pts += 1; break;
    case CODES.FT_MISSED: line.fta++; break;
    case CODES.OFF_REBOUND: case CODES.DEF_REBOUND: line.reb++; break;
    case CODES.ASSIST: line.ast++; break;
    case CODES.TURNOVER: line.tov++; break;
    case CODES.STEAL: line.stl++; break;
    case CODES.BLOCK: line.blk++; break;
    default: // fouls are not shown
  }
}
