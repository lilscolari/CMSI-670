// court.js: drawing the half court (a smaller copy of draw-a-zone/court.js, so each prototype stands alone).

const SVG_NS = "http://www.w3.org/2000/svg";

export function toSvgY(y) {
  return 342.5 - y;
}

// Example: svgEl("circle", { cx: 0, cy: 10, r: 5 }, someGroup)
export function svgEl(tag, attrs = {}, parent = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  if (parent) parent.appendChild(node);
  return node;
}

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

export function pointerToSvg(svg, event) {
  const p = svg.createSVGPoint();
  p.x = event.clientX;
  p.y = event.clientY;
  const q = p.matrixTransform(svg.getScreenCTM().inverse());
  return [q.x, q.y];
}
