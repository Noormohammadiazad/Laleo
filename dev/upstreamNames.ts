// SPDX-License-Identifier: GPL-3.0-only

type NameRule = readonly [from: RegExp, to: string];

const RE_URL = /https?:\/\/[^\s'"`<>)]+/g;
const RE_STRINGS_KEY = /^"([^"]+)"/gm;
const RE_CODE_FILE = /\.(?:[cm]?[jt]sx?|s?css|html|json|md|wgsl|glsl)$/;
const STRINGS_EXTENSION = '.strings';
// Vendored code keeps its names; its `NOTICE.md` lists what Laleo changed there
const VENDORED_DIR = 'src/lib/widget-sandbox/';

// Names in Web A's code that carry somebody's brand, and what Laleo calls them. The renaming is mechanical, so that a
// sync can apply it to upstream's side of a comparison and the two still line up. Only names go through here: the text
// users read is written for Laleo, and links to a source stay as they are. `UPSTREAM.md` explains the rules.
const NAME_RULES: NameRule[] = [
  [/COCOON/g, 'AI_PROVIDER'],
  [/Cocoon/g, 'AiProvider'],
  [/cocoon/g, 'aiProvider'],
  [/Toncoin/g, 'Coin'],
  [/toncoin/g, 'coin'],
  [/Telegram(?=[A-Z\d_])|(?<=[a-z\d_])Telegram/g, 'App'],
  [/telegram(?=[A-Z\d_-])|(?<=[_-])telegram(?=-)/g, 'app'],
  [/BOT_FATHER/g, 'BOT_MANAGER'],
  [/BotFather/g, 'BotManager'],
  [/botFather/g, 'botManager'],
  [/emoji-data-ios/g, '@laleo/emoji-noto'],
  // Where the UI finds the worker's methods
  [/(?<=from '[./]+)api\/gramjs(?:\/methods)?(?=')/g, 'api/engine'],
  // The sibling apps comments compare with
  [/\bTelegram (?:for )?(Android|iOS|macOS)\b/g, 'the $1 app'],
  [/\b(?:Telegram Desktop|tdesktop)\b/g, 'the desktop app'],
  // The elements that stand for custom emoji, spoilers and so on in copied HTML
  [/\btg-(?=(?:button|button-row|collage|document|emoji|math|math-block|slideshow|spoiler|time)\b)/g, 'msg-'],
];

export function renameUpstreamNames(content: string, file: string) {
  if (file.endsWith(STRINGS_EXTENSION)) {
    return content.replace(RE_STRINGS_KEY, (_match, key: string) => `"${applyRules(key)}"`);
  }
  if (!RE_CODE_FILE.test(file) || file.startsWith(VENDORED_DIR)) return content;

  const urls: string[] = content.match(RE_URL) || [];
  return content.split(RE_URL).map((part, index) => applyRules(part) + (urls[index] || '')).join('');
}

export function renameUpstreamPath(file: string) {
  return applyRules(file);
}

function applyRules(text: string) {
  return NAME_RULES.reduce((result, [from, to]) => result.replace(from, to), text);
}
