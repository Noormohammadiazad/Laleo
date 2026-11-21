// SPDX-License-Identifier: GPL-3.0-only

const NUMERIC_INPUT_MODES = new Set(['numeric', 'decimal', 'tel']);
const ARABIC_INDIC_ZERO = 0x660;
const PERSIAN_ZERO = 0x6f0;
const NON_LATIN_DIGIT_REGEX = /[\u0660-\u0669\u06f0-\u06f9]/g;
const ARABIC_DECIMAL_SEPARATOR_REGEX = /\u066b/g;

// Persian and Arabic keyboards type digits of their own, which codes, phone numbers and amounts do not accept. The
// value is converted before the field's own handlers read it, so that none of them has to know.
export function initLatinDigits() {
  document.addEventListener('input', handleInput, true);
}

function handleInput(e: Event) {
  const { target } = e;
  if (!(target instanceof HTMLInputElement) || !NUMERIC_INPUT_MODES.has(target.inputMode)) return;

  const value = toLatinDigits(target.value);
  if (value === target.value) return;

  // Every character is replaced by one, so the caret keeps its place
  const { selectionStart, selectionEnd } = target;
  target.value = value;
  target.setSelectionRange(selectionStart, selectionEnd);
}

function toLatinDigits(text: string) {
  return text
    .replace(NON_LATIN_DIGIT_REGEX, (digit) => {
      const code = digit.charCodeAt(0);
      return String(code - (code >= PERSIAN_ZERO ? PERSIAN_ZERO : ARABIC_INDIC_ZERO));
    })
    .replace(ARABIC_DECIMAL_SEPARATOR_REGEX, '.');
}
