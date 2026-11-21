// SPDX-License-Identifier: GPL-3.0-only

/* eslint-disable @stylistic/max-len -- Outlines read better on one line */

type Point = readonly [x: number, y: number, z: number];
type Plane = { normal: Point; distance: number; weights: Point };
type Corner = { position: Point; planes: number[] };

// The cut. Broad facets face the axes, corner facets the diagonals; the shaders expect one table, eight crown facets
// and eight pavilion facets, in this order.
const TABLE_HEIGHT = 0.56;
const GIRDLE_HEIGHT = -0.1;
const CULET_HEIGHT = -1.09;
const BROAD = { table: 0.6, girdle: 1 };
const CORNER = { table: 1.06 * Math.SQRT1_2, girdle: 1.6 * Math.SQRT1_2 };
const ROUNDING = 0.06;
const ROUNDING_STEPS = 3;

// The view that `src/lib/diamond/model.ts` builds its projection from
const CAMERA = { tilt: -0.1, distance: 6, scale: 0.95 };
const WIDTH_STEPS = 90;

// Where the drawing inside the crown facets has its top and bottom edges, see `sourceFacetPoint` in `scene.wgsl`
const DRAWING_TOP = 103.8;
const DRAWING_BOTTOM = 240.8;

const FRAME_COUNT = 1440;
const SWEEP_LEFT = [-118, 42, -282, 242];
const SWEEP_RIGHT = [320, -344, 192, -134];
// When a band of light sets off, turns back and returns, as shares of the loop
const SWEEP_TIMES = [
  [0.06, 0.29, 0.72], [0.02, 0.24, 0.5], [0, 0.21, 0.68], [0.03, 0.25, 0.6], [0.05, 0.22, 0.52], [0.01, 0.27, 0.64],
];

// From the middle of the gem to where a sparkle sits; the first one is the large sparkle
const SPARKLE_DIRECTIONS: Point[] = [
  [0.24, -0.09, 1], [0.95, 0.02, 0.42], [0.62, -0.6, -0.3], [0.28, 0.56, -0.58],
  [-0.42, 0.02, -0.95], [-0.62, -0.6, -0.3], [-0.58, 0.56, 0.28], [-0.42, 0.02, 0.95],
];
const SPARKLE_DEPTH = 0.985;
const CIRCLE_STEPS = 64;
const STAR_STEPS = 192;
const SMALL_STAR_STEPS = 64;

const EPSILON = 1e-6;

// The wallet's 3D emblem as the nine parts that `src/lib/diamond/model.ts` reads
export function buildGemModel() {
  const planes = buildPlanes();
  const vertices = buildVertices(planes);
  const parts = [
    vertices,
    [
      ...buildFan(0, CIRCLE_STEPS, () => 108.5),
      ...buildFan(1, STAR_STEPS, buildStar(113, 0.16, 0), buildStar(113, 0.2, 0.42)),
      ...buildFan(2, STAR_STEPS, buildStar(80, 0.1, 0), buildStar(80, 0.12, 0.34)),
    ],
    [
      ...buildFan(3, CIRCLE_STEPS, () => 256),
      ...buildFan(4, SMALL_STAR_STEPS, buildStar(53, 0.14, 0)),
    ],
    buildFrames(),
    planes.flatMap(({ normal, distance }) => [...normal, -distance]),
    SPARKLE_DIRECTIONS.flatMap((direction) => buildAnchor(planes, direction)),
    buildWidths(vertices),
    buildFacetProjection(planes),
    [CAMERA.tilt, CAMERA.distance, CAMERA.scale],
  ].map((part) => new Float32Array(part));

  return Buffer.concat([
    Buffer.from(new Uint32Array(parts.map(({ length }) => length)).buffer),
    ...parts.map(({ buffer }) => Buffer.from(buffer)),
  ]);
}

function buildPlanes(): Plane[] {
  const directions = Array.from({ length: 8 }, (_, index) => {
    const angle = (index + 1) * (Math.PI / 4);
    return { x: Math.sin(angle), z: Math.cos(angle), profile: index % 2 ? BROAD : CORNER };
  });

  return [
    { normal: [0, 1, 0], distance: TABLE_HEIGHT, weights: [1, 0, 0] },
    ...directions.map(({ x, z, profile }) => buildSide(
      x, z, [profile.table, TABLE_HEIGHT], [profile.girdle, GIRDLE_HEIGHT], [0, 1, 0],
    )),
    ...directions.map(({ x, z, profile }) => buildSide(
      x, z, [profile.girdle, GIRDLE_HEIGHT], [0, CULET_HEIGHT], [0, 0, 1],
    )),
  ];
}

// The plane through two points of the profile, given as the distance from the axis and the height
function buildSide(
  x: number, z: number, [upperRadius, upperY]: readonly number[], [lowerRadius, lowerY]: readonly number[], weights: Point,
): Plane {
  const outward = upperY - lowerY;
  const upward = lowerRadius - upperRadius;
  const length = Math.hypot(outward, upward);
  return {
    normal: [x * outward / length, upward / length, z * outward / length],
    distance: (upperRadius * outward + upperY * upward) / length,
    weights,
  };
}

// The cut with its edges rounded as if a ball had rolled along the inside: flat facets, strips of cylinders along the
// edges and patches of spheres at the corners
function buildVertices(planes: Plane[]) {
  const corners = findCorners(planes.map((plane) => ({ ...plane, distance: plane.distance - ROUNDING })));
  const vertices: number[] = [];

  const addTriangle = (...points: { center: Point; normal: Point; weights: Point }[]) => {
    const positions = points.map(({ center, normal }) => add(center, scale(normal, ROUNDING)));
    const facing = cross(subtract(positions[1], positions[0]), subtract(positions[2], positions[0]));
    if (Math.hypot(...facing) < EPSILON * EPSILON) return;
    const isOutward = dot(facing, add(add(points[0].normal, points[1].normal), points[2].normal)) > 0;
    (isOutward ? [0, 1, 2] : [0, 2, 1]).forEach((index) => {
      const { normal, weights } = points[index];
      vertices.push(...positions[index], 1, ...normal, 0, weights[0], weights[1], 3, 0);
    });
  };

  planes.forEach(({ normal, weights }, planeIndex) => {
    const outline = sortAround(corners.filter((corner) => corner.planes.includes(planeIndex)), normal);
    outline.forEach((corner, index) => {
      const next = outline[(index + 1) % outline.length];
      if (index > 1) {
        addTriangle(...[outline[0], outline[index - 1], corner].map(({ position }) => (
          { center: position, normal, weights })));
      }

      const neighborIndex = corner.planes.find((other) => other > planeIndex && next.planes.includes(other));
      if (neighborIndex === undefined) return;
      const strip = buildArc(planes[planeIndex], planes[neighborIndex]);
      strip.slice(1).forEach((point, step) => {
        const [a, b] = [corner.position, next.position];
        addTriangle({ center: a, ...strip[step] }, { center: b, ...strip[step] }, { center: b, ...point });
        addTriangle({ center: a, ...strip[step] }, { center: b, ...point }, { center: a, ...point });
      });
    });
  });

  corners.forEach(({ position: center, planes: planeIndexes }) => {
    const middle = normalize(planeIndexes.map((index) => planes[index].normal).reduce(add));
    const weights = scale(planeIndexes.map((index) => planes[index].weights).reduce(add), 1 / planeIndexes.length);
    const around = sortNormals(planeIndexes.map((index) => planes[index]), middle);
    around.forEach((plane, index) => {
      const arc = buildArc(plane, around[(index + 1) % around.length]);
      const rings = Array.from({ length: ROUNDING_STEPS + 1 }, (_, ring) => arc.map((point) => (
        mixSurface({ normal: middle, weights }, point, ring / ROUNDING_STEPS))));
      rings.slice(1).forEach((ring, ringIndex) => {
        ring.slice(1).forEach((point, step) => {
          const inner = rings[ringIndex];
          addTriangle({ center, ...inner[step] }, { center, ...ring[step] }, { center, ...point });
          addTriangle({ center, ...inner[step] }, { center, ...point }, { center, ...inner[step + 1] });
        });
      });
    });
  });

  return vertices;
}

function buildArc(from: Plane, to: Plane) {
  return Array.from({ length: ROUNDING_STEPS + 1 }, (_, step) => mixSurface(from, to, step / ROUNDING_STEPS));
}

function mixSurface(from: { normal: Point; weights: Point }, to: { normal: Point; weights: Point }, share: number) {
  const angle = Math.acos(Math.min(1, dot(from.normal, to.normal)));
  const sine = Math.sin(angle);
  const normal = sine < EPSILON ? to.normal : normalize(add(
    scale(from.normal, Math.sin((1 - share) * angle) / sine), scale(to.normal, Math.sin(share * angle) / sine),
  ));
  return { normal, weights: add(scale(from.weights, 1 - share), scale(to.weights, share)) };
}

function findCorners(planes: Plane[]) {
  const corners: Corner[] = [];
  for (let a = 0; a < planes.length; a++) {
    for (let b = a + 1; b < planes.length; b++) {
      for (let c = b + 1; c < planes.length; c++) {
        const position = intersectPlanes(planes[a], planes[b], planes[c]);
        if (!position || planes.some(({ normal, distance }) => dot(normal, position) > distance + EPSILON)) continue;
        if (corners.some((corner) => Math.hypot(...subtract(corner.position, position)) < EPSILON * 10)) continue;
        corners.push({
          position,
          planes: planes.flatMap(({ normal, distance }, index) => (
            Math.abs(dot(normal, position) - distance) < EPSILON * 10 ? [index] : [])),
        });
      }
    }
  }
  return corners;
}

function intersectPlanes(a: Plane, b: Plane, c: Plane): Point | undefined {
  const determinant = dot(a.normal, cross(b.normal, c.normal));
  if (Math.abs(determinant) < EPSILON) return undefined;
  return scale(add(add(
    scale(cross(b.normal, c.normal), a.distance), scale(cross(c.normal, a.normal), b.distance),
  ), scale(cross(a.normal, b.normal), c.distance)), 1 / determinant);
}

function sortAround(corners: Corner[], normal: Point) {
  const middle = scale(corners.map(({ position }) => position).reduce(add), 1 / corners.length);
  const getAngle = buildAngleGetter(normal);
  return corners.slice().sort((a, b) => getAngle(subtract(a.position, middle)) - getAngle(subtract(b.position, middle)));
}

function sortNormals(planes: Plane[], middle: Point) {
  const getAngle = buildAngleGetter(middle);
  return planes.slice().sort((a, b) => getAngle(a.normal) - getAngle(b.normal));
}

function buildAngleGetter(axis: Point) {
  const side = normalize(cross(axis, Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
  const up = cross(axis, side);
  return (point: Point) => Math.atan2(dot(point, up), dot(point, side));
}

// Half of the gem's width in the view for every half degree of an eighth of a turn
function buildWidths(vertices: number[]) {
  return Array.from({ length: WIDTH_STEPS + 1 }, (_, step) => {
    const angle = step * (Math.PI / 4 / WIDTH_STEPS);
    let left = Infinity;
    let right = -Infinity;
    for (let index = 0; index < vertices.length; index += 12) {
      const [x, y, z] = vertices.slice(index, index + 3);
      const across = Math.cos(angle) * x + Math.sin(angle) * z;
      const [viewX] = projectPoint(across, y, Math.cos(angle) * z - Math.sin(angle) * x);
      left = Math.min(left, viewX);
      right = Math.max(right, viewX);
    }
    return (right - left) / 2;
  });
}

function projectPoint(x: number, y: number, z: number) {
  const { tilt, distance, scale: cameraScale } = CAMERA;
  const depth = Math.sin(tilt) * y + Math.cos(tilt) * z;
  const w = (1 - depth / distance) / cameraScale;
  return [x / w, (Math.cos(tilt) * y - Math.sin(tilt) * z) / w];
}

function buildFacetProjection(planes: Plane[]) {
  const [table, crown, pavilion] = [planes[0], planes[8], planes[16]];
  const [top, bottom] = [[table, crown], [crown, pavilion]].map(([a, b]) => {
    const { normal } = mixSurface(a, b, 0.5);
    const inset = (plane: Plane) => plane.distance - ROUNDING;
    // Both planes contain the x axis' direction, so the edge is a point of the section
    const determinant = a.normal[1] * b.normal[2] - a.normal[2] * b.normal[1];
    const y = (inset(a) * b.normal[2] - inset(b) * a.normal[2]) / determinant;
    const z = (a.normal[1] * inset(b) - b.normal[1] * inset(a)) / determinant;
    return projectPoint(0, y + normal[1] * ROUNDING, z + normal[2] * ROUNDING)[1];
  });
  return [Math.cos(CAMERA.tilt), Math.sin(CAMERA.tilt), (DRAWING_BOTTOM - DRAWING_TOP) / (top - bottom), top];
}

function buildAnchor(planes: Plane[], direction: Point) {
  const hits = planes
    .map(({ normal, distance }) => ({ normal, reach: distance / dot(normal, direction) }))
    .filter(({ reach }) => reach > 0)
    .sort((a, b) => a.reach - b.reach);
  const normal = normalize(add(hits[0].normal, scale(normalize(direction), 0.5)));
  return [...scale(direction, hits[0].reach * SPARKLE_DEPTH), 1, ...normal, 0];
}

// A star by the length of its rays: long ones upright, and short ones between them of the given share
function buildStar(radius: number, waist: number, shortShare: number) {
  return (angle: number) => {
    const long = Math.abs(Math.cos(angle * 2)) ** 7 * (Math.cos(angle * 4) > 0 && isAxis(angle) ? 1 : 0);
    const short = Math.abs(Math.cos(angle * 2)) ** 7 * (isAxis(angle) ? 0 : shortShare);
    return radius * Math.max(waist, waist + (1 - waist) * Math.max(long, short));
  };
}

function isAxis(angle: number) {
  return Math.cos(angle * 4) > 0;
}

// Triangles around the middle, with a second outline that the shape morphs into
function buildFan(
  layer: number, steps: number, getRadius: (angle: number) => number, getMorphedRadius = getRadius,
) {
  const getPoint = (step: number) => {
    const angle = (step / steps) * Math.PI * 2;
    return [getRadius, getMorphedRadius].flatMap((getter) => {
      const radius = getter(angle);
      return [Math.cos(angle) * radius, Math.sin(angle) * radius];
    });
  };
  return Array.from({ length: steps }, (_, step) => (
    [[0, 0, 0, 0], getPoint(step), getPoint(step + 1)].flatMap((point) => [...point, layer, 0, 0, 0])
  )).flat();
}

// The moving light, one row per 1/240 s of a loop: the crown and pavilion gradients, the light's place, phase and
// transmission, six bands crossing the facets, then the large sparkle
function buildFrames() {
  return Array.from({ length: FRAME_COUNT + 1 }, (_, frame) => {
    const share = frame / FRAME_COUNT;
    const turn = share * Math.PI * 2;
    const crown = 0.82 * Math.sin(turn * 2 + 0.7) + 0.18 * Math.sin(turn);
    const pavilion = 0.82 * Math.sin(turn * 2 + 1.5) + 0.18 * Math.sin(turn * 3);
    const twinkle = (share * 2) % 1;
    const size = Math.max(0, Math.cos(Math.min(twinkle, 1 - twinkle) * 7));
    const isVisible = Math.min(twinkle, 1 - twinkle) < 0.225;
    return [
      -57 - 66 * crown, 111 + 54 * crown, 118 + 68 * pavilion, -121 - 66 * pavilion,
      -90 - 54 * pavilion, 73 + 48 * pavilion, 46 + 54 * crown, -147 - 40 * crown,
      0.84 * Math.sin(turn * 2), turn, 0.45 * smooth(Math.min(1, Math.min(twinkle, 1 - twinkle) * 9)), 0,
      ...SWEEP_TIMES.flatMap((times) => buildSweep(share, times)),
      isVisible ? smooth(size) : 0,
      smooth(Math.min(1, Math.min(twinkle, 1 - twinkle) * 10)),
      0.9 + 0.1 * Math.cos(turn * 6),
      0.9 + 0.1 * Math.cos(turn * 10),
      0.9 + 0.1 * Math.cos(turn * 8),
      -0.33 * Math.sin(turn * 2),
    ];
  }).flat();
}

function buildSweep(share: number, [start, middle, end]: number[]) {
  const progress = share < middle
    ? smooth(clampShare((share - start) / (middle - start)))
    : 1 - smooth(clampShare((share - middle) / (end - middle)));
  return SWEEP_LEFT.map((value, index) => value + (SWEEP_RIGHT[index] - value) * progress);
}

function clampShare(value: number) {
  return Math.min(1, Math.max(0, value));
}

function smooth(value: number) {
  return value * value * (3 - 2 * value);
}

function add(a: Point, b: Point): Point {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function subtract(a: Point, b: Point): Point {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function scale(a: Point, factor: number): Point {
  return [a[0] * factor, a[1] * factor, a[2] * factor];
}

function dot(a: Point, b: Point) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a: Point, b: Point): Point {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function normalize(a: Point): Point {
  return scale(a, 1 / Math.hypot(...a));
}
