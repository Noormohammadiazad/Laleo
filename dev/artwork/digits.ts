// SPDX-License-Identifier: GPL-3.0-only

import { brotliCompressSync, constants } from 'node:zlib';

type Glyph = { width: number; outline: string };
type Point = { x: number; y: number; isOnCurve: boolean };
type Table = { tag: string; data: Buffer };

const FAMILY = 'Numbers Rounded';
// Implied points of the source lie on halves of its units
const SCALE = 2;
const UNITS_PER_EM = 1000 * SCALE;
const ASCENT = 1011 * SCALE;
const DESCENT = 353 * SCALE;
const WEIGHT = 800;
const SFNT_VERSION = 0x00010000;
const WOFF2_SIGNATURE = 0x774F4632;
const WOFF2_HEADER_SIZE = 48;
const WOFF2_CUSTOM_TAG = 63;
const WOFF2_NO_GLYPH_TRANSFORM = 3 << 6;
const HEAD_MAGIC = 0x5F0F3CF5;
const WINDOWS_ENGLISH = 0x0409;
const RE_COMMAND = /([MLQZ])([^MLQZ]*)/g;

// Outlines of Nunito ExtraBold, with y going up. The font built from them stays under the SIL Open Font License.
const GLYPHS: Record<string, Glyph> = {
  0: {
    width: 600,
    outline: 'M300,-11Q172,-11,104.5,84.5Q37,180,37,355Q37,472,67.5,552.5Q98,633,156.5,674.5Q215,716,300,716'
      + 'Q429,716,496,623.5Q563,531,563,355Q563,238,532.5,156.5Q502,75,444,32Q386,-11,300,-11ZM300,115'
      + 'Q358,115,386,172.5Q414,230,414,355Q414,480,386,535Q358,590,300,590Q242,590,214,535Q186,480,186,355'
      + 'Q186,230,214,172.5Q242,115,300,115Z',
  },
  1: {
    width: 600,
    outline: 'M157,0Q125,0,108,17Q91,34,91,64Q91,95,108,111Q125,127,157,127L258,127L258,578L331,578L185,489'
      + 'Q162,475,142.5,478Q123,481,109,495Q95,509,90.5,528.5Q86,548,94,567.5Q102,587,124,601L263,685'
      + 'Q284,698,305.5,706Q327,714,348,714Q378,714,395.5,698.5Q413,683,413,651L413,127L504,127Q535,127,552,111'
      + 'Q569,95,569,64Q569,33,552,16.5Q535,0,504,0Z',
  },
  2: {
    width: 600,
    outline: 'M138,0Q101,0,83.5,17.5Q66,35,66,69Q66,91,77,110Q88,129,107,149L295,347Q337,392,355.5,427Q374,462,374,497'
      + 'Q374,541,345.5,564Q317,587,263,587Q234,587,203.5,578.5Q173,570,140,551Q118,539,99.5,542.5Q81,546,68,559.5'
      + 'Q55,573,51,592Q47,611,55,630Q63,649,85,662Q129,689,181,702.5Q233,716,284,716Q363,716,417,692.5'
      + 'Q471,669,499,624Q527,579,527,514Q527,472,514,432Q501,392,473.5,351.5Q446,311,401,265L226,87L226,127L497,127'
      + 'Q529,127,545.5,111Q562,95,562,64Q562,33,545.5,16.5Q529,0,497,0Z',
  },
  3: {
    width: 600,
    outline: 'M283,-11Q230,-11,175.5,1.5Q121,14,81,37Q55,51,45.5,70.5Q36,90,38.5,109Q41,128,54,142.5Q67,157,87.5,161'
      + 'Q108,165,133,153Q172,134,207,126Q242,118,277,118Q317,118,344,128.5Q371,139,385,159Q399,179,399,209'
      + 'Q399,251,370,272Q341,293,285,293L226,293Q193,293,175.5,309.5Q158,326,158,355Q158,385,175.5,401.5'
      + 'Q193,418,226,418L270,418Q304,418,327.5,428.5Q351,439,364.5,458Q378,477,378,505Q378,545,350.5,566'
      + 'Q323,587,271,587Q239,587,208,579.5Q177,572,141,553Q119,542,100,546Q81,550,68.5,564Q56,578,52.5,596.5'
      + 'Q49,615,57.5,634Q66,653,89,665Q132,690,182.5,703Q233,716,285,716Q361,716,415,693Q469,670,498,627.5'
      + 'Q527,585,527,525Q527,484,511,450Q495,416,466.5,392.5Q438,369,397,359L397,372Q468,360,508,313Q548,266,548,195'
      + 'Q548,132,516,85.5Q484,39,424.5,14Q365,-11,283,-11Z',
  },
  4: {
    width: 600,
    outline: 'M410,-9Q374,-9,353.5,11Q333,31,333,69L333,126L109,126Q72,126,50,142.5Q28,159,28,193Q28,213,37,234'
      + 'Q46,255,69,286L328,663Q345,688,366,701Q387,714,414,714Q446,714,465.5,694.5Q485,675,485,636L485,248L522,248'
      + 'Q555,248,572,232.5Q589,217,589,187Q589,158,572.5,142Q556,126,522,126L485,126L485,69Q485,31,465.5,11'
      + 'Q446,-9,410,-9ZM333,248L333,523L362,523L149,210L149,248Z',
  },
  5: {
    width: 600,
    outline: 'M301,-11Q250,-11,196,2Q142,15,97,41Q74,54,65.5,73Q57,92,60.5,112Q64,132,76.5,146.5Q89,161,108.5,165'
      + 'Q128,169,152,156Q187,138,223.5,128Q260,118,298,118Q336,118,363,131Q390,144,404,167Q418,190,418,221'
      + 'Q418,269,387.5,298Q357,327,305,327Q279,327,252.5,318.5Q226,310,198,289Q188,281,172,274Q156,267,138,267'
      + 'Q107,267,92,281.5Q77,296,77,324L77,638Q77,671,94.5,688Q112,705,144,705L465,705Q498,705,515,688.5'
      + 'Q532,672,532,641Q532,611,515,594.5Q498,578,465,578L226,578L226,387L188,387Q213,418,254,435Q295,452,344,452'
      + 'Q411,452,461,423.5Q511,395,539,344Q567,293,567,226Q567,156,535,102.5Q503,49,443,19Q383,-11,301,-11Z',
  },
  6: {
    width: 600,
    outline: 'M327,-11Q237,-11,174,31Q111,73,78,152Q45,231,45,343Q45,432,66.5,501Q88,570,128,618Q168,666,226.5,691'
      + 'Q285,716,358,716Q401,716,445,704Q489,692,527,668Q547,658,554.5,639.5Q562,621,559,602Q556,583,544,568.5'
      + 'Q532,554,513.5,549.5Q495,545,471,556Q440,573,411.5,580Q383,587,356,587Q303,587,266,563Q229,539,210.5,491'
      + 'Q192,443,192,372L192,307L178,307Q187,355,211.5,388.5Q236,422,274,440Q312,458,358,458Q418,458,464.5,428.5'
      + 'Q511,399,538,347.5Q565,296,565,230Q565,160,535,105.5Q505,51,451.5,20Q398,-11,327,-11ZM319,110'
      + 'Q350,110,373.5,124Q397,138,409.5,164Q422,190,422,224Q422,258,409.5,283.5Q397,309,373.5,323.5Q350,338,319,338'
      + 'Q288,338,264.5,323.5Q241,309,228,283.5Q215,258,215,224Q215,190,228,164Q241,138,264.5,124Q288,110,319,110Z',
  },
  7: {
    width: 600,
    outline: 'M175,-9Q146,-9,128,4.5Q110,18,107,40Q104,62,119,89L408,625L408,577L106,577Q73,577,56,593.5Q39,610,39,641'
      + 'Q39,672,56,688.5Q73,705,106,705L487,705Q519,705,539.5,688Q560,671,560,640Q560,613,552.5,593Q545,573,533,550'
      + 'L263,41Q249,15,228,3Q207,-9,175,-9Z',
  },
  8: {
    width: 600,
    outline: 'M300,-11Q216,-11,156,13Q96,37,64,82.5Q32,128,32,192Q32,242,52.5,281Q73,320,109,344Q145,368,190,374'
      + 'L190,348'
      + 'Q127,362,88.5,409.5Q50,457,50,524Q50,584,80.5,627Q111,670,167.5,693Q224,716,300,716Q377,716,433,693'
      + 'Q489,670,520,627Q551,584,551,524Q551,479,533.5,442Q516,405,484.5,381Q453,357,412,350L412,374'
      + 'Q481,364,524.5,315Q568,266,568,192Q568,128,536,82.5Q504,37,444,13Q384,-11,300,-11ZM300,108Q362,108,394,132'
      + 'Q426,156,426,203Q426,250,394,273.5Q362,297,300,297Q238,297,206,273.5Q174,250,174,203Q174,156,206,132'
      + 'Q238,108,300,108ZM300,416Q334,416,358.5,427Q383,438,395.5,459Q408,480,408,507Q408,549,379.5,573'
      + 'Q351,597,300,597Q249,597,221,573Q193,549,193,507Q193,465,221,440.5Q249,416,300,416Z',
  },
  9: {
    width: 600,
    outline: 'M242,-11Q199,-11,155,1Q111,13,73,37Q53,47,45.5,65.5Q38,84,41,103Q44,122,56,136.5Q68,151,86.5,155.5'
      + 'Q105,160,129,149Q160,132,188.5,125Q217,118,244,118Q297,118,334,142Q371,166,389.5,214.5Q408,263,408,333'
      + 'L408,398L422,398Q414,351,389,317Q364,283,326,265Q288,247,242,247Q183,247,136,276.5Q89,306,62,358'
      + 'Q35,410,35,475Q35,545,65,599.5Q95,654,149,685Q203,716,273,716Q364,716,426.5,674.5Q489,633,522,553.5'
      + 'Q555,474,555,362Q555,273,533.5,204Q512,135,472,87Q432,39,373.5,14Q315,-11,242,-11ZM282,368'
      + 'Q313,368,336.5,382.5Q360,397,373,423Q386,449,386,482Q386,516,373,542Q360,568,336.5,582Q313,596,282,596'
      + 'Q251,596,228,582Q205,568,191.5,542Q178,516,178,482Q178,449,191.5,423Q205,397,228,382.5Q251,368,282,368Z',
  },
  '+': {
    width: 600,
    outline: 'M300,31Q274,31,260,45.5Q246,60,246,86L246,235L100,235Q75,235,61,248.5Q47,262,47,287Q47,312,61,325.5'
      + 'Q75,339,100,339L246,339L246,482Q246,509,260,523Q274,537,301,537Q327,537,340.5,523Q354,509,354,482L354,339'
      + 'L500,339Q526,339,539.5,325.5Q553,312,553,287Q553,262,539.5,248.5Q526,235,500,235L354,235L354,86'
      + 'Q354,60,340.5,45.5Q327,31,300,31Z',
  },
  '-': {
    width: 440,
    outline: 'M117,209Q92,209,74.5,226Q57,243,57,268Q57,294,74.5,311Q92,328,117,328L323,328Q348,328,365.5,311'
      + 'Q383,294,383,268Q383,243,365.5,226Q348,209,323,209Z',
  },
};

const NAMES: [id: number, value: string][] = [
  [0, 'Copyright 2014 The Nunito Project Authors (https://github.com/googlefonts/nunito)'],
  [1, FAMILY],
  [2, 'Regular'],
  [4, FAMILY],
  [5, 'Version 1.0'],
  [6, FAMILY.replace(' ', '')],
  [10, 'Digits, plus and minus of Nunito ExtraBold'],
  [13, 'This Font Software is licensed under the SIL Open Font License, Version 1.1.'],
  [14, 'https://scripts.sil.org/OFL'],
];

// A WOFF2 font with the few characters a counter needs
export function buildDigitsFont() {
  const characters = Object.keys(GLYPHS).sort();
  const contours = characters.map((character) => parseOutline(GLYPHS[character].outline));
  const points = contours.map((glyph) => glyph.flat());
  // The first glyph stands for missing characters and is empty
  const glyphs = [Buffer.alloc(0), ...contours.map(buildGlyph)];
  const widths = [UNITS_PER_EM / 2, ...characters.map((character) => GLYPHS[character].width * SCALE)];
  const bearings = [0, ...points.map((list) => Math.min(...list.map(({ x }) => x)))];
  const all = points.flat();
  const box = [
    Math.min(...all.map(({ x }) => x)), Math.min(...all.map(({ y }) => y)),
    Math.max(...all.map(({ x }) => x)), Math.max(...all.map(({ y }) => y)),
  ];

  let offset = 0;
  const offsets = [0, ...glyphs.map((glyph) => (offset += glyph.length))];

  return packWoff2([
    { tag: 'OS/2', data: buildOs2(characters, widths) },
    { tag: 'cmap', data: buildCmap(characters) },
    { tag: 'glyf', data: Buffer.concat(glyphs) },
    { tag: 'head', data: u16(1, 0, 1, 0, 0, 0, HEAD_MAGIC >>> 16, HEAD_MAGIC & 0xFFFF, 3, UNITS_PER_EM,
      0, 0, 0, 0, 0, 0, 0, 0, ...box, 0, 8, 2, 1, 0) },
    { tag: 'hhea', data: u16(1, 0, ASCENT, -DESCENT, 0, Math.max(...widths), box[0], 0, box[2],
      1, 0, 0, 0, 0, 0, 0, 0, glyphs.length) },
    { tag: 'hmtx', data: u16(...widths.flatMap((width, index) => [width, bearings[index]])) },
    { tag: 'loca', data: u16(...offsets.flatMap((value) => [value >>> 16, value & 0xFFFF])) },
    { tag: 'maxp', data: u16(1, 0, glyphs.length, Math.max(...points.map((list) => list.length)),
      Math.max(...contours.map((list) => list.length)), 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0) },
    { tag: 'name', data: buildNames() },
    { tag: 'post', data: u16(3, 0, 0, 0, -100 * SCALE, 50 * SCALE, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0) },
  ]);
}

function parseOutline(outline: string) {
  const contours: Point[][] = [];
  for (const [, command, rest] of outline.matchAll(RE_COMMAND)) {
    const values = rest ? rest.split(',').map((value) => Math.round(Number(value) * SCALE)) : [];
    if (command === 'M') contours.push([]);
    const contour = contours[contours.length - 1];
    for (let index = 0; index < values.length; index += 2) {
      contour.push({ x: values[index], y: values[index + 1], isOnCurve: index === values.length - 2 });
    }
  }
  return contours.map((contour) => {
    const [first] = contour;
    const last = contour[contour.length - 1];
    return last.x === first.x && last.y === first.y ? contour.slice(0, -1) : contour;
  });
}

function buildGlyph(contours: Point[][]) {
  const points = contours.flat();
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  let end = -1;
  const body = Buffer.concat([
    u16(contours.length, Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)),
    u16(...contours.map((contour) => (end += contour.length)), 0),
    Buffer.from(points.map(({ isOnCurve }) => Number(isOnCurve))),
    u16(...xs.map((x, index) => x - (index ? xs[index - 1] : 0))),
    u16(...ys.map((y, index) => y - (index ? ys[index - 1] : 0))),
  ]);
  return pad(body);
}

// Format 4, with one segment per character
function buildCmap(characters: string[]) {
  const codes = [...characters.map((character) => character.charCodeAt(0)), 0xFFFF];
  const segments = codes.length;
  const selector = Math.floor(Math.log2(segments));
  const range = 2 ** (selector + 1);
  const deltas = codes.map((code, index) => (code === 0xFFFF ? 1 : index + 1 - code));
  const table = u16(
    segments * 2, range, selector, segments * 2 - range, ...codes, 0, ...codes, ...deltas, ...codes.map(() => 0),
  );
  return Buffer.concat([u16(0, 1, 3, 1, 0, 12), u16(4, table.length + 6, 0), table]);
}

function buildOs2(characters: string[], widths: number[]) {
  const average = Math.round(widths.reduce((sum, width) => sum + width, 0) / widths.length);
  const script = [1300, 1200, 0, 150, 1300, 1200, 0, 900, 100, 500];
  return Buffer.concat([
    u16(4, average, WEIGHT, 5, 0, ...script, 0),
    Buffer.alloc(10),
    u16(0, 1, 0, 0, 0, 0, 0, 0),
    Buffer.from('LALE'),
    u16(0x40, characters[0].charCodeAt(0), characters[characters.length - 1].charCodeAt(0),
      ASCENT, -DESCENT, 0, ASCENT, DESCENT, 0, 1, 0, 0, 484 * SCALE, 705 * SCALE, 0, 32, 1),
  ]);
}

function buildNames() {
  let offset = 0;
  const values = NAMES.map(([, value]) => Buffer.from(value, 'utf16le').swap16());
  const records = NAMES.map(([id], index) => {
    const record = u16(3, 1, WINDOWS_ENGLISH, id, values[index].length, offset);
    offset += values[index].length;
    return record;
  });
  return Buffer.concat([u16(0, NAMES.length, 6 + 12 * NAMES.length), ...records, ...values]);
}

function packWoff2(tables: Table[]) {
  setChecksum(tables);
  const directory = Buffer.concat(tables.map(({ tag, data }) => Buffer.concat([
    Buffer.from([WOFF2_CUSTOM_TAG | (tag === 'glyf' || tag === 'loca' ? WOFF2_NO_GLYPH_TRANSFORM : 0)]),
    Buffer.from(tag),
    encodeBase128(data.length),
  ])));
  const compressed = brotliCompressSync(Buffer.concat(tables.map(({ data }) => data)), {
    params: { [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_FONT },
  });
  const file = pad(Buffer.concat([Buffer.alloc(WOFF2_HEADER_SIZE), directory, compressed]));

  file.writeUInt32BE(WOFF2_SIGNATURE, 0);
  file.writeUInt32BE(SFNT_VERSION, 4);
  file.writeUInt32BE(file.length, 8);
  file.writeUInt16BE(tables.length, 12);
  file.writeUInt32BE(getSfntSize(tables), 16);
  file.writeUInt32BE(compressed.length, 20);
  file.writeUInt16BE(1, 24);
  return file;
}

function setChecksum(tables: Table[]) {
  const headerSize = 12 + 16 * tables.length;
  const selector = Math.floor(Math.log2(tables.length));
  const range = 2 ** selector * 16;
  let offset = headerSize;
  const records = tables.map(({ tag, data }) => {
    const record = Buffer.concat([Buffer.from(tag), u32(getChecksum(data), offset, data.length)]);
    offset += pad(data).length;
    return record;
  });
  const header = Buffer.concat([
    u32(SFNT_VERSION), u16(tables.length, range, selector, tables.length * 16 - range), ...records,
  ]);
  const total = tables.reduce((sum, { data }) => sum + getChecksum(data), getChecksum(header));
  const { data: head } = tables.find(({ tag }) => tag === 'head')!;
  head.writeUInt32BE((0xB1B0AFBA - total) >>> 0, 8);
}

function getSfntSize(tables: Table[]) {
  return 12 + 16 * tables.length + tables.reduce((sum, { data }) => sum + pad(data).length, 0);
}

function getChecksum(data: Buffer) {
  const padded = pad(data);
  let sum = 0;
  for (let index = 0; index < padded.length; index += 4) sum = (sum + padded.readUInt32BE(index)) >>> 0;
  return sum;
}

function encodeBase128(value: number) {
  const bytes = [value & 0x7F];
  for (let rest = value >>> 7; rest; rest >>>= 7) bytes.unshift((rest & 0x7F) | 0x80);
  return Buffer.from(bytes);
}

function pad(data: Buffer) {
  return Buffer.concat([data, Buffer.alloc((4 - (data.length % 4)) % 4)]);
}

function u16(...values: number[]) {
  const buffer = Buffer.alloc(values.length * 2);
  values.forEach((value, index) => buffer.writeUInt16BE(value & 0xFFFF, index * 2));
  return buffer;
}

function u32(...values: number[]) {
  const buffer = Buffer.alloc(values.length * 4);
  values.forEach((value, index) => buffer.writeUInt32BE(value >>> 0, index * 4));
  return buffer;
}
