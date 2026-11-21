// SPDX-License-Identifier: GPL-3.0-only

/* eslint-disable @stylistic/max-len -- Outlines read better on one line */

import type { Vector } from './lottie.ts';

const HANDLE = 0.55;

// SVG path data of a polygon with rounded corners
export function roundPolygon(points: Vector[], radius: number | number[], isReversed?: boolean) {
  const corners = points.map((point, index) => ({ point, radius: typeof radius === 'number' ? radius : radius[index] }));
  if (isReversed) corners.reverse();

  const parts = corners.map(({ point, radius: size }, index) => {
    const previous = corners[(index + corners.length - 1) % corners.length].point;
    const next = corners[(index + 1) % corners.length].point;
    const start = moveTowards(point, previous, size);
    const end = moveTowards(point, next, size);
    const [first, second] = [start, end].map((edge) => (
      [edge[0] + (point[0] - edge[0]) * HANDLE, edge[1] + (point[1] - edge[1]) * HANDLE] as const
    ));
    return `${index ? 'L' : 'M'}${format(start)}C${format(first)} ${format(second)} ${format(end)}`;
  });
  return `${parts.join('')}Z`;
}

export function getStarPoints([x, y]: Vector, outer: number, inner: number): Vector[] {
  return Array.from({ length: 10 }, (_, index) => {
    const angle = index * (Math.PI / 5) - Math.PI / 2;
    const radius = index % 2 ? inner : outer;
    return [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius];
  });
}

export function roundStar(center: Vector, outer: number, isReversed?: boolean) {
  const inner = outer * 0.56;
  const radii = Array.from({ length: 10 }, (_, index) => outer * (index % 2 ? 0.1 : 0.2));
  return roundPolygon(getStarPoints(center, outer, inner), radii, isReversed);
}

function moveTowards(from: Vector, to: Vector, distance: number): Vector {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const share = Math.min(distance, length / 2) / length;
  return [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
}

function format([x, y]: Vector) {
  return `${Number(x.toFixed(2))} ${Number(y.toFixed(2))}`;
}
