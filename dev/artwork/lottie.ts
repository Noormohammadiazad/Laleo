// SPDX-License-Identifier: GPL-3.0-only

export type Vector = readonly [x: number, y: number];
export type Key<T> = readonly [frame: number, value: T];
export type Animated<T> = T | { readonly keys: readonly Key<T>[]; readonly isLinear?: boolean };

export type Transform = {
  at?: Animated<Vector>;
  // The point of the group that `at`, `rotate` and `scale` refer to
  anchor?: Vector;
  scale?: Animated<number | Vector>;
  rotate?: Animated<number>;
  opacity?: Animated<number>;
};

type Geometry =
  | { type: 'path'; d: Animated<string> }
  | { type: 'ellipse'; center: Animated<Vector>; radii: Animated<Vector> }
  | { type: 'rect'; center: Animated<Vector>; size: Animated<Vector>; radius: number };

export type Gradient = { from: Vector; to: Vector; colors: readonly string[]; isRadial?: boolean };
export type Paint = {
  fill?: string | Gradient;
  stroke?: string;
  width?: Animated<number>;
  // The drawn part of a stroke, in percent
  trim?: { start?: Animated<number>; end?: Animated<number> };
};

export type Node =
  | { type: 'group'; children: Node[]; transform: Transform }
  | { type: 'shape'; geometry: Geometry[]; paint: Paint };

export type Animation = { width: number; height: number; duration: number; nodes: Node[] };

type Curve = { v: Vector[]; i: Vector[]; o: Vector[]; c: boolean };

export const FRAME_RATE = 60;
const FULL = 100;
const COMMAND_SIZES: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, Z: 0 };
const RE_PATH_TOKEN = /[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)/g;
const QUADRATIC_WEIGHT = 2 / 3;
const EASE_IN = { x: 0.58, y: 1 };
const EASE_OUT = { x: 0.42, y: 0 };

// Values that ease from key to key, given as `[frame, value]`
export function tween<T>(...keys: Key<T>[]): Animated<T> {
  return { keys };
}

export function linear<T>(...keys: Key<T>[]): Animated<T> {
  return { keys, isLinear: true };
}

// Drawing order is painter's: later nodes cover earlier ones
export function group(transform: Transform, ...children: Node[]): Node {
  return { type: 'group', transform, children };
}

export function path(d: Animated<string>, paint: Paint | string): Node {
  return { type: 'shape', geometry: [{ type: 'path', d }], paint: toPaint(paint) };
}

export function ellipse(center: Animated<Vector>, radii: Animated<Vector>, paint: Paint | string): Node {
  return { type: 'shape', geometry: [{ type: 'ellipse', center, radii }], paint: toPaint(paint) };
}

export function circle(center: Animated<Vector>, radius: number, paint: Paint | string): Node {
  return ellipse(center, [radius, radius], paint);
}

export function rect(center: Animated<Vector>, size: Animated<Vector>, radius: number, paint: Paint | string): Node {
  return { type: 'shape', geometry: [{ type: 'rect', center, size, radius }], paint: toPaint(paint) };
}

export function line(d: Animated<string>, stroke: string, width: Animated<number>, trim?: Paint['trim']): Node {
  return path(d, { stroke, width, trim });
}

function toPaint(paint: Paint | string): Paint {
  return typeof paint === 'string' ? { fill: paint } : paint;
}

export function toLottie({ width, height, duration, nodes }: Animation) {
  return {
    v: '5.5.2',
    fr: FRAME_RATE,
    ip: 0,
    op: duration,
    w: width,
    h: height,
    nm: '',
    ddd: 0,
    assets: [],
    layers: [{
      ddd: 0,
      ind: 1,
      ty: 4,
      sr: 1,
      ks: {
        o: toProperty(FULL), r: toProperty(0), p: toProperty([0, 0, 0]), a: toProperty([0, 0, 0]),
        s: toProperty([FULL, FULL, FULL]),
      },
      ao: 0,
      shapes: nodes.map(toLottieNode).reverse(),
      ip: 0,
      op: duration,
      st: 0,
      bm: 0,
    }],
  };
}

function toLottieNode(node: Node): object {
  if (node.type === 'shape') {
    const { fill, stroke, width, trim } = node.paint;
    return {
      ty: 'gr',
      it: [
        ...node.geometry.flatMap(toLottieGeometry),
        ...(trim ? [{
          ty: 'tm', s: toProperty(trim.start ?? 0), e: toProperty(trim.end ?? FULL), o: toProperty(0), m: 1,
        }] : []),
        ...(stroke ? [{
          ty: 'st', c: toProperty(parseColor(stroke)), o: toProperty(FULL), w: toProperty(width ?? 1), lc: 2, lj: 2,
        }] : []),
        ...(fill ? [toLottieFill(fill)] : []),
        toLottieTransform({}),
      ],
    };
  }

  return { ty: 'gr', it: [...node.children.map(toLottieNode).reverse(), toLottieTransform(node.transform)] };
}

function toLottieGeometry(geometry: Geometry): object[] {
  switch (geometry.type) {
    case 'ellipse':
      return [{
        ty: 'el', d: 1, p: toProperty(geometry.center),
        s: toProperty(mapAnimated(geometry.radii, ([x, y]) => [x * 2, y * 2])),
      }];
    case 'rect':
      return [{
        ty: 'rc', d: 1, p: toProperty(geometry.center), s: toProperty(geometry.size), r: toProperty(geometry.radius),
      }];
    case 'path': {
      const { d } = geometry;
      const curveCount = parsePath(typeof d === 'string' ? d : d.keys[0][1]).length;
      return Array.from({ length: curveCount }, (_, index) => ({
        ty: 'sh', ks: toProperty(mapAnimated(d, (value) => parsePath(value)[index])),
      }));
    }
  }
}

function toLottieFill(fill: string | Gradient) {
  if (typeof fill === 'string') return { ty: 'fl', c: toProperty(parseColor(fill)), o: toProperty(FULL), r: 1 };

  const { from, to, colors, isRadial } = fill;
  const stops = colors.flatMap((color, index) => [index / (colors.length - 1), ...parseColor(color).slice(0, 3)]);
  return {
    ty: 'gf',
    o: toProperty(FULL),
    r: 1,
    g: { p: colors.length, k: toProperty(stops) },
    s: toProperty(from),
    e: toProperty(to),
    t: isRadial ? 2 : 1,
  };
}

function toLottieTransform({ at = [0, 0], anchor = [0, 0], scale = 1, rotate = 0, opacity = 1 }: Transform) {
  return {
    ty: 'tr',
    p: toProperty(at),
    a: toProperty(anchor),
    s: toProperty(mapAnimated(scale, (value) => toPair(value).map((part) => part * FULL))),
    r: toProperty(rotate),
    o: toProperty(mapAnimated(opacity, (value) => value * FULL)),
    sk: toProperty(0),
    sa: toProperty(0),
  };
}

function toProperty<T>(value: Animated<T>): object {
  if (!isAnimated(value)) return { a: 0, k: value };

  const { keys, isLinear } = value;
  return {
    a: 1,
    k: keys.map(([frame, keyValue], index) => {
      const s = Array.isArray(keyValue) ? keyValue : [keyValue];
      if (index === keys.length - 1) return { t: frame, s };
      return {
        t: frame,
        s,
        i: isLinear ? { x: 1, y: 1 } : EASE_IN,
        o: isLinear ? { x: 0, y: 0 } : EASE_OUT,
      };
    }),
  };
}

function mapAnimated<T, R>(value: Animated<T>, mapper: (value: T) => R): Animated<R> {
  if (!isAnimated(value)) return mapper(value as T);
  return { keys: value.keys.map(([frame, keyValue]) => [frame, mapper(keyValue)] as const), isLinear: value.isLinear };
}

function isAnimated<T>(value: Animated<T>): value is Exclude<Animated<T>, T> {
  return value instanceof Object && 'keys' in value && Array.isArray(value.keys);
}

function toPair(value: number | Vector): Vector {
  return typeof value === 'number' ? [value, value] : value;
}

function parseColor(color: string) {
  return [1, 3, 5].map((start) => Number((parseInt(color.slice(start, start + 2), 16) / 255).toFixed(4))).concat(1);
}

// Absolute SVG path data to Lottie curves, whose handles are relative to their points
function parsePath(d: string): Curve[] {
  const tokens = d.match(RE_PATH_TOKEN) || [];
  const curves: Curve[] = [];
  let curve: Curve | undefined;
  let point: Vector = [0, 0];
  let lastHandle: Vector | undefined;
  let command = '';

  const addPoint = (end: Vector, first: Vector, second: Vector) => {
    curve!.o[curve!.v.length - 1] = subtract(first, point);
    curve!.v.push(end);
    curve!.i.push(subtract(second, end));
    curve!.o.push([0, 0]);
    point = end;
  };

  for (let index = 0; index < tokens.length;) {
    if (/[A-Za-z]/.test(tokens[index])) {
      command = tokens[index];
      index += 1;
    }
    const size = COMMAND_SIZES[command];
    if (size === undefined) throw new Error(`Unsupported path command \`${command}\` in \`${d}\``);
    const n = tokens.slice(index, index + size).map(Number);
    index += size;

    switch (command) {
      case 'M':
        point = [n[0], n[1]];
        curve = { v: [point], i: [[0, 0]], o: [[0, 0]], c: false };
        curves.push(curve);
        command = 'L';
        break;
      case 'L':
        addPoint([n[0], n[1]], point, [n[0], n[1]]);
        break;
      case 'H':
        addPoint([n[0], point[1]], point, [n[0], point[1]]);
        break;
      case 'V':
        addPoint([point[0], n[0]], point, [point[0], n[0]]);
        break;
      case 'C':
        addPoint([n[4], n[5]], [n[0], n[1]], [n[2], n[3]]);
        break;
      case 'S': {
        const first: Vector = lastHandle ? [2 * point[0] - lastHandle[0], 2 * point[1] - lastHandle[1]] : point;
        addPoint([n[2], n[3]], first, [n[0], n[1]]);
        break;
      }
      case 'Q': {
        const [x, y] = point;
        addPoint(
          [n[2], n[3]],
          [x + QUADRATIC_WEIGHT * (n[0] - x), y + QUADRATIC_WEIGHT * (n[1] - y)],
          [n[2] + QUADRATIC_WEIGHT * (n[0] - n[2]), n[3] + QUADRATIC_WEIGHT * (n[1] - n[3])],
        );
        break;
      }
      case 'Z':
        closeCurve(curve!);
        [point] = curve!.v;
        break;
    }
    lastHandle = command === 'C' ? [n[2], n[3]] : command === 'S' ? [n[0], n[1]] : undefined;
  }

  return curves;
}

// A last point that repeats the first one becomes the closing segment
function closeCurve(curve: Curve) {
  curve.c = true;
  const [start] = curve.v;
  const end = curve.v[curve.v.length - 1];
  if (curve.v.length < 3 || Math.hypot(...subtract(start, end)) > 0.01) return;

  curve.v.pop();
  curve.o.pop();
  curve.i[0] = curve.i.pop()!;
}

function subtract(a: Vector, b: Vector): Vector {
  return [Number((a[0] - b[0]).toFixed(3)), Number((a[1] - b[1]).toFixed(3))];
}

// One frame as an SVG, for the still picture shown until an animation has loaded
export function toSvg({ width, height, nodes }: Animation, frame: number) {
  const defs: string[] = [];
  const body = nodes.map((node) => toSvgNode(node, frame, defs)).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">`
    + `${defs.length ? `<defs>${defs.join('')}</defs>` : ''}${body}</svg>\n`;
}

function toSvgNode(node: Node, frame: number, defs: string[]): string {
  if (node.type === 'group') {
    const { at = [0, 0], anchor = [0, 0], scale = 1, rotate = 0, opacity = 1 } = node.transform;
    const [x, y] = getValue(at, frame);
    const [scaleX, scaleY] = toPair(getValue(scale, frame));
    const angle = getValue(rotate, frame);
    const alpha = getValue(opacity, frame);
    if (alpha <= 0 || !scaleX || !scaleY) return '';

    const transform = [
      (x || y) && `translate(${round(x)} ${round(y)})`,
      angle && `rotate(${round(angle)})`,
      (scaleX !== 1 || scaleY !== 1) && `scale(${round(scaleX)} ${round(scaleY)})`,
      (anchor[0] || anchor[1]) && `translate(${round(-anchor[0])} ${round(-anchor[1])})`,
    ].filter(Boolean).join(' ');
    const children = node.children.map((child) => toSvgNode(child, frame, defs)).join('');
    const attributes = (transform && ` transform="${transform}"`) + (alpha < 1 ? ` opacity="${round(alpha)}"` : '');
    return `<g${attributes}>${children}</g>`;
  }

  const { fill, stroke, width, trim } = node.paint;
  const attributes = [
    `fill="${fill ? toSvgFill(fill, defs) : 'none'}"`,
    stroke && `stroke="${stroke}" stroke-width="${round(getValue(width ?? 1, frame))}" stroke-linecap="round" `
    + 'stroke-linejoin="round"',
    trim && toSvgTrim(trim, frame),
  ].filter(Boolean).join(' ');
  return node.geometry.map((geometry) => toSvgGeometry(geometry, frame, attributes)).join('');
}

function toSvgTrim({ start = 0, end = FULL }: NonNullable<Paint['trim']>, frame: number) {
  const from = getValue(start, frame);
  const to = getValue(end, frame);
  return `pathLength="100" stroke-dasharray="0 ${round(from)} ${round(to - from)} ${FULL}"`;
}

function toSvgGeometry(geometry: Geometry, frame: number, attributes: string) {
  switch (geometry.type) {
    case 'path':
      return `<path d="${getValue(geometry.d, frame)}" ${attributes}/>`;
    case 'ellipse': {
      const [x, y] = getValue(geometry.center, frame);
      const [radiusX, radiusY] = getValue(geometry.radii, frame);
      return `<ellipse cx="${round(x)}" cy="${round(y)}" rx="${round(radiusX)}" ry="${round(radiusY)}" ${attributes}/>`;
    }
    case 'rect': {
      const [x, y] = getValue(geometry.center, frame);
      const [width, height] = getValue(geometry.size, frame);
      return `<rect x="${round(x - width / 2)}" y="${round(y - height / 2)}" width="${round(width)}" `
        + `height="${round(height)}" rx="${geometry.radius}" ${attributes}/>`;
    }
  }
}

function toSvgFill(fill: string | Gradient, defs: string[]) {
  if (typeof fill === 'string') return fill;

  const id = `g${defs.length}`;
  const stops = fill.colors.map((color, index) => (
    `<stop offset="${round(index / (fill.colors.length - 1))}" stop-color="${color}"/>`
  )).join('');
  const [fromX, fromY] = fill.from;
  const [toX, toY] = fill.to;
  defs.push(fill.isRadial
    ? `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${fromX}" cy="${fromY}" `
    + `r="${round(Math.hypot(toX - fromX, toY - fromY))}">${stops}</radialGradient>`
    : `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${fromX}" y1="${fromY}" x2="${toX}" y2="${toY}">`
      + `${stops}</linearGradient>`);
  return `url(#${id})`;
}

// Easing is left out: previews are taken at a key or at rest
function getValue<T>(value: Animated<T>, frame: number): T {
  if (!isAnimated(value)) return value as T;

  const { keys } = value;
  const nextIndex = keys.findIndex(([keyFrame]) => keyFrame >= frame);
  if (nextIndex === -1) return keys[keys.length - 1][1];
  const [nextFrame, next] = keys[nextIndex];
  if (!nextIndex || nextFrame === frame) return next;

  const [previousFrame, previous] = keys[nextIndex - 1];
  const progress = (frame - previousFrame) / (nextFrame - previousFrame);
  if (typeof next === 'number') return (previous as number) + (next - (previous as number)) * progress as T;
  if (Array.isArray(next)) {
    return next.map((part, index) => {
      const start = (previous as number[])[index];
      return start + (part - start) * progress;
    }) as T;
  }
  return previous;
}

function round(value: number) {
  return Number(value.toFixed(2));
}
