// SPDX-License-Identifier: GPL-3.0-only

// Phone codes the sign-in screen offers when the adapter brings no list of its own
export type CountryRow = [iso2: string, name: string, code: string, pattern?: string];
export const COUNTRIES: CountryRow[] = [
  ['AE', 'United Arab Emirates', '971', 'XX XXX XXXX'],
  ['DE', 'Germany', '49', 'XXXX XXXXXXX'],
  ['EG', 'Egypt', '20', 'XX XXXX XXXX'],
  ['GB', 'United Kingdom', '44', 'XXXX XXXXXX'],
  ['IN', 'India', '91', 'XXXXX XXXXX'],
  ['IR', 'Iran', '98', 'XXX XXX XXXX'],
  ['JO', 'Jordan', '962', 'X XXXX XXXX'],
  ['JP', 'Japan', '81', 'XX XXXX XXXX'],
  ['NL', 'Netherlands', '31', 'X XX XX XX XX'],
  ['SA', 'Saudi Arabia', '966', 'XX XXX XXXX'],
  ['US', 'United States', '1', 'XXX XXX XXXX'],
];
