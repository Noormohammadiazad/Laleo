// SPDX-License-Identifier: GPL-3.0-only

/* eslint-disable @stylistic/max-len -- Outlines read better on one line */

import type { Vector } from './lottie.ts';

import { getStarPoints, roundPolygon, roundStar } from './shapes.ts';

const GLYPH_BOX = 32;
const GOLD = ['#FFE27A', '#FFC02E', '#F08C12'];
const VIOLET = ['#6B93FF', '#976FFF', '#E46ACE'];

// The wallet's mark: a gem whose table is cut out. Also in `GramIcon.tsx`.
const GEM_POINTS: Vector[] = [[21, 0], [55, 0], [76, 24], [38, 63], [0, 24]];
export const GEM_PATH = roundPolygon(GEM_POINTS, [8, 8, 7, 6, 7]);
export const GEM_TABLE_PATH = roundPolygon([[27.5, 9], [48.5, 9], [57, 21], [38, 38], [19, 21]], [3.5, 3.5, 3, 3, 3]);

const LINE = `fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"`;
const SPARK = 'M0 -5C.6 -1.6 1.6 -.6 5 0C1.6 .6 .6 1.6 0 5C-.6 1.6 -1.6 .6 -5 0C-1.6 -.6 -.6 -1.6 0 -5Z';

// White glyphs for the list of what a tier brings
const TIER_GLYPHS: Record<string, string> = {
  Ads: `<path fill="#fff" d="M5 13C5 11.9 5.9 11 7 11H10L20 5.5C21.3 4.8 23 5.7 23 7.2V24.8C23 26.3 21.3 27.2 20 26.5L10 21H7C5.9 21 5 20.1 5 19Z"/>`
    + '<path fill="#fff" d="M9 22L10 27H13.5L12.7 23.6Z"/><path stroke="#fff" stroke-width="2.4" stroke-linecap="round" d="M26 12L30 20M30 12L26 20"/>',
  Ai: `<path fill="#fff" transform="translate(14 17) scale(2.2)" d="${SPARK}"/><path fill="#fff" transform="translate(25 8)" d="${SPARK}"/>`
    + `<path fill="#fff" transform="translate(26 25) scale(.7)" d="${SPARK}"/>`,
  Badge: `<path fill="#fff" d="${roundStar([16, 16.5], 13)}"/>`,
  Chats: '<path fill="#fff" d="M4 9A5 5 0 0 1 9 4H18A5 5 0 0 1 23 9V9.5H15A6 6 0 0 0 9 15.5V20.5L6 23C5.2 23.6 4 23 4 22Z"/>'
    + '<path fill="#fff" d="M11 16.5A4.5 4.5 0 0 1 15.5 12H24A4.5 4.5 0 0 1 28.5 16.5V27C28.5 28 27.3 28.6 26.5 28L23.5 25.5H15.5A4.5 4.5 0 0 1 11 21Z"/>',
  Effects: `<circle cx="15" cy="17" r="8" fill="#fff"/><path fill="#fff" transform="translate(26 7)" d="${SPARK}"/>`
    + `<path fill="#fff" transform="translate(5.5 6.5) scale(.8)" d="${SPARK}"/><path fill="#fff" transform="translate(27 26) scale(.8)" d="${SPARK}"/>`,
  Emoji: '<path fill="#fff" fill-rule="evenodd" d="M16 3.5A12.5 12.5 0 1 1 16 28.5A12.5 12.5 0 1 1 16 3.5M11.5 10.5A1.9 2.3 0 1 0 11.5 15.1A1.9 2.3 0 1 0 11.5 10.5'
    + 'M20.5 10.5A1.9 2.3 0 1 0 20.5 15.1A1.9 2.3 0 1 0 20.5 10.5M9.5 18C10.3 22 13 24 16 24C19 24 21.7 22 22.5 18Z"/>',
  File: '<path fill="#fff" fill-rule="evenodd" d="M7 7A4 4 0 0 1 11 3H18L26 11V25A4 4 0 0 1 22 29H11A4 4 0 0 1 7 25ZM16.5 13.5L11.5 18.5H15V24H18V18.5H21.5Z"/>',
  LastSeen: `<g ${LINE}><circle cx="16" cy="16" r="11.5"/><path d="M16 9V16L20.5 19"/></g>`,
  Limits: `<g ${LINE}><path d="M7 25V17M16 25V12M25 25V7"/><path d="M20.5 10.5L25 6L29.5 10.5"/></g>`,
  MessagePrivacy: '<path fill="#fff" fill-rule="evenodd" d="M9 5H23A5 5 0 0 1 28 10V19A5 5 0 0 1 23 24H13L7.5 28.2C6.5 29 5 28.3 5 27V23.5A5 5 0 0 1 4 20V10A5 5 0 0 1 9 5'
    + 'M12.7 13V11.9A3.3 3.3 0 0 1 19.3 11.9V13C20.2 13.2 20.7 14 20.7 14.9V17.3A2 2 0 0 1 18.7 19.3H13.3A2 2 0 0 1 11.3 17.3V14.9C11.3 14 11.8 13.2 12.7 13M14.5 13H17.5V11.9A1.5 1.5 0 0 0 14.5 11.9Z"/>',
  NoForwardsPrivacy: '<path fill="#fff" fill-rule="evenodd" d="M16 3L27 7V15C27 22 22.5 27 16 29.5C9.5 27 5 22 5 15V7ZM13.5 18.5V21L20.5 15.5L13.5 10V13C10.8 13.2 9.5 15.5 9.5 19.5C10.5 18.7 12 18.4 13.5 18.5"/>',
  Reactions: '<path fill="#fff" d="M16 27.5C8 22 4 17.5 4 12.3C4 8.3 7 5.5 10.5 5.5C12.8 5.5 14.9 6.7 16 8.8C17.1 6.7 19.2 5.5 21.5 5.5C25 5.5 28 8.3 28 12.3C28 17.5 24 22 16 27.5"/>',
  RichFormatting: `<g ${LINE}><path d="M7 8V6H19V8M13 6V22M10.5 22H15.5M21 14H27M21 20H27M7 27H27"/></g>`,
  Speed: '<path fill="#fff" d="M18.2 3.5C19 2.5 20.5 3.2 20.3 4.5L18.9 12.5H25C26.3 12.5 27 14 26.2 15L14 28.6C13.1 29.5 11.7 28.8 11.9 27.5L13.2 19H7C5.7 19 5 17.5 5.8 16.5Z"/>',
  Status: `<g ${LINE}><path d="M5 14H14L5 25H14M18 7H26L18 17H26"/></g>`,
  Stickers: '<path fill="#fff" fill-rule="evenodd" d="M10 4H22A6 6 0 0 1 28 10V18H23A5 5 0 0 0 18 23V28H10A6 6 0 0 1 4 22V10A6 6 0 0 1 10 4M11 11A1.6 2 0 1 0 11 15A1.6 2 0 1 0 11 11'
    + 'M20 11A1.6 2 0 1 0 20 15A1.6 2 0 1 0 20 11M10 17.5C10.5 20.5 12.5 22 15.5 22V19.8C13.7 19.8 12.5 19 12 17.5Z"/><path fill="#fff" d="M27.3 20.5H23A2.5 2.5 0 0 0 20.5 23V27.3Z"/>',
  Tags: '<path fill="#fff" fill-rule="evenodd" d="M4 8A4 4 0 0 1 8 4H15.5C16.6 4 17.6 4.4 18.3 5.2L27.6 14.5A4 4 0 0 1 27.6 20.2L20.2 27.6A4 4 0 0 1 14.5 27.6L5.2 18.3C4.4 17.6 4 16.6 4 15.5ZM10.5 8.2A2.3 2.3 0 1 0 10.5 12.8A2.3 2.3 0 1 0 10.5 8.2"/>',
  Todo: `<g ${LINE}><path d="M4 9L7 12L12 6M4 21L7 24L12 18M17 9H28M17 21H28"/></g>`,
  Translate: `<g ${LINE}><path d="M4 8H17M10.5 5V8M14.5 8C13 13 9 16.5 4.5 18M7 11C8.5 14 11 16 14 17.5"/><path d="M15.5 27L21.5 13L27.5 27M17.5 23H25.5"/></g>`,
  Video: '<path fill="#fff" fill-rule="evenodd" d="M16 3.5A12.5 12.5 0 1 1 16 28.5A12.5 12.5 0 1 1 16 3.5M13 10.8V21.2C13 22 13.9 22.5 14.6 22.1L22.6 16.9C23.2 16.5 23.2 15.5 22.6 15.1L14.6 9.9C13.9 9.5 13 10 13 10.8"/>',
  Voice: `<rect x="11.5" y="3.5" width="9" height="16" rx="4.5" fill="#fff"/><g ${LINE}><path d="M7 15.5C7 27 25 27 25 15.5M16 24V28.5"/></g>`,
};
// These two are drawn into slots of other sizes
const TIER_GLYPH_SIZES: Record<string, [number, number]> = { Emoji: [32, 33], Translate: [32, 33] };

// Fonts fill by winding, so the holes of a glyph run the other way
const SESSION_WINDOW = 'M8 5H24A5 5 0 0 1 29 10V22A5 5 0 0 1 24 27H8A5 5 0 0 1 3 22V10A5 5 0 0 1 8 5M8 7.6A2.4 2.4 0 0 0 5.6 10V11.2H26.4V10A2.4 2.4 0 0 0 24 7.6ZM5.6 13.8V22A2.4 2.4 0 0 0 8 24.4H24A2.4 2.4 0 0 0 26.4 22V13.8Z';

export function buildPictures(): Record<string, string> {
  return {
    'icons/star/GoldStar.svg': buildStar(88, 84, 41, GOLD),
    'icons/star/GoldStarFill.svg': buildStar(86, 82, 42, GOLD, true),
    'premium/PremiumStar.svg': buildStar(88, 84, 41, VIOLET),
    'premium/PremiumStarFill.svg': buildStar(86, 82, 42, VIOLET, true),
    ...Object.fromEntries(Object.entries(TIER_GLYPHS).map(([name, content]) => [
      `premium/Premium${name}.svg`, buildSvg(...(TIER_GLYPH_SIZES[name] || [GLYPH_BOX, GLYPH_BOX]), content),
    ])),

    'icons/gram/gram.svg': buildSvg(76, 64, `<path fill="#30a1f5" d="${GEM_PATH}"/><path fill="#fff" d="${GEM_TABLE_PATH}"/>`),
    'wallet-qr-logo.svg': buildSvg(76, 76, `<g transform="translate(0 6)"><path fill="#30a1f5" d="${GEM_PATH}"/>`
    + `<path fill="#fff" d="${GEM_TABLE_PATH}"/></g>`),

    // Marks of no company in particular; a pack can bring the real ones where their owners allow it
    'visa.svg': buildCard('#3B5BDB', '#22B8CF', '<path d="M17 38C24 28 30 48 37 38S50 28 57 38" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>'),
    'mastercard.svg': buildCard('#F76707', '#FFA94D', '<circle cx="24" cy="38" r="6" fill="#fff"/><circle cx="37" cy="38" r="6" fill="#fff" fill-opacity=".7"/>'
    + '<circle cx="50" cy="38" r="6" fill="#fff" fill-opacity=".4"/>'),
    'mir.svg': buildCard('#2B8A3E', '#69DB7C', '<path d="M18 44L26 32L34 44L42 32L50 44" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>'),
    'stripe-logo.svg': buildProcessor('#5F3DC4', 'M20 24H40M20 32H34'),
    'smartglocal-logo.svg': buildProcessor('#1C7ED6', 'M22 38L38 22'),

    'font-icons/star.svg': buildGlyph(roundStar([16, 16.6], 14)),
    'font-icons/star-outline.svg': buildGlyph(roundStar([16, 16.6], 14.5) + roundStar([16, 16.6], 11.3, true)),
    'font-icons/star-crossed.svg': buildGlyph(cutStar([16, 16.6], 14)
      + 'M4.86 4.565a1.278 1.278 0 0 1 1.808-1.806l22.56 22.55a1.278 1.278 0 0 1-1.808 1.806z'),
    'font-icons/stars-filled.svg': buildGlyph(`M16 2.667a13.333 13.333 0 1 1 0 26.666a13.333 13.333 0 1 1 0-26.666z${roundStar([16, 16.4], 8.8, true)}`),
    'font-icons/new-send.svg': buildGlyph('M5.7 4.6C4.3 3.9 2.8 5.2 3.2 6.7L5.3 13.5C5.5 14.2 6.1 14.7 6.8 14.8L18.2 15.7C18.6 15.7 18.6 16.3 18.2 16.3'
      + 'L6.8 17.2C6.1 17.3 5.5 17.8 5.3 18.5L3.2 25.3C2.8 26.8 4.3 28.1 5.7 27.4L28.3 17.8C29.9 17.1 29.9 14.9 28.3 14.2Z'),
    'font-icons/fragment.svg': buildGlyph('M16 2.5C16.9 2.5 17.7 2.8 18.3 3.4L25.3 9.9C26.1 10.6 26.5 11.6 26.5 12.6V25.5A4 4 0 0 1 22.5 29.5H9.5A4 4 0 0 1 5.5 25.5V12.6'
      + 'C5.5 11.6 5.9 10.6 6.7 9.9L13.7 3.4C14.3 2.8 15.1 2.5 16 2.5ZM16 7.5A2.5 2.5 0 0 0 16 12.5A2.5 2.5 0 0 0 16 7.5Z'),
    'font-icons/coin.svg': buildGlyph(`M16 2.7a13.3 13.3 0 1 1 0 26.6a13.3 13.3 0 1 1 0-26.6zM16 5.5a10.5 10.5 0 1 0 0 21a10.5 10.5 0 1 0 0-21z`
      + 'M16 9.2L21.4 16L16 22.8L10.6 16Z'),
    'font-icons/gram.svg': buildGlyph(place(GEM_POINTS, [8, 8, 7, 6, 7])
      + place([[27.5, 9], [48.5, 9], [57, 21], [38, 38], [19, 21]], [3.5, 3.5, 3, 3, 3], true)),
    'font-icons/gram-outline.svg': buildGlyph(place(GEM_POINTS, [8, 8, 7, 6, 7])
      + place([[24, 6.5], [52, 6.5], [67.5, 24.5], [38, 54.5], [8.5, 24.5]], [4, 4, 4, 3, 4], true)
      + place([[29, 15], [47, 15], [53, 22], [38, 35], [23, 22]], 2.5)),
    'font-icons/device/weba.svg': buildGlyph(`${SESSION_WINDOW}M10 17H22V19.6H10Z`),
    'font-icons/device/webk.svg': buildGlyph(`${SESSION_WINDOW}M10 16H16V22H10ZM18.5 16H22V18.2H18.5ZM18.5 19.8H22V22H18.5Z`),
  };
}

export const APP_ICON_GEM = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256"><defs>`
  + '<linearGradient id="a" x2="0" y2="1"><stop stop-color="#5CB8FF"/><stop offset="1" stop-color="#1B7FE8"/></linearGradient></defs>'
  + `<rect width="256" height="256" rx="58" fill="url(#a)"/><g transform="translate(57 74) scale(1.87)"><path fill="#fff" fill-rule="evenodd" d="${GEM_PATH}${GEM_TABLE_PATH}"/></g></svg>`;

// What a chat's AI provider dialog shows until a backend names one: a mind of light, of no company
export const AI_PROVIDER = '<svg xmlns="http://www.w3.org/2000/svg" width="396" height="396" viewBox="0 0 396 396"><defs>'
  + '<radialGradient id="a" cx=".36" cy=".3" r=".8"><stop stop-color="#D9CCFF"/><stop offset=".45" stop-color="#8F7FF7"/><stop offset="1" stop-color="#3B2BA8"/></radialGradient>'
  + '<linearGradient id="b" x2="1" y2="1"><stop stop-color="#7FE3FF"/><stop offset="1" stop-color="#FF9BD2"/></linearGradient></defs>'
  + '<circle cx="198" cy="198" r="126" fill="url(#a)"/>'
  + '<g fill="none" stroke="url(#b)" stroke-width="10" stroke-linecap="round"><ellipse cx="198" cy="198" rx="176" ry="62" transform="rotate(-24 198 198)" stroke-dasharray="560 260" stroke-dashoffset="-40"/>'
  + '<path d="M130 176L176 140L232 158L268 214L214 262L148 244ZM176 140L214 262M232 158L148 244" stroke="#fff" stroke-opacity=".75" stroke-width="6"/></g>'
  + '<g fill="#fff"><circle cx="130" cy="176" r="11"/><circle cx="176" cy="140" r="13"/><circle cx="232" cy="158" r="11"/><circle cx="268" cy="214" r="13"/><circle cx="214" cy="262" r="11"/><circle cx="148" cy="244" r="13"/></g>'
  + `<path fill="#FFE27A" transform="translate(318 88) scale(6)" d="${SPARK}"/><path fill="#fff" transform="translate(76 318) scale(4)" d="${SPARK}"/></svg>`;

// Two windows of the app, the front one asleep; the owl of the default animations goes into `content`
export function buildInactivePicture(content: string) {
  return '<svg xmlns="http://www.w3.org/2000/svg" width="682" height="524" viewBox="0 0 682 524">'
    + '<rect x="92" y="16" width="500" height="380" rx="30" fill="#C9D3E3"/><rect x="24" y="60" width="634" height="440" rx="34" fill="#fff"/>'
    + '<path d="M58 60H624A34 34 0 0 1 658 94V122H24V94A34 34 0 0 1 58 60" fill="#DCE4F0"/>'
    + '<circle cx="62" cy="91" r="10" fill="#FF7A7A"/><circle cx="94" cy="91" r="10" fill="#FFC857"/><circle cx="126" cy="91" r="10" fill="#6BD28A"/>'
    + '<rect x="170" y="78" width="340" height="26" rx="13" fill="#fff"/>'
    + `<g transform="translate(196 142) scale(.68)">${content}</g>`
    + '<g fill="none" stroke="#8F7FF7" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"><path d="M500 214H546L500 268H546"/>'
    + '<path d="M566 158H596L566 194H596" stroke-width="10"/></g></svg>';
}

// Half of a phone, cut at the edge of the picture
export function buildDeviceFrame(isBottom: boolean) {
  const outline = (inset: number, width: number, radius: number, attributes: string) => (
    `<rect x="${198 + inset}" y="${38 + inset}" width="${844 - 2 * inset}" height="2000" rx="${radius}" fill="none" stroke="#000" stroke-width="${width}"${attributes}/>`
  );
  return '<svg xmlns="http://www.w3.org/2000/svg" width="1240" height="1240" viewBox="0 0 1240 1240">'
    + `<g${isBottom ? ' transform="translate(0 1240) scale(1 -1)"' : ''}>${outline(7, 14, 143, ' stroke-opacity=".52"')}${outline(23, 18, 127, '')}`
    + `${isBottom ? '' : '<rect x="530" y="92" width="180" height="30" rx="15"/>'}</g></svg>`;
}

function buildSvg(width: number, height: number, content: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${content}</svg>\n`;
}

function buildGlyph(d: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${GLYPH_BOX}" height="${GLYPH_BOX}"><path d="${d}"/></svg>\n`;
}

function buildStar(width: number, height: number, radius: number, colors: string[], isPlain?: boolean) {
  const center: Vector = [width / 2, height / 2 + radius * 0.07];
  const stops = colors.map((color, index) => `<stop offset="${index / (colors.length - 1)}" stop-color="${color}"/>`).join('');
  const shine = isPlain ? '' : `<path fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.5" d="${roundStar(center, radius - 1.5)}"/>`
    + `<path fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="4" stroke-linecap="round" d="M${center[0] - radius * 0.52} ${center[1] - radius * 0.2}`
    + `L${center[0] - radius * 0.28} ${center[1] - radius * 0.26}L${center[0] - radius * 0.12} ${center[1] - radius * 0.56}"/>`;
  return buildSvg(width, height, `<defs><linearGradient id="a" x1=".1" y1="0" x2=".9" y2="1">${stops}</linearGradient></defs>`
    + `<path fill="url(#a)" d="${roundStar(center, radius)}"/>${shine}`);
}

function buildCard(from: string, to: string, mark: string) {
  return buildSvg(88, 56, `<defs><linearGradient id="a" x2="1" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>`
    + `<rect width="88" height="56" rx="8" fill="url(#a)"/><rect x="12" y="11" width="15" height="11" rx="3" fill="#FFE8A3"/>${mark}`);
}

function buildProcessor(color: string, mark: string) {
  return buildSvg(60, 60, `<rect width="60" height="60" fill="${color}"/><path d="M30 9L47 15V29C47 40 40 47 30 51C20 47 13 40 13 29V15Z" fill="#fff"/>`
    + `<path d="${mark}" stroke="${color}" stroke-width="4" stroke-linecap="round"/>`);
}

// The gem, from its box of 76 by 63 into a glyph's
function place(points: Vector[], radius: number | number[], isReversed?: boolean) {
  const factor = 0.36;
  const move = ([x, y]: Vector): Vector => [16 + (x - 38) * factor, 16.5 + (y - 31.5) * factor];
  const size = typeof radius === 'number' ? radius * factor : radius.map((value) => value * factor);
  return roundPolygon(points.map(move), size, isReversed);
}

// The star without a band along the falling diagonal
function cutStar(center: Vector, radius: number) {
  const points = getStarPoints(center, radius * 0.94, radius * 0.56);
  const gap = 2.7;
  return [1, -1].map((side) => {
    const getDepth = ([x, y]: Vector) => side * (x - y + 2.2) / Math.SQRT2 - gap;
    const kept = points.flatMap((point, index) => {
      const next = points[(index + 1) % points.length];
      const [depth, nextDepth] = [getDepth(point), getDepth(next)];
      const share = depth / (depth - nextDepth);
      const crossing: Vector[] = depth * nextDepth < 0
        ? [[point[0] + (next[0] - point[0]) * share, point[1] + (next[1] - point[1]) * share]] : [];
      return [...(depth >= 0 ? [point] : []), ...crossing];
    });
    return roundPolygon(kept, 0.9);
  }).join('');
}
