// SPDX-License-Identifier: GPL-3.0-only

import type { PageBrand } from './brand.ts';

// The shape of Vite's `HtmlTagDescriptor`
export type PageTag = {
  tag: string;
  attrs?: Record<string, string | boolean>;
  children?: string;
  injectTo: 'head-prepend' | 'head' | 'body-prepend';
  // A page with a tag of its own that matches keeps it
  unless?: RegExp;
};

export type PageOptions = {
  brand: PageBrand;
  // Where the engine's files are, relative to the page or absolute, with a slash at the end
  engineUrl: string;
  // Where the page's own files are, the same way
  baseUrl: string;
  // Files the engine starts with, relative to `engineUrl`
  styles: readonly string[];
  preloads: readonly string[];
  csp?: string;
};

const VIEWPORT = 'width=device-width, initial-scale=1, maximum-scale=1.0, user-scalable=no, viewport-fit=cover';
const LAYER_ORDER = '@layer reset, variables, ui, components;\n'
  + '@layer ui { @layer tablist, spinner, button, input, layout; }';
// Snapshots of the last wallpaper and layout, which the service worker serves, so the first paint already has them
const SNAPSHOT_STYLES = ['view-transitions.css', 'wallpaper-snapshot.css', 'skeleton-snapshot.css'];
const SKELETON_CLASSES = ['initial-folders-sidebar', 'initial-left-column', 'initial-right-column'];
const RE_HTML_TAG = /<html\b([^>]*)>/i;
const RE_BODY_TAG = /<body\b([^>]*)>/i;

// The policy the engine runs under. A backend with one address can narrow `csp.connect` of its brand to it.
export function buildContentSecurityPolicy({ csp }: PageBrand, isDevelopment = false) {
  return Object.entries({
    'default-src': ['\'self\''],
    'connect-src': ['\'self\'', 'blob:', ...csp.connect, isDevelopment && 'ipc:'],
    'script-src': ['\'self\'', '\'wasm-unsafe-eval\''],
    'worker-src': ['\'self\'', isDevelopment && 'blob:'],
    'style-src': ['\'self\'', '\'unsafe-inline\''],
    'font-src': ['\'self\'', 'data:'],
    'img-src': ['\'self\'', 'data:', 'blob:', ...csp.image],
    'media-src': ['\'self\'', 'blob:', 'data:'],
    'object-src': ['\'none\''],
    'frame-src': csp.frame.length ? [...csp.frame] : ['\'none\''],
    'base-uri': ['\'none\''],
    'form-action': ['\'none\''],
  }).map(([directive, sources]) => `${directive} ${sources.filter(Boolean).join(' ')};`).join(' ');
}

export function buildPageTags({
  brand, engineUrl, baseUrl, styles, preloads, csp,
}: PageOptions): PageTag[] {
  const meta = (name: string, content: string): PageTag => ({
    tag: 'meta',
    attrs: { name, content },
    injectTo: 'head-prepend',
    unless: new RegExp(`<meta[^>]+name="${name}"`, 'i'),
  });
  const link = (attrs: PageTag['attrs'], unless?: RegExp): PageTag => ({
    tag: 'link', attrs, injectTo: 'head', unless,
  });

  return [
    { tag: 'meta', attrs: { charset: 'UTF-8' }, injectTo: 'head-prepend', unless: /<meta[^>]+charset=/i },
    ...(csp ? [{
      tag: 'meta',
      attrs: { 'http-equiv': 'Content-Security-Policy', content: csp },
      injectTo: 'head-prepend' as const,
      unless: /http-equiv="Content-Security-Policy"/i,
    }] : []),
    { tag: 'title', children: escapeHtml(brand.name), injectTo: 'head-prepend', unless: /<title\b/i },
    meta('viewport', VIEWPORT),
    meta('description', brand.description),
    meta('theme-color', brand.colors.themeColor),
    meta('google', 'notranslate'),
    link({ rel: 'icon', href: `${engineUrl}favicon.ico`, sizes: '32x32' }, /<link[^>]+rel="icon"/i),
    link({ rel: 'icon', href: `${engineUrl}favicon.svg`, type: 'image/svg+xml' }, /<link[^>]+rel="icon"/i),
    link(
      { rel: 'apple-touch-icon', sizes: '180x180', href: `${engineUrl}apple-touch-icon.png` },
      /<link[^>]+rel="apple-touch-icon"/i,
    ),
    link(
      { rel: 'manifest', id: 'the-manifest-placeholder', href: `${baseUrl}site.webmanifest` },
      /<link[^>]+rel="manifest"/i,
    ),
    ...SNAPSHOT_STYLES.map((file) => link({ rel: 'stylesheet', href: `${engineUrl}${file}` })),
    { tag: 'script', attrs: { src: `${engineUrl}initialChat.js` }, injectTo: 'head' },
    { tag: 'style', children: LAYER_ORDER, injectTo: 'head' },
    ...styles.map((file) => link({ rel: 'stylesheet', href: `${engineUrl}${file}` })),
    ...preloads.map((file) => link({ rel: 'modulepreload', href: `${engineUrl}${file}` })),
    ...SKELETON_CLASSES.map((className): PageTag => ({
      tag: 'div', attrs: { class: className, 'aria-hidden': 'true' }, injectTo: 'body-prepend',
    })),
    {
      tag: 'noscript',
      children: `<h1>${escapeHtml(brand.name)}</h1><p>Please, enable JavaScript to open the app.</p>`,
      injectTo: 'body-prepend',
      unless: /<noscript\b/i,
    },
    { tag: 'div', attrs: { id: 'portals' }, injectTo: 'body-prepend' },
    { tag: 'script', attrs: { src: `${engineUrl}compatTest.js` }, injectTo: 'body-prepend' },
  ];
}

// The engine draws into `<body>` and marks the page as starting until its interface is ready
export function markPage(html: string) {
  return html
    .replace(RE_HTML_TAG, (_match, attrs: string) => (
      `<html${addClasses(attrs, ['notranslate', 'initial'])}${/\btranslate=/i.test(attrs) ? '' : ' translate="no"'}>`
    ))
    .replace(RE_BODY_TAG, (_match, attrs: string) => (
      `<body${/\bid=/i.test(attrs) ? attrs.replace(/\bid="[^"]*"/i, 'id="root"') : `${attrs} id="root"`}>`
    ));
}

export function renderPage(tags: PageTag[], bodyEnd: string) {
  const render = (target: PageTag['injectTo']) => tags.filter(({ injectTo }) => injectTo === target)
    .map((tag) => `  ${renderTag(tag)}`).join('\n');

  return `${markPage(`<!DOCTYPE html>
<html lang="en">

<head>
${render('head-prepend')}
${render('head')}
</head>

<body>
${render('body-prepend')}
${bodyEnd}
</body>

</html>`)}\n`;
}

// Web app manifests by file name: one for most systems, and one with square icons for macOS
export function buildWebManifests(brand: PageBrand, { id, iconUrl, variant = '' }: {
  id?: string;
  // Where the icons are, relative to the manifest
  iconUrl: string;
  variant?: '' | '-dev';
}): Record<'site.webmanifest' | 'site_apple.webmanifest', string> {
  const icons = (prefix: string) => [192, 512].map((size) => ({
    src: `${iconUrl}${prefix}-${size}x${size}.png`, sizes: `${size}x${size}`, type: 'image/png',
  }));
  const maskableIcon = {
    src: `${iconUrl}icon-maskable${variant}-512x512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable',
  };

  return {
    'site.webmanifest': buildWebManifest(brand, id, [...icons(`icon${variant}`), maskableIcon]),
    'site_apple.webmanifest': buildWebManifest(brand, id, icons(`icon-square${variant}`)),
  };
}

function buildWebManifest({ name, description, colors }: PageBrand, id: string | undefined, icons: object[]) {
  return JSON.stringify({
    id,
    name,
    short_name: name,
    description,
    start_url: './',
    icons,
    share_target: {
      action: './share/',
      method: 'POST',
      enctype: 'multipart/form-data',
      params: {
        title: 'title',
        text: 'text',
        url: 'url',
        files: [{ name: 'files', accept: '*/*' }],
      },
    },
    theme_color: colors.themeColor,
    background_color: colors.backgroundColor,
    display: 'standalone',
  }, undefined, 2);
}

function renderTag({ tag, attrs = {}, children }: PageTag) {
  const attributes = Object.entries(attrs).map(([name, value]) => ` ${name}="${escapeHtml(String(value))}"`).join('');
  return tag === 'meta' || tag === 'link' ? `<${tag}${attributes}>` : `<${tag}${attributes}>${children ?? ''}</${tag}>`;
}

function addClasses(attrs: string, classes: string[]) {
  const [, current] = attrs.match(/\bclass="([^"]*)"/i) || [];
  if (current === undefined) return `${attrs} class="${classes.join(' ')}"`;
  const all = new Set([...current.split(/\s+/).filter(Boolean), ...classes]);
  return attrs.replace(/\bclass="[^"]*"/i, `class="${[...all].join(' ')}"`);
}

function escapeHtml(text: string) {
  return text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}
