// SPDX-License-Identifier: GPL-3.0-only

import { BRAND } from '../../../brand/brand.config';

const RE_PLACEHOLDER = /%([A-Z_]+)%/g;

// `import.meta.env` is absent when a script in `dev/` runs this
const VALUES: Record<string, string> = {
  APP_NAME: import.meta.env?.PUBLIC_APP_NAME || BRAND.name,
  HELP_URL: BRAND.links.help,
  PRIVACY_URL: BRAND.links.privacy,
  TERMS_URL: BRAND.links.terms,
  MINI_APP_TERMS_URL: BRAND.links.miniAppTerms,
  FEEDBACK_URL: BRAND.links.feedback,
};

// Puts the brand's name and links into the raw text of a language pack, where values are JSON strings
export function fillBrandStrings(data: string) {
  return data.replace(RE_PLACEHOLDER, (placeholder, name: string) => (
    name in VALUES ? JSON.stringify(VALUES[name]).slice(1, -1) : placeholder
  ));
}
