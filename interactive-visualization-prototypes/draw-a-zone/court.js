// court.js: everything about the half court itself.

const SVG_NS = "http://www.w3.org/2000/svg";

// 342.5 is height from top to basket. Subtracting converts NBA.com y to SVG y: the top becomes 0 and y grows downward.
export function toSvgY(y) {
  return 342.5 - y;
}

// Create an SVG element, set its attributes and (optionally) add it to a parent.
export function svgEl(tag, attrs = {}, parent = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  if (parent) parent.appendChild(node);
  return node;
}

// Draw the court lines (sideline, paint, free-throw circle, restricted area, three-point line, rim).
export function drawCourtLines(parent) {
  const g = svgEl("g", { class: "court-lines" }, parent);
  svgEl("path", { d: "M -250 0 L -250 390 L 250 390 L 250 0" }, g); // sidelines and baseline
  svgEl("rect", { x: -80, y: toSvgY(142.5), width: 160, height: 190 }, g); // the paint
  svgEl("path", { d: `M -60 ${toSvgY(142.5)} A 60 60 0 0 1 60 ${toSvgY(142.5)}` }, g); // free-throw circle
  svgEl("path", { d: `M -40 ${toSvgY(0)} A 40 40 0 0 1 40 ${toSvgY(0)}` }, g); // restricted area
  // three-point line: straight in the corners, then an arc 23.75 ft from the hoop
  svgEl("path", { d: `M -220 390 L -220 ${toSvgY(89.5)} A 237.5 237.5 0 0 1 220 ${toSvgY(89.5)} L 220 390` }, g);
  svgEl("line", { x1: -30, x2: 30, y1: toSvgY(-7.5), y2: toSvgY(-7.5) }, g); // backboard
  svgEl("circle", { cx: 0, cy: toSvgY(0), r: 7.5 }, g); // rim
  return g;
}

// The shot files group shots into a grid of 3-foot squares ("cells").
// Cell index = row * cols + col, with row 0 along the baseline and col 0 on the left.
// Returns the center of a cell in court coordinates.
export function cellCenter(index, grid) {
  const col = index % grid.cols;
  const row = Math.floor(index / grid.cols);
  return {
    x: -(grid.cell * grid.cols) / 2 + col * grid.cell + grid.cell / 2,
    y: -47.5 + row * grid.cell + grid.cell / 2,
  };
}

// The fixed zones of a standard shot chart. Used by the preset-filter version.
// Each cell is assigned to one zone by where its center falls.
export const PRESET_ZONES = [
  { key: "rim", label: "Restricted area" },
  { key: "paint", label: "In the paint (outside the restricted area)" },
  { key: "mid", label: "Mid-range" },
  { key: "left-corner", label: "Left corner 3" },
  { key: "right-corner", label: "Right corner 3" },
  { key: "above-break", label: "Above the break 3" },
];

export function zoneOf(x, y) {
  const distance = Math.hypot(x, y); // distance from the hoop
  if (distance <= 40) return "rim"; // within 4 ft
  if (Math.abs(x) >= 220 && y <= 89.5) return x < 0 ? "left-corner" : "right-corner";
  if (distance >= 237.5) return "above-break"; // beyond the arc
  if (Math.abs(x) < 80 && y < 142.5) return "paint"; // inside the lane
  return "mid";
}

// Convert a mouse or touch position on the page into SVG drawing coordinates,
// so a click lands on the right spot however big the drawing is on screen.
export function pointerToSvg(svg, event) {
  const p = svg.createSVGPoint();
  p.x = event.clientX;
  p.y = event.clientY;
  const q = p.matrixTransform(svg.getScreenCTM().inverse());
  return [q.x, q.y];
}

// Is point [x, y] inside the polygon (a list of [x, y] points)?
// Ray casting: count how many edges a ray going right from the point crosses.
// An odd number of crossings means the point is inside.
export function pointInPolygon([x, y], polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    const crosses = (yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}
