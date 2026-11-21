// SPDX-License-Identifier: GPL-3.0-only

// The parts of the engine's `BrandConfig` that shape the page; see `laleo/brand` for all of them
export type PageBrand = {
  readonly name: string;
  readonly slug: string;
  readonly description: string;
  readonly colors: { readonly themeColor: string; readonly backgroundColor: string };
  readonly csp: {
    readonly connect: readonly string[]; readonly image: readonly string[]; readonly frame: readonly string[];
  };
};

type DeepPartial<T> = T extends readonly unknown[] ? T : T extends object ? { [K in keyof T]?: DeepPartial<T[K]> } : T;

export type BrandOverrides = DeepPartial<import('laleo/brand').BrandConfig>;

// Objects merge, and everything else, lists included, is replaced
export function mergeBrand<T extends object>(brand: T, overrides: object): T {
  const merged = { ...brand } as Record<string, unknown>;
  Object.entries(overrides).forEach(([key, value]) => {
    if (value === undefined) return;
    merged[key] = isRecord(value) && isRecord(merged[key]) ? mergeBrand(merged[key], value) : value;
  });
  return merged as T;
}

export function renderBrandModule(brand: object) {
  return `export const BRAND = ${JSON.stringify(brand, undefined, 2)};\n`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && Boolean(value) && !Array.isArray(value);
}
