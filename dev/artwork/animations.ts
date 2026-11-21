// SPDX-License-Identifier: GPL-3.0-only

/* eslint-disable @stylistic/max-len -- Outlines read better on one line */

import type { Animated, Animation, Node, Vector } from './lottie.ts';

import { readEmblem } from '../brandFiles.ts';
import {
  circle, ellipse, group, line, linear, path, rect, tween,
} from './lottie.ts';
import { blink, owl } from './mascot.ts';

const SIZE = 512;
const MIDDLE = SIZE / 2;
const WHITE = '#FFFFFF';
const BLACK = '#000000';
const CONFETTI_COLORS = ['#FF5C8A', '#FFC83D', '#4CC2FF', '#7ED957', '#A98BFF'];

const EMBLEM = await readEmblem();

const HAND = [
  rect([-52, -78], [40, 176], 20, '#FFC83D'),
  rect([-6, -98], [40, 200], 20, '#FFC83D'),
  rect([40, -84], [40, 184], 20, '#FFC83D'),
  rect([83, -48], [37, 150], 18, '#FFC83D'),
  path('M -72 -20 L 101 -20 L 101 52 C 101 118 62 150 10 150 C -40 150 -66 122 -92 74 L -132 6 C -142 -12 -116 -34 -98 -16 L -72 20 Z', '#FFC83D'),
  path('M -29 -30 V -92 M 17 -30 V -100 M 62 -30 V -88', { stroke: '#F0A51E', width: 6 }),
  path('M -44 66 C -22 52 6 52 30 66', { stroke: '#F0A51E', width: 7 }),
];

export const ANIMATIONS: Record<string, Animation> = {
  // The owl in place of a password field's watcher: it follows the code, and covers its eyes for a password
  'monkeys/TwoFactorSetupMonkeyIdle': still(180, [stage(owl({
    look: tween([0, [0, 0]], [30, [0, 0]], [45, [-13, 4]], [85, [-13, 4]], [100, [13, 4]], [140, [13, 4]], [155, [0, 0]]),
    eyes: blink(20, 92, 165),
    left: { lift: tween([0, 0], [90, 8], [179, 0]) },
    right: { lift: tween([0, 0], [90, 8], [179, 0]) },
  }))]),
  'monkeys/TwoFactorSetupMonkeyTracking': still(180, [stage(owl({
    look: tween([0, [0, 0]], [15, [-19, 15]], [97, [0, 19]], [180, [19, 15]]),
  }), {
    rotate: tween([0, 0], [15, -5], [180, 5]),
  })]),
  'monkeys/TwoFactorSetupMonkeyClose': still(98, [stage(owl({
    eyes: tween([0, 1], [14, 0.1], [84, 0.1], [97, 1]),
    left: { cover: tween([0, 0], [32, 1], [66, 1], [97, 0]) },
    right: { cover: tween([4, 0], [36, 1], [66, 1], [97, 0]) },
  }))]),
  'monkeys/TwoFactorSetupMonkeyPeek': still(33, [stage(owl({
    look: [-4, 6],
    left: { cover: 1 },
    right: { cover: tween([0, 1], [20, 0.42], [32, 0.42]) },
  }))]),

  BannedDuck: still(180, [
    stage(owl({
      mood: 'sad',
      look: tween([0, [0, 8]], [40, [-12, 10]], [90, [-12, 10]], [110, [12, 10]], [160, [12, 10]], [179, [0, 8]]),
      eyes: blink(60, 130),
    }), { scale: 0.86 }),
    group(
      { at: [MIDDLE, 262], rotate: tween([0, 0], [20, -4], [40, 3], [60, 0]) },
      circle([0, 0], 212, { stroke: '#E5394B', width: 36 }),
      path('M -146 -146 L 146 146', { stroke: '#E5394B', width: 36 }),
    ),
  ]),
  DuckNothingFound: still(180, [stage(owl({
    mood: 'sad',
    look: tween([0, [-8, 0]], [50, [-14, 4]], [100, [14, 4]], [150, [-8, 0]]),
    eyes: blink(30, 120),
    left: { lift: tween([0, 104], [45, 92], [90, 104], [135, 92], [179, 104]) },
    right: { lift: tween([0, 34], [45, 46], [90, 34], [135, 46], [179, 34]) },
    back: [group({ at: tween([0, [-196, -128]], [45, [-206, -108]], [90, [-196, -128]], [135, [-206, -108]], [179, [-196, -128]]), rotate: 24 }, magnifier(0.62))],
  }), { scale: 0.84, at: [272, 280] })]),
  SearchingDuck: still(240, [stage(owl({
    look: tween([0, [-16, 8]], [100, [16, 8]], [120, [16, 8]], [220, [-16, 8]], [239, [-16, 8]]),
    eyes: blink(110, 230),
    face: [group(
      { at: tween([0, [-62, -46]], [100, [62, -46]], [120, [62, -46]], [220, [-62, -46]], [239, [-62, -46]]), rotate: tween([0, 8], [110, -8], [239, 8]) },
      magnifier(0.86),
    )],
  }))]),
  'settings/UtyanDisappear': still(180, [stage(owl({
    look: [0, 10],
    eyes: blink(40, 150),
    face: [hat()],
    front: [
      group(
        { at: [0, 104], opacity: tween([0, 1], [60, 1], [95, 0], [150, 0], [179, 1]), scale: tween([0, 1], [60, 1], [95, 0.8], [150, 0.8], [179, 1]) },
        note(),
      ),
      ...burst(12, 60, 60, [0, 104], 150, (index) => circle([0, 0], 7 + (index % 3) * 3, '#FFFFFF')),
    ],
    left: { lift: -24 },
    right: { lift: -24 },
  }))]),
  'settings/DuckCake': still(241, [stage(owl({
    mood: 'happy',
    face: [partyHat()],
    front: [cake()],
    left: { lift: tween([0, 20], [30, 60], [60, 20], [90, 60], [120, 20], [150, 60], [180, 20], [210, 60], [240, 20]) },
    right: { lift: tween([0, 60], [30, 20], [60, 60], [90, 20], [120, 60], [150, 20], [180, 60], [210, 20], [240, 60]) },
  }), { scale: 0.84, at: tween([0, [256, 306]], [60, [256, 296]], [120, [256, 306]], [180, [256, 296]], [240, [256, 306]]) })]),
  'settings/Congratulations': {
    width: 592,
    height: SIZE,
    duration: 180,
    nodes: [
      group({
        at: tween([0, [296, 300]], [20, [296, 272]], [40, [296, 300]], [60, [296, 280]], [80, [296, 300]], [179, [296, 300]]),
        scale: 0.86,
      }, owl({
        mood: 'happy',
        face: [partyHat()],
        left: { lift: tween([0, 10], [20, 128], [140, 112], [179, 10]) },
        right: { lift: tween([0, 10], [20, 128], [140, 112], [179, 10]) },
      })),
      ...confetti(34, 592, 14, 150),
    ],
  },
  'settings/DiscussionGroupsDucks': still(180, [
    group({ at: [150, 372], scale: 0.62, rotate: tween([0, 0], [45, -4], [90, 0], [135, -4], [179, 0]) }, owl({
      look: [14, -4], eyes: blink(50, 140), right: { lift: tween([0, 12], [45, 46], [90, 12], [179, 12]) },
    })),
    group({ at: [362, 372], scale: 0.62, rotate: tween([0, 0], [45, 0], [90, 4], [135, 0], [179, 0]) }, owl({
      look: [-14, -4], eyes: blink(80, 160), left: { lift: tween([0, 12], [90, 12], [135, 46], [179, 12]) },
    })),
    bubble([170, 126], '#4CA6FF', -1, 0),
    bubble([342, 150], '#7ED957', 1, 60),
  ]),
  'invites/Invite': still(180, [stage(owl({
    mood: 'happy',
    face: [partyHat()],
    right: { lift: tween([0, 60], [15, 142], [30, 104], [45, 142], [60, 104], [75, 142], [100, 60], [179, 60]) },
    front: [group({ at: [0, 104], rotate: tween([0, -6], [90, 6], [179, -6]) }, chain('#4CA6FF', 1))],
  }), { scale: 0.84, at: tween([0, [246, 306]], [45, [246, 294]], [90, [246, 306]], [179, [246, 306]]) })]),
  'invites/Requests': still(180, [
    group({ at: [416, 402], scale: 0.4 }, owl({ look: [-14, -10], eyes: blink(40, 130), left: { lift: tween([0, 10], [30, 80], [60, 10], [90, 80], [120, 10], [179, 10]) } })),
    group({ at: [206, 268], rotate: tween([0, 0], [60, 3], [120, -3], [179, 0]) }, owl({ face: [sunglasses()], left: { lift: -18 }, right: { lift: -18 } })),
    ...[[40, 0], [256, 0], [472, 0]].map(([x]) => group(
      { at: [x, 408] }, rect([0, 32], [16, 104], 8, '#D9A441'), circle([0, -24], 17, '#FFC83D'),
    )),
    path(tween([0, 'M 40 396 Q 148 470 256 396 Q 364 470 472 396'], [90, 'M 40 396 Q 148 456 256 396 Q 364 484 472 396'], [179, 'M 40 396 Q 148 470 256 396 Q 364 470 472 396']), { stroke: '#E5394B', width: 22 }),
  ]),

  // Color illustrations
  Report: still(180, [
    ellipse([232, 456], [104, 20], '#C9CFDA'),
    rect([168, 262], [24, 388], 12, '#8A94A6'),
    circle([168, 66], 24, '#FFC83D'),
    path(wave((y) => `M 180 92 C 250 ${62 + y} 320 ${132 - y} 424 ${92 + y} L 392 ${186 + y / 2} L 424 ${280 + y} C 320 ${320 - y} 250 ${250 + y} 180 280 Z`, 180, 22), {
      fill: { from: [180, 92], to: [424, 280], colors: ['#FF5F6D', '#E5394B'] },
    }),
    group({ at: tween([0, [276, 188]], [45, [280, 180]], [90, [276, 188]], [135, [280, 180]], [179, [276, 188]]) }, rect([0, -20], [24, 84], 12, WHITE), circle([0, 52], 14, WHITE)),
  ]),
  Search: still(180, [
    group({
      at: tween([0, [256, 256]], [45, [216, 236]], [90, [256, 286]], [135, [296, 236]], [179, [256, 256]]),
      rotate: tween([0, 0], [45, -10], [90, 0], [135, 10], [179, 0]),
    }, magnifier(1.36)),
  ]),
  'general/PartyPopper': still(180, [
    ...burst(22, 12, 110, [250, 250], 250, (index) => confettiPiece(index), -0.95, 1.5),
    group(
      { at: [128, 410], anchor: [0, 0], rotate: tween([0, 0], [10, -9], [22, 5], [36, 0], [179, 0]), scale: tween<number>([0, 1], [10, 0.9], [22, 1.05], [36, 1], [179, 1]) },
      path('M -34 38 L 62 -212 C 116 -190 172 -132 188 -84 Z', { fill: { from: [-10, -90], to: [100, 10], colors: ['#FFD65C', '#F0A51E'] } }),
      path('M 26 -118 C 58 -96 92 -56 104 -24 L 58 -4 C 48 -34 30 -58 6 -70 Z', '#A06BFF'),
      group({ at: [125, -148], rotate: 45 }, ellipse([0, 0], [91, 30], '#B97A12'), ellipse([0, 2], [76, 20], '#7A4D08')),
    ),
  ]),
  'settings/Experimental': still(180, [
    ...[0, 1, 2, 3, 4].map((index) => bubbleUp(index)),
    path('M 208 84 H 304 V 212 L 414 398 C 432 430 412 464 376 464 H 136 C 100 464 80 430 98 398 L 208 212 Z', '#DDEBFF'),
    path(wave((y) => `M 156 304 C 206 ${288 + y} 306 ${322 - y} 356 304 L 412 398 C 430 430 412 464 376 464 H 136 C 100 464 82 430 100 398 Z`, 180, 18), {
      fill: { from: [256, 300], to: [256, 464], colors: ['#8F7FF7', '#5B47D1'] },
    }),
    ...[[190, 400, 15, 0], [262, 430, 20, 40], [322, 392, 12, 80]].map(([x, y, radius, delay]) => group({
      at: loopKeys(delay, 180, [x, y] as Vector, [x + 6, y - 60] as Vector), opacity: loopFade(delay, 180),
    }, circle([0, 0], radius, '#C9BEFF'))),
    rect([256, 78], [128, 34], 17, '#B9CDEB'),
    path('M 232 120 V 210 L 172 312', { stroke: WHITE, width: 12 }),
  ]),
  'settings/FoldersAll': still(180, [
    ...[
      ['#FF7A59', 128, 0], ['#4CA6FF', 218, 40], ['#7ED957', 308, 80],
    ].map(([color, x, delay]) => group({ at: hop(Number(delay), 180, 44) },
      path(`M ${Number(x) - 52} 150 C ${Number(x) - 52} 134 ${Number(x) - 44} 128 ${Number(x) - 30} 128 H ${Number(x) + 52} C ${Number(x) + 66} 128 ${Number(x) + 74} 134 ${Number(x) + 74} 150 V 260 H ${Number(x) - 52} Z`, String(color)),
    )),
    folderFront(['#FFD98A', '#F2B441']),
  ]),
  'settings/FoldersNew': still(120, [
    path('M 66 154 C 66 130 80 116 104 116 H 196 L 232 152 H 408 C 432 152 446 166 446 190 V 420 H 66 Z', '#3E8EE6'),
    ...[[-9, 176, 0], [3, 256, 14], [12, 330, 28]].map(([angle, x, delay]) => group(
      { at: tween([delay, [x, 330] as Vector], [delay + 30, [x, 176] as Vector], [119, [x, 176] as Vector]), rotate: angle },
      rect([0, 0], [138, 176], 14, WHITE),
      path('M -42 -50 H 42 M -42 -20 H 42 M -42 10 H 14', { stroke: '#B7C6DB', width: 12 }),
    )),
    folderFront(['#7CC0FF', '#4597F0']),
  ]),
  'settings/FoldersShare': still(91, [
    group(
      { at: tween([0, [256, 330]], [28, [256, 248]], [46, [256, 264]], [90, [256, 264]]), anchor: [256, 264], scale: tween<number>([0, 0.5], [28, 1.06], [46, 1], [90, 1]) },
      path('M 66 154 C 66 130 80 116 104 116 H 196 L 232 152 H 408 C 432 152 446 166 446 190 V 420 H 66 Z', '#3E8EE6'),
      folderFront(['#7CC0FF', '#4597F0']),
      group({ at: [256, 314], rotate: tween([0, -30], [40, 6], [60, 0], [90, 0]) }, chain(WHITE, 1.1)),
    ),
  ]),
  'settings/HandStop': still(90, [
    group({
      at: tween([0, [256, 420]], [22, [256, 268]], [34, [256, 286]], [89, [256, 286]]),
      scale: tween<number>([0, 0.55], [22, 1.1], [34, 1], [89, 1]),
      rotate: tween([0, 0], [34, 0], [46, -7], [58, 6], [70, -3], [80, 0]),
    }, ...HAND),
  ]),
  'settings/Lock': still(180, [
    group(
      { at: tween([0, [0, 0]], [150, [0, 0]]) },
      path(tween(
        [0, 'M 172 262 V 176 C 172 60 340 60 340 176 V 262'], [36, 'M 172 262 V 176 C 172 60 340 60 340 176 V 262'],
        [58, 'M 172 262 V 134 C 172 18 340 18 340 134 V 170'], [118, 'M 172 262 V 134 C 172 18 340 18 340 134 V 170'],
        [136, 'M 172 262 V 176 C 172 60 340 60 340 176 V 262'],
      ), { stroke: '#9AA7BD', width: 40 }),
      rect([256, 346], [280, 224], 46, { fill: { from: [256, 234], to: [256, 458], colors: ['#FFD65C', '#F0A51E'] } }),
      rect([256, 270], [220, 14], 7, '#FFE79C'),
      group(
        { at: [256, 340], rotate: tween([0, 0], [16, 0], [36, 90], [118, 90], [136, 0], [179, 0]) },
        circle([0, 0], 32, '#8A5A0A'), rect([0, 40], [22, 56], 11, '#8A5A0A'),
      ),
    ),
  ]),
  'settings/Passkeys': still(157, [
    group({
      at: tween([0, [256, 256]], [40, [256, 238]], [80, [256, 256]], [120, [256, 238]], [156, [256, 256]]),
      rotate: 45,
      scale: tween<Vector>([0, [1, 1]], [50, [1, 1]], [70, [0.08, 1]], [90, [1, 1]], [156, [1, 1]]),
    }, key()),
    ...sparkles([[104, 128, 0], [404, 172, 40], [140, 400, 80]], 157),
  ]),
  'stars/StarReaction': still(125, [
    group(
      { at: [MIDDLE, 262], scale: tween<number>([0, 1], [16, 0.82], [34, 1.14], [50, 1], [124, 1]), rotate: tween([0, 0], [16, -12], [34, 10], [50, 0], [124, 0]) },
      goldStar(),
    ),
    ...sparkles([[108, 112, 30], [414, 128, 48], [396, 404, 66]], 125),
  ]),
  'stars/StarReactionEffect': still(150, [
    circle([MIDDLE, MIDDLE], 100, { stroke: '#FFE9A6', width: tween([0, 34], [44, 0], [149, 0]) }),
    ...burst(9, 0, 90, [MIDDLE, MIDDLE], 226, (index) => group({ scale: 0.16 + (index % 3) * 0.05 }, goldStar())),
    ...burst(16, 16, 100, [MIDDLE, MIDDLE], 246, (index) => sparkle(index % 2 ? '#FFD65C' : '#FFF3C9', 0.7 + (index % 3) * 0.3)),
  ]),
  'wallet/BlueDiamond': still(180, gem(['#9ADCFF', '#5CB8FF', '#2F93F5', '#1B6FDB', '#0E4FAE'], 180)),
  'wallet/Gram': still(121, gem(['#FFFFFF', '#EDF6FF', '#D2E6FA', '#B4D1F0', '#94B8E0'], 121)),

  // Single-color icons, tinted by the app
  BrokenGift: still(180, [
    group({ at: tween([0, [0, 0]], [40, [0, 0]], [52, [-12, 6]], [179, [-12, 6]]), rotate: tween([0, 0], [40, 0], [52, -4], [179, -4]) },
      path('M 236 176 H 72 C 56 176 46 186 46 202 V 230 C 46 246 56 256 72 256 H 222 L 246 222 L 222 196 Z', WHITE),
      path('M 84 284 H 224 L 252 326 L 214 372 L 242 418 L 226 468 H 134 C 102 468 84 450 84 418 Z', WHITE),
      path('M 226 168 C 140 176 108 128 128 88 C 152 42 214 74 238 160', { stroke: WHITE, width: 30 })),
    group({ at: tween([0, [0, 0]], [40, [0, 0]], [52, [12, 6]], [179, [12, 6]]), rotate: tween([0, 0], [40, 0], [52, 3], [179, 3]) },
      path('M 236 176 H 440 C 456 176 466 186 466 202 V 230 C 466 246 456 256 440 256 H 222 L 246 222 L 222 196 Z', WHITE),
      path('M 224 284 H 428 V 418 C 428 450 410 468 378 468 H 226 L 242 418 L 214 372 L 252 326 Z', WHITE),
      path('M 286 168 C 372 176 404 128 384 88 C 360 42 298 74 274 160', { stroke: WHITE, width: 30 })),
  ]),
  CraftProgress: still(47, [
    path('M 60 292 H 408 C 408 292 470 292 470 292 C 462 342 414 366 350 370 C 350 396 366 412 392 418 V 462 H 184 V 418 C 210 412 226 396 226 370 C 150 366 84 346 60 292 Z', WHITE),
    group(
      { at: [430, 236], rotate: tween([0, 34], [16, -26], [22, -20], [46, 34]) },
      path('M 0 0 L -186 0', { stroke: WHITE, width: 26 }),
      rect([-198, -4], [78, 128], 16, WHITE),
    ),
    ...[[-1, -120], [0, -96], [1, -132]].map(([x, y]) => group(
      { at: tween([16, [232 + x * 26, 270] as Vector], [34, [232 + x * 110, 270 + y] as Vector], [46, [232 + x * 110, 270 + y] as Vector]), opacity: tween([0, 0], [15, 0], [16, 1], [34, 0], [46, 0]) },
      circle([0, 0], 13, WHITE),
    )),
  ]),
  LastSeen: still(180, [
    ...arrowRing(180),
    group({ at: [MIDDLE, 262] },
      group({ rotate: linear([0, 0], [179, 360]) }, line('M 0 0 V -98', WHITE, 30)),
      group({ rotate: linear([0, 60], [179, 90]) }, line('M 0 0 V -66', WHITE, 30))),
  ]),
  ReadTime: still(180, [
    ...arrowRing(180),
    line('M 152 266 L 214 328 L 322 204', WHITE, 30, { start: 0, end: tween([0, 100], [60, 100], [61, 0], [90, 100], [179, 100]) }),
    line('M 262 324 L 270 332 L 380 206', WHITE, 30, { start: 0, end: tween([0, 100], [60, 100], [61, 0], [80, 0], [106, 100], [179, 100]) }),
  ]),
  Unlock: {
    width: 30,
    height: 30,
    duration: 120,
    nodes: [
      path(tween([0, 'M 10.5 14 V 7.5 C 10.5 1.5 19.5 1.5 19.5 7.5 V 8.5'], [24, 'M 10.5 14 V 10.5 C 10.5 4.5 19.5 4.5 19.5 10.5 V 14'], [90, 'M 10.5 14 V 10.5 C 10.5 4.5 19.5 4.5 19.5 10.5 V 14'], [119, 'M 10.5 14 V 7.5 C 10.5 1.5 19.5 1.5 19.5 7.5 V 8.5']), { stroke: BLACK, width: 2.4 }),
      rect([15, 19], [15, 12], 3.4, BLACK),
    ],
  },
  'auth/QrPlane': still(74, [
    group(
      { at: tween([0, [256, 256]], [36, [256, 240]], [73, [256, 256]]), scale: tween<number>([0, 3], [36, 3.12], [73, 3]) },
      group({ at: [-50, -51] }, path(EMBLEM, WHITE)),
    ),
  ]),
  'general/Flame': still(180, [
    path(flame(), WHITE),
  ]),
  'general/Fragment': still(120, [
    group(
      { at: [MIDDLE, 96], rotate: tween([0, 0], [20, -10], [45, 8], [70, -5], [95, 0], [119, 0]) },
      path('M 0 -40 C 12 -40 22 -36 30 -28 L 128 70 C 138 80 142 90 142 104 V 326 C 142 352 128 366 102 366 H -102 C -128 366 -142 352 -142 326 V 104 C -142 90 -138 80 -128 70 L -30 -28 C -22 -36 -12 -40 0 -40 Z M 0 24 C -18 24 -30 36 -30 54 C -30 72 -18 84 0 84 C 18 84 30 72 30 54 C 30 36 18 24 0 24 Z', WHITE),
    ),
  ]),
  'general/Mention': still(180, [
    circle([MIDDLE, MIDDLE], 74, { stroke: WHITE, width: 40 }),
    line('M 330 182 V 284 C 330 350 432 346 432 256 C 432 150 354 76 256 76 C 156 76 76 156 76 256 C 76 356 156 436 256 436 C 300 436 330 426 356 408', WHITE, 40, { start: 0, end: tween([0, 34], [50, 100], [179, 100]) }),
  ]),
  'general/PlayPause': {
    width: 320,
    height: 320,
    duration: 84,
    nodes: [
      ...playPauseBar(-1),
      ...playPauseBar(1),
    ],
  },
  'message/Eyes': still(120, [-1, 1].map((side) => group(
    { at: [MIDDLE + side * 104, MIDDLE], scale: tween<Vector>([0, [1, 1]], [52, [1, 1]], [57, [1, 0.1]], [62, [1, 1]], [119, [1, 1]]) },
    ellipse([0, 0], [78, 118], { stroke: WHITE, width: 28 }),
    circle(tween([0, [-28, 0]], [45, [-28, 0]], [62, [28, 0]], [108, [28, 0]], [119, [-28, 0]]), 38, WHITE),
  ))),
  'message/Typing': still(40, [0, 1, 2].map((index) => group(
    { at: [104 + index * 152, MIDDLE], ...pulse(index) },
    circle([0, 0], 56, WHITE),
  ))),
  'message/Writing': {
    width: 48,
    height: 60,
    duration: 60,
    nodes: [0, 1, 2].map((index) => circle(
      tween([0, [10 + index * 14, 36]], [8 + index * 8, [10 + index * 14, 36]], [18 + index * 8, [10 + index * 14, 29]], [28 + index * 8, [10 + index * 14, 36]], [59, [10 + index * 14, 36]]),
      3.4, BLACK,
    )),
  },

  // Calls
  'calls/CameraFlip': {
    width: 32,
    height: 32,
    duration: 40,
    nodes: [group(
      { at: [16, 16], rotate: tween([0, 0], [10, 180], [39, 180]) },
      line('M -10 -1.6 C -9 -7.2 -5 -10 0 -10 C 3 -10 5.6 -8.8 7.6 -6.6', WHITE, 2.2),
      line('M 10 1.6 C 9 7.2 5 10 0 10 C -3 10 -5.6 8.8 -7.6 6.6', WHITE, 2.2),
      path('M 9.8 -10.6 L 9.6 -3.6 L 3.4 -5.4 Z', { fill: WHITE, stroke: WHITE, width: 1 }),
      path('M -9.8 10.6 L -9.6 3.6 L -3.4 5.4 Z', { fill: WHITE, stroke: WHITE, width: 1 }),
    )],
  },
  'calls/HandFilled': { width: 60, height: 60, duration: 540, nodes: [group({ at: [30, 30] }, ...person(540, true))] },
  'calls/HandOutline': { width: 55, height: 55, duration: 720, nodes: [group({ at: [27.5, 27.5] }, ...person(720, false))] },
  'calls/Speaker': {
    width: 24,
    height: 24,
    duration: 34,
    nodes: crossedOut(
      [line('M 4 9.4 H 7.6 L 13.4 4.6 V 19.4 L 7.6 14.6 H 4 Z', WHITE, 1.8)],
      [
        line('M 9.6 7.8 L 13.4 4.6 V 11.4', WHITE, 1.8),
        line('M 13.4 16.8 V 19.4 L 7.6 14.6 H 4 V 9.4 H 6.2', WHITE, 1.8),
      ],
      'M 3.6 5 L 18.6 20', 1.8, [[2, 'whole'], [15, 'crossed'], [19, 'crossed'], [32, 'whole']],
    ),
  },
  'calls/VoiceAllowTalk': still(52, [group({ at: [MIDDLE, MIDDLE], scale: tween<number>([0, 7], [18, 9.6], [30, 9], [51, 9]) }, ...microphone(true, true))]),
  'calls/VoiceMini': {
    width: 60,
    height: 60,
    duration: 172,
    nodes: [group({ at: [30, 31] }, ...voice(true, [
      [0, 'raised'], [36, 'crossed'], [69, 'whole'], [99, 'crossed'], [135, 'raised'], [136, 'whole'], [172, 'raised'],
    ]))],
  },
  'calls/VoiceMuted': {
    width: 104,
    height: 114,
    duration: 29,
    nodes: [group({ at: [52, 58], scale: 2.4 }, ...voice(true, [[0, 'whole'], [12, 'crossed'], [17, 'crossed'], [28, 'whole']]))],
  },
  'calls/VoiceOutlined': {
    width: 55,
    height: 55,
    duration: 84,
    nodes: [group({ at: [27.5, 28.5] }, ...voice(false, [
      [0, 'raised'], [21, 'crossed'], [23, 'crossed'], [42, 'whole'], [44, 'whole'], [64, 'crossed'], [65, 'crossed'], [84, 'raised'],
    ]))],
  },
};

// For the picture of an inactive app
export const SLEEPING_OWL = still(1, [stage(owl({ eyes: 0.08 }))]);

function still(duration: number, nodes: Node[]): Animation {
  return { width: SIZE, height: SIZE, duration, nodes };
}

function stage(node: Node, transform: Parameters<typeof group>[0] = {}) {
  return group({ at: [MIDDLE, 276], ...transform }, node);
}

function magnifier(scale: number) {
  return group(
    { scale },
    path('M 52 52 L 118 118', { stroke: '#3B4358', width: 40 }),
    path('M 48 48 L 66 66', { stroke: '#9AA7BD', width: 24 }),
    circle([0, 0], 74, '#CFEAFF'),
    path('M -44 -6 C -42 -30 -26 -44 -4 -46', { stroke: WHITE, width: 14 }),
    circle([0, 0], 74, { stroke: '#5C6880', width: 18 }),
  );
}

function hat() {
  return group(
    { at: [0, -158], rotate: -4 },
    path('M -112 4 C -104 -84 -72 -98 0 -80 C 72 -98 104 -84 112 4 Z', '#4B5268'),
    path('M -114 6 C -112 -20 112 -20 114 6 Z', '#E5394B'),
    ellipse([0, 8], [184, 26], '#3B4155'),
  );
}

function partyHat() {
  return group(
    { at: [0, -160], rotate: 8 },
    path('M -62 8 L -4 -122 L 62 8 C 30 26 -30 26 -62 8 Z', { fill: { from: [0, -122], to: [0, 20], colors: ['#FF7AA2', '#FF4D7F'] } }),
    path('M -44 -34 C -16 -22 18 -22 42 -32 M -24 -78 C -8 -72 6 -72 16 -76', { stroke: '#FFD65C', width: 13 }),
    circle([-4, -122], 19, '#FFD65C'),
  );
}

function sunglasses() {
  return group(
    { at: [0, -60] },
    path('M -140 -34 H 140 C 140 34 112 56 74 56 C 40 56 18 34 10 -6 H -10 C -18 34 -40 56 -74 56 C -112 56 -140 34 -140 -34 Z', '#23283A'),
    path('M -108 -12 L -84 24 M -78 -12 L -58 18 M 44 -12 L 68 24', { stroke: '#59617D', width: 11 }),
  );
}

function note() {
  return group(
    { rotate: -5 },
    rect([0, 0], [150, 118], 14, WHITE),
    path('M -48 -30 H 48 M -48 0 H 48 M -48 30 H 8', { stroke: '#B7C6DB', width: 12 }),
  );
}

function cake() {
  return group(
    { at: [0, 128] },
    ellipse([0, 58], [152, 24], '#E3E8F2'),
    path('M -118 -18 V 44 C -118 74 118 74 118 44 V -18 Z', '#FFB3C7'),
    path('M -118 -18 C -118 -46 118 -46 118 -18 C 118 8 96 22 84 4 C 72 28 48 28 38 6 C 26 32 -2 32 -12 8 C -24 32 -50 28 -58 6 C -72 26 -96 16 -98 2 C -112 8 -118 -4 -118 -18 Z', WHITE),
    ...[-58, 0, 58].map((x, index) => group(
      { at: [x, -34] },
      rect([0, -20], [14, 48], 6, CONFETTI_COLORS[index + 1]),
      path(tween(
        ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((step) => [step * 30, step % 2
          ? 'M 0 -76 C 16 -58 15 -44 0 -42 C -13 -44 -12 -58 0 -76 Z'
          : 'M 0 -70 C 13 -58 16 -44 0 -42 C -16 -44 -14 -58 0 -70 Z'] as const),
      ), '#FFB23E'),
    )),
  );
}

function chain(color: string, scale: number) {
  return group(
    { scale, rotate: -45 },
    path('M -12 -26 H -44 C -80 -26 -80 26 -44 26 H -12', { stroke: color, width: 20 }),
    path('M 12 -26 H 44 C 80 -26 80 26 44 26 H 12', { stroke: color, width: 20 }),
    path('M -30 0 H 30', { stroke: color, width: 20 }),
  );
}

function key() {
  return group(
    {},
    circle([0, -104], 68, { stroke: '#F0A51E', width: 46 }),
    path('M 0 -40 V 188', { stroke: '#F0A51E', width: 46 }),
    path('M 4 176 H 62 M 4 112 H 46', { stroke: '#F0A51E', width: 36 }),
    path('M -58 -142 C -46 -166 -26 -176 0 -176', { stroke: '#FFE79C', width: 14 }),
    path('M -9 -28 V 180', { stroke: '#FFD65C', width: 12 }),
  );
}

function folderFront(colors: string[]) {
  return path('M 52 236 C 50 212 64 198 88 198 H 424 C 448 198 462 212 460 236 L 444 404 C 442 430 426 444 400 444 H 112 C 86 444 70 430 68 404 Z', {
    fill: { from: [256, 198], to: [256, 444], colors },
  });
}

function bubble(at: Vector, color: string, side: number, delay: number) {
  const tail = side < 0 ? 'M -52 44 L -64 92 L -6 52 Z' : 'M 52 44 L 64 92 L 6 52 Z';
  return group(
    { at, scale: tween<number>([0, 1], [delay + 10, 1], [delay + 24, 1.12], [delay + 40, 1], [179, 1]) },
    rect([0, 0], [174, 112], 44, color),
    path(tail, color),
    ...[-42, 0, 42].map((x, index) => circle(
      tween([0, [x, 0]], [delay + 20 + index * 8, [x, 0]], [delay + 30 + index * 8, [x, -16]], [delay + 40 + index * 8, [x, 0]], [179, [x, 0]]), 13, WHITE,
    )),
  );
}

function bubbleUp(index: number) {
  const x = 222 + (index * 37) % 74;
  return group(
    { at: loopKeys(index * 34, 180, [x, 90], [x + (index % 2 ? 40 : -40), 10]), opacity: loopFade(index * 34, 180) },
    circle([0, 0], 10 + (index % 3) * 6, '#A99CFA'),
  );
}

// A ring with an arrowhead at its end, turning a little
function arrowRing(duration: number): Node[] {
  return [group(
    { at: [MIDDLE, 262], rotate: tween([0, 0], [duration / 2, 20], [duration - 1, 0]) },
    line('M 178 70 C 148 146 78 194 0 194 C -106 194 -194 106 -194 0 C -194 -106 -106 -194 0 -194 C 96 -194 176 -126 192 -34', WHITE, 32),
    path('M 238 -46 L 194 24 L 138 -36 Z', { fill: WHITE, stroke: WHITE, width: 12 }),
  )];
}

function goldStar() {
  const outline = 'M 0 -172 C 14 -172 24 -164 30 -150 L 66 -70 L 152 -60 C 184 -56 194 -24 172 -2 L 108 58 L 126 144 C 132 174 104 194 78 180 L 0 136 L -78 180 C -104 194 -132 174 -126 144 L -108 58 L -172 -2 C -194 -24 -184 -56 -152 -60 L -66 -70 L -30 -150 C -24 -164 -14 -172 0 -172 Z';
  return group(
    {},
    path(outline, { fill: { from: [0, -172], to: [0, 184], colors: ['#FFE27A', '#FFC02E', '#F59A14'] } }),
    path('M -92 -34 C -76 -36 -52 -40 -42 -46 C -32 -54 -18 -86 -8 -108', { stroke: '#FFF6D1', width: 16 }),
  );
}

function sparkle(color: string, scale = 1) {
  return group({ scale }, path('M 0 -26 C 3 -8 8 -3 26 0 C 8 3 3 8 0 26 C -3 8 -8 3 -26 0 C -8 -3 -3 -8 0 -26 Z', color));
}

function sparkles(places: number[][], duration: number) {
  return places.map(([x, y, delay]) => group(
    { at: [x, y], scale: tween<number>([0, 0], [delay, 0], [delay + 16, 1.2], [delay + 34, 0], [duration - 1, 0]) },
    sparkle('#FFD65C'),
  ));
}

// The wallet's emblem as a flat drawing: a gem with a hexagonal crown, seen from the front
function gem([light, soft, base, deep, dark]: string[], duration: number): Node[] {
  const half = duration / 2;
  return [
    group(
      { at: tween([0, [MIDDLE, 262]], [half, [MIDDLE, 250]], [duration - 1, [MIDDLE, 262]]) },
      path('M -92 -148 H 92 L 176 -52 V 34 L 0 182 L -176 34 V -52 Z', { fill: base, stroke: base, width: 14 }),
      path('M -92 -148 H 92 L 60 -72 H -60 Z', light),
      path('M -92 -148 L -60 -72 L -176 -52 Z', soft),
      path('M 92 -148 L 60 -72 L 176 -52 Z', base),
      path('M -176 -52 L -60 -72 L -82 40 L -176 34 Z', base),
      path('M 176 -52 L 60 -72 L 82 40 L 176 34 Z', deep),
      path('M -60 -72 H 60 L 82 40 H -82 Z', soft),
      path('M -82 40 H 82 L 0 182 Z', deep),
      path('M -176 34 L -82 40 L 0 182 Z', base),
      path('M 176 34 L 82 40 L 0 182 Z', dark),
    ),
    ...sparkles([[118, 130, 10], [396, 118, Math.round(half)]], duration).map((node) => group({}, node)),
  ];
}

function confettiPiece(index: number) {
  const color = CONFETTI_COLORS[index % CONFETTI_COLORS.length];
  switch (index % 3) {
    case 0:
      return rect([0, 0], [24, 16], 4, color);
    case 1:
      return circle([0, 0], 10, color);
    default:
      return path('M -18 0 C -10 -16 -2 -16 2 0 C 6 14 14 14 20 0', { stroke: color, width: 9 });
  }
}

// Pieces that fly out of a point and fade. The angles spread evenly from `start` over `spread`, in radians.
function burst(
  count: number, delay: number, duration: number, [x, y]: Vector, distance: number, draw: (index: number) => Node,
  start = 0, spread = Math.PI * 2,
) {
  return Array.from({ length: count }, (_, index) => {
    const angle = start - (spread === Math.PI * 2 ? 0 : spread / 4) + (index / count) * spread;
    const reach = distance * (0.62 + ((index * 7) % 5) * 0.095);
    const end: Vector = [Math.round(x + Math.cos(angle) * reach), Math.round(y + Math.sin(angle) * reach)];
    return group({
      at: tween([0, [x, y]], [delay, [x, y]], [delay + duration * 0.6, end], [delay + duration, [end[0], end[1] + 24]]),
      rotate: tween([0, 0], [delay + duration, index % 2 ? 260 : -260]),
      opacity: tween([0, 0], [Math.max(delay - 1, 0) || 0.5, 0], [delay + 4, 1], [delay + duration * 0.6, 1], [delay + duration, 0]),
    }, draw(index));
  });
}

function confetti(count: number, width: number, delay: number, duration: number) {
  return Array.from({ length: count }, (_, index) => {
    const x = Math.round(((index * 0.618) % 1) * (width - 40)) + 20;
    const start = delay + (index * 5) % 40;
    return group({
      at: tween([0, [x, -30]], [start, [x, -30]], [duration + 20, [x + (index % 2 ? 40 : -40), 540]]),
      rotate: tween([0, 0], [duration + 20, index % 2 ? 540 : -540]),
    }, confettiPiece(index));
  });
}

function pulse(index: number) {
  const peak = 7 + index * 10;
  const keys = <T>(rest: T, active: T) => tween<T>([0, rest], [Math.max(peak - 9, 1), rest], [peak, active], [peak + 11, rest], [39, rest]);
  return { opacity: keys(0.45, 1), scale: keys<number>(0.8, 1.08) };
}

function hop(delay: number, duration: number, height: number): Animated<Vector> {
  return tween([0, [0, 0]], [delay + 8, [0, 0]], [delay + 28, [0, -height]], [delay + 48, [0, 0]], [duration - 1, [0, 0]]);
}

function loopKeys(delay: number, duration: number, from: Vector, to: Vector): Animated<Vector> {
  return linear([0, from], [delay || 1, from], [Math.min(delay + 80, duration - 1), to]);
}

function loopFade(delay: number, duration: number): Animated<number> {
  return linear([0, 0], [delay || 1, 0], [(delay || 1) + 14, 1], [Math.min(delay + 56, duration - 6), 1], [Math.min(delay + 80, duration - 1), 0]);
}

function wave(draw: (offset: number) => string, duration: number, height: number): Animated<string> {
  const quarter = (duration - 1) / 4;
  return tween(...[0, height, 0, -height, 0].map((offset, index) => [Math.round(index * quarter), draw(offset)] as const));
}

function flame(): Animated<string> {
  const shapes = [
    'M 256 60 C 276 130 356 176 388 262 C 428 372 356 456 256 456 C 156 456 84 372 124 262 C 136 230 156 204 176 182 C 184 210 196 226 216 236 C 212 170 226 108 256 60 Z',
    'M 284 76 C 288 144 350 184 392 272 C 432 378 356 456 256 456 C 156 456 88 380 118 274 C 126 240 140 210 156 190 C 172 214 188 228 212 232 C 218 172 244 120 284 76 Z',
    'M 232 70 C 268 128 352 164 390 254 C 426 366 356 456 256 456 C 156 456 80 366 122 252 C 138 222 166 200 192 178 C 194 206 204 224 222 238 C 208 176 212 116 232 70 Z',
  ];
  return tween(...[0, 1, 2, 0, 1, 2, 0].map((shape, index) => [Math.min(index * 30, 179), shapes[shape]] as const));
}

// Two halves of a triangle that part into the bars of a pause sign
function playPauseBar(side: number): Node[] {
  const play = side < 0
    ? 'M 112 87 L 112 233 L 162 204 L 162 116 Z'
    : 'M 162 116 L 162 204 L 238 160 L 238 160 Z';
  const pause = side < 0
    ? 'M 104 92 L 104 228 L 134 228 L 134 92 Z'
    : 'M 186 92 L 186 228 L 216 228 L 216 92 Z';
  return [path(tween([0, play], [41, pause], [83, play]), { fill: WHITE, stroke: WHITE, width: 20 })];
}

type VoiceState = 'whole' | 'crossed' | 'raised';

function voice(isFilled: boolean, states: (readonly [number, VoiceState])[]): Node[] {
  const show = (...visible: VoiceState[]) => switchKeys(states, (state) => (visible.includes(state) ? 1 : 0));
  const hasSlash = (state: VoiceState) => (state === 'crossed' ? 100 : 0);
  return [
    group({ opacity: show('whole') }, ...microphone(isFilled, true)),
    group({ opacity: show('crossed') }, ...microphone(isFilled, false)),
    group({ opacity: switchKeys(states, (state) => (state === 'crossed' ? 1 : 0)) }, line('M -14 -13 L 14 15', WHITE, 3, {
      start: 0, end: tween(...states.map(([frame, state]) => [frame, hasSlash(state)] as const)),
    })),
    group({ opacity: show('raised'), scale: 0.92 }, ...person(states[states.length - 1][0], isFilled, true)),
  ];
}

// Holds a value and changes it in the middle of the way to the next key
function switchKeys<T>(states: (readonly [number, T])[], mapper: (state: T) => number): Animated<number> {
  return linear(...states.flatMap(([frame, state], index) => {
    const next = states[index + 1];
    if (!next || next[0] - frame < 4) return [[frame, mapper(state)] as const];
    const middle = (frame + next[0]) / 2;
    return [[frame, mapper(state)], [middle - 1.5, mapper(state)], [middle + 1.5, mapper(next[1])]] as const;
  }));
}

function microphone(isFilled: boolean, isWhole: boolean): Node[] {
  const paint = isFilled ? { fill: WHITE } : { stroke: WHITE, width: 2.6 };
  const body = isFilled || isWhole ? [] : ['M -5.6 -6.4 V -1 C -5.6 6.4 3.6 6.8 5 1.6', 'M -4.8 -9.6 C -2.2 -14.6 5.6 -13.4 5.6 -7 V -1.8'];
  const holder = isWhole
    ? ['M -11.4 -1 C -11.4 14.4 11.4 14.4 11.4 -1']
    : ['M -11.4 -1 C -11.4 9.6 -1 12.8 6 9', 'M 11.4 -1 C 11.4 0.8 11 2.4 10.4 3.8'];
  return [
    ...(isWhole ? [rect([0, -4.4], isFilled ? [13.6, 20] : [11.2, 17.6], isFilled ? 6.8 : 5.6, paint)] : []),
    ...(isFilled && !isWhole ? [
      // The body with a gap along the slash
      path('M -6.8 -3 V -1.2 C -6.8 6.6 1.6 7.8 4.8 4.4 L 5 8.6 L -6.8 -3 Z', { fill: WHITE }),
      path('M -6.4 -9.8 C -4.6 -16.6 6.8 -16 6.8 -7.6 V 0.2 C 6.8 1.6 6.6 2.6 6.4 3.2 Z', { fill: WHITE }),
    ] : []),
    ...body.map((d) => line(d, WHITE, 2.6)),
    ...holder.map((d) => line(d, WHITE, isFilled ? 3 : 2.6)),
    line('M 0 10.6 V 15', WHITE, isFilled ? 3 : 2.6),
  ];
}

// Someone waving one arm; the first and last frames match, so the loop has no seam
function person(duration: number, isFilled: boolean, isStill = false): Node[] {
  const low = 'M -5.6 -1 C -10.6 -2.6 -13.8 -8 -14.4 -14.6';
  const high = 'M -5.6 -1 C -9.4 -4.4 -10.6 -10.6 -8.6 -17';
  const step = duration / 18;
  const arm = isStill ? low : tween(...Array.from({ length: 19 }, (_, index) => [
    Math.min(Math.round(index * step), duration - 1), index % 2 ? high : low,
  ] as const));
  return [
    line('M 5.6 -1 C 11 -0.6 14 5 14.4 13', WHITE, 2.8),
    line(arm, WHITE, 2.8),
    circle([0, -9], isFilled ? 5.6 : 4.8, isFilled ? WHITE : { stroke: WHITE, width: 2.4 }),
    path('M -6.4 -1.4 H 6.4 V 10 C 6.4 13.4 4.8 15 1.6 15 H -1.6 C -4.8 15 -6.4 13.4 -6.4 10 Z', isFilled ? WHITE : { stroke: WHITE, width: 2.4 }),
  ];
}

function crossedOut(
  whole: Node[], crossed: Node[], slash: string, width: number, states: (readonly [number, 'whole' | 'crossed'])[],
): Node[] {
  return [
    group({ opacity: switchKeys(states, (state) => (state === 'whole' ? 1 : 0)) }, ...whole),
    group({ opacity: switchKeys(states, (state) => (state === 'crossed' ? 1 : 0)) }, ...crossed),
    group({ opacity: switchKeys(states, (state) => (state === 'crossed' ? 1 : 0)) }, line(slash, WHITE, width, {
      start: 0, end: tween(...states.map(([frame, state]) => [frame, state === 'crossed' ? 100 : 0] as const)),
    })),
  ];
}
