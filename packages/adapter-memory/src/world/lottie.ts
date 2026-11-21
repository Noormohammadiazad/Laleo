// SPDX-License-Identifier: GPL-3.0-only

import { createRandom } from '../random';

const FRAME_RATE = 60;
const FRAME_COUNT = 120;
const CANVAS_SIZE = 512;
const CENTER = CANVAS_SIZE / 2;
const EASE = { i: { x: [0.4, 0.4, 0.4], y: [1, 1, 1] }, o: { x: [0.6, 0.6, 0.6], y: [0, 0, 0] } };

// An original animated sticker: a breathing disc with an orbiting dot, colored per sticker. It exercises the Lottie
// pipeline end to end without shipping anyone's artwork.
export function buildStickerAnimation(seed: number) {
  const random = createRandom(seed);
  const hue = random.int(0, 359);
  const discColor = hslToUnitRgb(hue, 0.72, 0.58);
  const dotColor = hslToUnitRgb((hue + 150) % 360, 0.8, 0.62);

  return {
    v: '5.7.4',
    fr: FRAME_RATE,
    ip: 0,
    op: FRAME_COUNT,
    w: CANVAS_SIZE,
    h: CANVAS_SIZE,
    nm: 'fixture-sticker',
    ddd: 0,
    assets: [],
    layers: [
      buildLayer(1, 'dot', {
        r: animated([[0, [0]], [FRAME_COUNT, [360]]]),
        p: still([CENTER, CENTER, 0]),
      }, buildEllipse([0, -170], 70, dotColor)),
      buildLayer(2, 'disc', {
        r: still(0),
        p: still([CENTER, CENTER, 0]),
        s: animated([[0, [86, 86, 100]], [FRAME_COUNT / 2, [100, 100, 100]], [FRAME_COUNT, [86, 86, 100]]]),
      }, buildEllipse([0, 0], 300, discColor)),
    ],
  };
}

function buildLayer(index: number, name: string, transform: Record<string, unknown>, shape: unknown) {
  return {
    ddd: 0,
    ind: index,
    ty: 4,
    nm: name,
    sr: 1,
    ks: {
      o: still(100),
      a: still([0, 0, 0]),
      s: still([100, 100, 100]),
      ...transform,
    },
    ao: 0,
    shapes: [shape],
    ip: 0,
    op: FRAME_COUNT,
    st: 0,
    bm: 0,
  };
}

function buildEllipse(position: number[], size: number, color: number[]) {
  return {
    ty: 'gr',
    nm: 'group',
    it: [
      { ty: 'el', nm: 'ellipse', p: still(position), s: still([size, size]) },
      {
        ty: 'fl', nm: 'fill', c: still([...color, 1]), o: still(100), r: 1,
      },
      {
        ty: 'tr', p: still([0, 0]), a: still([0, 0]), s: still([100, 100]), r: still(0), o: still(100),
      },
    ],
  };
}

function still(value: number | number[]) {
  return { a: 0, k: value };
}

function animated(keyframes: [number, number[]][]) {
  return {
    a: 1,
    k: keyframes.map(([time, value], index) => (
      index === keyframes.length - 1 ? { t: time, s: value } : { t: time, s: value, ...EASE }
    )),
  };
}

function hslToUnitRgb(hue: number, saturation: number, lightness: number) {
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const segment = hue / 60;
  const secondary = chroma * (1 - Math.abs((segment % 2) - 1));
  const [red, green, blue] = segment < 1 ? [chroma, secondary, 0]
    : segment < 2 ? [secondary, chroma, 0]
      : segment < 3 ? [0, chroma, secondary]
        : segment < 4 ? [0, secondary, chroma]
          : segment < 5 ? [secondary, 0, chroma]
            : [chroma, 0, secondary];
  const offset = lightness - chroma / 2;
  return [red + offset, green + offset, blue + offset].map((value) => Math.round(value * 1000) / 1000);
}
