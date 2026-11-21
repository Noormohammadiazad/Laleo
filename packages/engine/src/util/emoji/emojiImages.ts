// SPDX-License-Identifier: GPL-3.0-only

import { getPublicUrl } from '../../api/engine/host';

// Where `plugins/assetPacks.ts` puts the images of the emoji pack
export function getEmojiImagePath(code: string, size: 'big' | 'small' = 'small') {
  return getPublicUrl(`emoji/${size}/${code}.${size === 'big' ? 'svg' : 'png'}`);
}
