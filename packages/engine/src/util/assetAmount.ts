// SPDX-License-Identifier: GPL-3.0-only

// Amounts are `bigint`s in an asset's minor units; these turn them into decimal strings and back without a float, so
// an asset with 12 or 18 decimals keeps every digit

const RE_DECIMAL = /^(\d*)(?:\.(\d*))?$/;
const RE_TRAILING_ZEROS = /0+$/;
const SHORT_FRACTION_DIGITS = 2;

// `12345n` with 2 decimals is `123.45`; trailing zeros of the fraction are dropped, and `maxFractionDigits` cuts it
export function formatAssetDecimal(value: bigint, decimals: number, maxFractionDigits = decimals) {
  const isNegative = value < 0n;
  const digits = (isNegative ? -value : value).toString().padStart(decimals + 1, '0');
  const whole = digits.slice(0, digits.length - decimals);
  const fraction = digits.slice(digits.length - decimals, digits.length - decimals + maxFractionDigits)
    .replace(RE_TRAILING_ZEROS, '');

  return `${isNegative ? '-' : ''}${whole}${fraction ? `.${fraction}` : ''}`;
}

// Reads a decimal string with a `.` point, as the amount field keeps it; `undefined` for more fraction digits than the
// asset has, or for anything that is not a decimal
export function parseAssetDecimal(text: string, decimals: number): bigint | undefined {
  const match = text.match(RE_DECIMAL);
  if (!match || (!match[1] && !match[2])) return undefined;

  const [, whole, fraction = ''] = match;
  if (fraction.length > decimals) return undefined;

  return BigInt(`${whole || '0'}${fraction.padEnd(decimals, '0')}`);
}

// The only way from minor units to a float, which is only fit for display, plurals and fiat
export function convertAssetToNumber(value: bigint, decimals: number) {
  return Number(value) / 10 ** decimals;
}

// The place of the last digit kept for display: two decimals from one major unit up and two significant digits below it,
// e.g. `12.34` and `0.0012`
export function getAssetDisplayUnit(value: bigint, decimals: number) {
  const leadingZeros = Math.max(decimals - String(value).length, 0);

  return 10n ** BigInt(Math.max(decimals - leadingZeros - SHORT_FRACTION_DIGITS, 0));
}

export function cutAssetFraction(value: bigint, decimals: number) {
  const unit = getAssetDisplayUnit(value, decimals);

  return (value / unit) * unit;
}
