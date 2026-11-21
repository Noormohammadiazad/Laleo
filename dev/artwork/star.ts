// SPDX-License-Identifier: GPL-3.0-only

import { createRandom } from './random.ts';
import { getStarPoints } from './shapes.ts';

type Vector = readonly [x: number, y: number];
type OutlinePoint = { position: Vector; normal: Vector };

const FILE_MARK = 'MESH';
const FORMAT_VERSION = 1;

// Half of the star's width, height and thickness, in the units `src/lib/star3d/renderer.ts` places its camera in
const HALF_WIDTH = 32;
const HALF_HEIGHT = 31;
const HALF_DEPTH = 7.5;
const INNER_SHARE = 0.56;
const TIP_ROUNDING = 0.3;
const NOTCH_ROUNDING = 0.16;
const CORNER_STEPS = 9;
const EDGE_STEPS = 6;
// The higher, the flatter the faces and the rounder the rim
const PUFFINESS = 3.2;
const RING_COUNT = 24;

const FLECKS_SIZE = 128;
const FLECK_COUNT = 620;
const FLECK_RADIUS = 2.6;
const FLECK_TILT = 0.75;
const SEED = 11;

// The mesh of the star in the byte planes that `src/lib/star3d/mesh.ts` reads
export function buildStarModel() {
  const { positions, normals, triangles } = buildSurface();

  // Vertices are numbered in order of first use
  const order = new Map<number, number>();
  const distances = triangles.map((vertex) => {
    if (!order.has(vertex)) {
      order.set(vertex, order.size);
      return 0;
    }
    return order.size - order.get(vertex)!;
  });
  const vertices = Array.from(order.keys());

  const header = Buffer.alloc(16);
  header.write(FILE_MARK);
  header.writeUInt32LE(vertices.length, 4);
  header.writeUInt32LE(distances.length, 8);
  header.writeUInt32LE(FORMAT_VERSION, 12);

  return Buffer.concat([
    header,
    toPlanes(new Float32Array(vertices.flatMap((vertex) => positions[vertex]))),
    toPlanes(new Float32Array(vertices.flatMap((vertex) => {
      const [x, y] = positions[vertex];
      return [(x / HALF_WIDTH + 1) / 2, (1 - y / HALF_HEIGHT) / 2];
    }))),
    toPlanes(new Float32Array(vertices.flatMap((vertex) => normals[vertex]))),
    toPlanes(new Uint16Array(distances)),
  ]);
}

// A tile of small round mirrors, each turned its own way, stored as a normal map
export function buildFlecks() {
  const random = createRandom(SEED);
  const pixels = Buffer.alloc(FLECKS_SIZE * FLECKS_SIZE * 3);
  for (let index = 0; index < pixels.length; index += 3) pixels.set([128, 128, 255], index);

  for (let fleck = 0; fleck < FLECK_COUNT; fleck++) {
    const [centerX, centerY] = [random() * FLECKS_SIZE, random() * FLECKS_SIZE];
    const angle = random() * Math.PI * 2;
    const tilt = random() * FLECK_TILT;
    const color = [Math.cos(angle) * tilt, Math.sin(angle) * tilt, Math.sqrt(1 - tilt * tilt)]
      .map((value) => Math.round((value + 1) * 127.5));
    const reach = Math.ceil(FLECK_RADIUS);
    for (let y = Math.floor(centerY) - reach; y <= centerY + reach; y++) {
      for (let x = Math.floor(centerX) - reach; x <= centerX + reach; x++) {
        if (Math.hypot(x - centerX, y - centerY) > FLECK_RADIUS) continue;
        pixels.set(color, (wrap(y) * FLECKS_SIZE + wrap(x)) * 3);
      }
    }
  }

  return { pixels, size: FLECKS_SIZE };
}

// Rings of the outline, shrunk towards the middle along a superellipse: from the front over the rim to the back
function buildSurface() {
  const outline = buildOutline();
  const positions: number[][] = [[0, 0, HALF_DEPTH]];
  const normals: number[][] = [[0, 0, 1]];

  for (let ring = 1; ring < RING_COUNT; ring++) {
    const angle = (ring / RING_COUNT) * Math.PI;
    const [sine, cosine] = [Math.sin(angle), Math.cos(angle)];
    const size = sine ** (2 / PUFFINESS);
    outline.forEach(({ position: [x, y], normal: [normalX, normalY] }) => {
      positions.push([x * size, y * size, cosine * HALF_DEPTH]);
      // The gradient of `size ** PUFFINESS + (z / HALF_DEPTH) ** 2`
      const across = (PUFFINESS * size ** (PUFFINESS - 1)) / (x * normalX + y * normalY);
      const along = (2 * cosine) / HALF_DEPTH;
      const length = Math.hypot(across, along);
      normals.push([(normalX * across) / length, (normalY * across) / length, along / length]);
    });
  }
  positions.push([0, 0, -HALF_DEPTH]);
  normals.push([0, 0, -1]);

  const count = outline.length;
  const getVertex = (ring: number, step: number) => 1 + (ring - 1) * count + (step % count);
  const triangles: number[] = [];
  for (let step = 0; step < count; step++) {
    triangles.push(0, getVertex(1, step), getVertex(1, step + 1));
    for (let ring = 1; ring < RING_COUNT - 1; ring++) {
      const [a, b] = [getVertex(ring, step), getVertex(ring, step + 1)];
      const [c, d] = [getVertex(ring + 1, step), getVertex(ring + 1, step + 1)];
      triangles.push(a, c, d, a, d, b);
    }
    triangles.push(getVertex(RING_COUNT - 1, step), positions.length - 1, getVertex(RING_COUNT - 1, step + 1));
  }

  return { positions, normals, triangles };
}

// The outline runs counterclockwise with y going up
function buildOutline(): OutlinePoint[] {
  const corners = getStarPoints([0, 0], 1, INNER_SHARE).map(([x, y]): Vector => [x, -y]).reverse();
  const points = corners.flatMap((corner, index) => {
    const previous = corners[(index + corners.length - 1) % corners.length];
    const next = corners[(index + 1) % corners.length];
    const rounding = Math.hypot(...corner) > (1 + INNER_SHARE) / 2 ? TIP_ROUNDING : NOTCH_ROUNDING;
    const start = mix(corner, previous, rounding);
    const end = mix(corner, next, rounding);
    const nextRounding = rounding === TIP_ROUNDING ? NOTCH_ROUNDING : TIP_ROUNDING;
    const edgeEnd = mix(next, corner, nextRounding);
    return [
      ...Array.from({ length: CORNER_STEPS }, (_, step) => {
        const share = step / CORNER_STEPS;
        return mix(mix(start, corner, share), mix(corner, end, share), share);
      }),
      ...Array.from({ length: EDGE_STEPS }, (_, step) => mix(end, edgeEnd, step / EDGE_STEPS)),
    ];
  });

  const [width, top, bottom] = [
    Math.max(...points.map(([x]) => x)), Math.max(...points.map(([, y]) => y)), Math.min(...points.map(([, y]) => y)),
  ];
  const middle = (top + bottom) / 2;
  const scaled = points.map(([x, y]): Vector => [
    (x / width) * HALF_WIDTH, ((y - middle) / (top - middle)) * HALF_HEIGHT,
  ]);

  return scaled.map((position, index) => {
    const [fromX, fromY] = scaled[(index + scaled.length - 1) % scaled.length];
    const [toX, toY] = scaled[(index + 1) % scaled.length];
    const length = Math.hypot(toX - fromX, toY - fromY);
    return { position, normal: [(toY - fromY) / length, (fromX - toX) / length] };
  });
}

function toPlanes({ buffer, BYTES_PER_ELEMENT: size, length }: Float32Array | Uint16Array) {
  const bytes = Buffer.from(buffer);
  return Buffer.from(Array.from({ length: bytes.length }, (_, index) => (
    bytes[(index % length) * size + Math.floor(index / length)]
  )));
}

function mix([fromX, fromY]: Vector, [toX, toY]: Vector, share: number): Vector {
  return [fromX + (toX - fromX) * share, fromY + (toY - fromY) * share];
}

function wrap(value: number) {
  return (value + FLECKS_SIZE) % FLECKS_SIZE;
}
