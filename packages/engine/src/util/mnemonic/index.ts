// SPDX-License-Identifier: GPL-3.0-only

import { BIP39_WORDLIST } from './bip39Wordlist';

export { BIP39_WORD_INDEXES, BIP39_WORDLIST } from './bip39Wordlist';

// A BIP-39 phrase: each word carries 11 bits, so 12 words hold 128 bits of entropy and a 4-bit checksum
export const PHRASE_WORD_COUNT = 12;
const ENTROPY_BYTES = 16;
const CHECKSUM_BITS = 4;
const WORD_BITS = 11;
const BYTE_BITS = 8;

export async function generateMnemonic(): Promise<string[]> {
  const entropy = crypto.getRandomValues(new Uint8Array(ENTROPY_BYTES));
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', entropy));
  const bits = Array.from(entropy, (byte) => byte.toString(2).padStart(BYTE_BITS, '0')).join('')
    + (hash[0] >> (BYTE_BITS - CHECKSUM_BITS)).toString(2).padStart(CHECKSUM_BITS, '0');

  const words: string[] = [];
  for (let offset = 0; offset < bits.length; offset += WORD_BITS) {
    words.push(BIP39_WORDLIST[parseInt(bits.slice(offset, offset + WORD_BITS), 2)]);
  }

  return words;
}
