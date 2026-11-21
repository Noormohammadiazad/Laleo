// SPDX-License-Identifier: GPL-3.0-only

/* eslint-disable @stylistic/max-len -- Outlines read better on one line */

import type { Animated, Node, Vector } from './lottie.ts';

import { circle, ellipse, group, path, tween } from './lottie.ts';

type Arm = {
  // Degrees around the shoulder, positive away from the body
  lift?: Animated<number>;
  // How far the wing has come from the side to cover its eye, 0 to 1
  cover?: Animated<number>;
};

type Pose = {
  look?: Animated<Vector>;
  // 1 is wide open
  eyes?: Animated<number>;
  left?: Arm;
  right?: Arm;
  mood?: 'calm' | 'happy' | 'sad';
  // Drawn over the body and under the wings
  front?: Node[];
  // Drawn over the head and under the wings
  face?: Node[];
  // Drawn behind everything
  back?: Node[];
};

const BODY = '#8F7FF7';
const BODY_DARK = '#6A58D6';
const WING = '#7565E0';
const PALE = '#F2EEFF';
const PALE_DARK = '#D9D0FF';
const BEAK = '#FFB23E';
const BEAK_DARK = '#F08F1C';
const PUPIL = '#2A2150';
const CHEEK = '#FFA3BE';
const SHOULDER: Vector = [138, -8];
const EYE: Vector = [60, -62];
const COVER_ANGLE = 28;
const BLINK_HALF = 5;

// An owl, 330 units wide and 420 high around the middle of its body
export function owl({
  look = [0, 0], eyes = 1, left = {}, right = {}, mood = 'calm', front = [], face = [], back = [],
}: Pose = {}): Node {
  return group(
    {},
    ...back,
    foot(-54),
    foot(54),
    path('M -128 -112 C -152 -150 -156 -196 -142 -222 C -116 -212 -84 -196 -52 -172 Z', BODY_DARK),
    path('M 128 -112 C 152 -150 156 -196 142 -222 C 116 -212 84 -196 52 -172 Z', BODY_DARK),
    path('M 0 -184 C 108 -184 164 -104 164 8 C 164 126 98 192 0 192 C -98 192 -164 126 -164 8 C -164 -104 -108 -184 0 -184 Z', {
      fill: { from: [0, -184], to: [0, 192], colors: [BODY, BODY, BODY_DARK] },
    }),
    ellipse([0, 98], [104, 86], PALE),
    ...[[-40, 66], [0, 66], [40, 66], [-20, 98], [20, 98], [0, 130]].map(([x, y]) => (
      path(`M ${x - 13} ${y} Q ${x} ${y + 17} ${x + 13} ${y}`, { stroke: PALE_DARK, width: 7 })
    )),
    ellipse([-62, -58], [80, 78], PALE),
    ellipse([62, -58], [80, 78], PALE),
    path('M -34 -150 C -18 -120 -8 -104 0 -84 C 8 -104 18 -120 34 -150 C 18 -164 -18 -164 -34 -150 Z', BODY),
    ellipse([-106, -6], [20, 13], CHEEK),
    ellipse([106, -6], [20, 13], CHEEK),
    eye(-1, look, eyes, mood),
    eye(1, look, eyes, mood),
    path('M -21 -30 C -19 -43 19 -43 21 -30 C 20 -10 8 8 0 14 C -8 8 -20 -10 -21 -30 Z', {
      fill: { from: [0, -40], to: [0, 14], colors: [BEAK, BEAK_DARK] },
    }),
    ...face,
    ...front,
    wing(-1, left),
    wing(1, right),
  );
}

function foot(x: number) {
  return group({ at: [x, 188] }, ...[-20, 0, 20].map((offset) => ellipse([offset, 6], [12, 17], BEAK)));
}

function eye(side: number, look: Animated<Vector>, open: Animated<number>, mood: Pose['mood']): Node {
  const at: Vector = [side * EYE[0], EYE[1]];
  if (mood === 'happy') {
    return group({ at }, path('M -30 14 C -22 -20 22 -20 30 14', { stroke: PUPIL, width: 13 }));
  }

  return group(
    { at, scale: scaleEye(open) },
    group(
      { at: look },
      circle([0, 0], 37, PUPIL),
      circle([-12, -14], 12, '#FFFFFF'),
      circle([13, 13], 6, '#9A8BF5'),
    ),
    ...(mood === 'sad' ? [
      path(`M ${side * -52} -58 L ${side * 50} -26 L ${side * 58} -74 Z`, PALE),
      path(`M ${side * -34} -48 L ${side * 38} -24`, { stroke: BODY_DARK, width: 9 }),
    ] : []),
  );
}

function scaleEye(open: Animated<number>): Animated<Vector> {
  if (typeof open === 'number') return [1, open];
  return { ...open, keys: open.keys.map(([frame, value]) => [frame, [1, value]] as const) };
}

function wing(side: number, { lift = 0, cover }: Arm): Node {
  const feather = group(
    { scale: [side, 1] },
    path('M -8 -26 C 34 -20 62 34 56 96 C 53 128 36 150 18 156 C -6 142 -30 92 -30 30 C -30 0 -24 -22 -8 -26 Z', {
      fill: { from: [0, -26], to: [0, 156], colors: [WING, BODY_DARK] },
    }),
    path('M 14 74 Q 28 92 44 74 M 4 106 Q 20 124 38 108', { stroke: BODY, width: 7 }),
  );
  if (cover === undefined) {
    return group({ at: [side * SHOULDER[0], SHOULDER[1]], rotate: mapNumbers(lift, (angle) => -side * angle) }, feather);
  }

  // From the shoulder up over the eye, tip first
  return group(
    {
      at: mapNumbers(cover, (share) => [
        side * (SHOULDER[0] + share * (EYE[0] + 26 - SHOULDER[0])), SHOULDER[1] + share * (32 - SHOULDER[1]),
      ] as Vector),
      rotate: mapNumbers(cover, (share) => -side * share * (180 + COVER_ANGLE - 6)),
      scale: mapNumbers(cover, (share) => [1 + share * 0.42, 1 + share * 0.02] as Vector),
    },
    feather,
  );
}

function mapNumbers<T>(value: Animated<number>, mapper: (value: number) => T): Animated<T> {
  if (typeof value === 'number') return mapper(value);
  return { ...value, keys: value.keys.map(([frame, keyValue]) => [frame, mapper(keyValue)] as const) };
}

// Eyes that close for a moment at each of these frames
export function blink(...frames: number[]) {
  return tween<number>([0, 1], ...frames.flatMap((frame) => [
    [frame - BLINK_HALF, 1] as const, [frame, 0.08] as const, [frame + BLINK_HALF, 1] as const,
  ]));
}
