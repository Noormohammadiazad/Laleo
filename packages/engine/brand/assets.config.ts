// SPDX-License-Identifier: GPL-3.0-only

// By path, since the workspace holds sources that only the bundled Vite config can read
import * as notoEmoji from '../../emoji-noto/src/index.ts';

type EmojiPack = {
  readonly CODES: readonly string[];
  readonly readImage: (size: 'small' | 'big', code: string) => Uint8Array | undefined;
};

type AssetPacks = {
  readonly emoji: EmojiPack;
  // Directories, relative to the repository, whose `assets/` and `public/` replace files of `src/assets/` and `public/`
  // by path: sounds, animations and their previews, illustrations, the app's icons. The last one wins.
  readonly overlays: readonly string[];
};

// The artwork and sounds the app is built with. `plugins/assetPacks.ts` reads this, and `docs/ASSETS.md` describes how
// to make a pack.
export const ASSET_PACKS: AssetPacks = {
  emoji: notoEmoji,
  overlays: [],
};
