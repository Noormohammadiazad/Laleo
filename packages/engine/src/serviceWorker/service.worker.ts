import { IMMUTABLE_PATHS, PUBLIC_URL, WIDGET_WORKER_PATHS } from 'virtual:asset-manifest';

import {
  DEBUG, SKELETON_SNAPSHOT_PATH, SNAPSHOT_CACHE_NAME, WALLPAPER_SNAPSHOT_PATH,
} from '../config';
import { pause } from '../util/schedulers';
import { pruneAssetCache, respondWithCache, respondWithCacheNetworkFirst } from './assetCache';
import { handleDownloadMessage, respondForDownload } from './download';
import { respondForProgressive } from './progressive';
import {
  handleClientMessage as handleNotificationMessage,
  handleNotificationClick,
  handlePush,
  handlePushSubscriptionChange,
} from './pushNotification';
import { handleClientMessage as handleShareMessage, respondForShare } from './share';

declare const self: ServiceWorkerGlobalScope;

const RE_NETWORK_FIRST_ASSETS = /\.(wasm|html)$/;
const ACTIVATE_TIMEOUT = 3000;
// Files whose names change with their contents; a host adds its own with `cacheAssets`
const IMMUTABLE_URLS = new Set(IMMUTABLE_PATHS.map(buildAssetUrl));
// What the page loads next to its bundle, under names that stay the same. The app does not start without the first one.
const PAGE_URLS = new Set(['compatTest.js', 'initialChat.js', 'view-transitions.css'].map(buildAssetUrl));
const SNAPSHOT_PATHS = [WALLPAPER_SNAPSHOT_PATH, SKELETON_SNAPSHOT_PATH];
// A worker loaded from a URL runs under the policy of its own response, not the page's: the widget runtime's worker
// may load same-origin code and WASM and fetch its WASM, nothing else
const WIDGET_WORKER_URLS = new Set(WIDGET_WORKER_PATHS.map(buildAssetUrl));
const WIDGET_WORKER_CSP = `default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; `
  + `connect-src 'self'; worker-src 'none'`;

self.addEventListener('install', (e) => {
  if (DEBUG) {
    // eslint-disable-next-line no-console
    console.log('ServiceWorker installed');
  }

  // Activate worker immediately
  e.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (e) => {
  if (DEBUG) {
    // eslint-disable-next-line no-console
    console.log('ServiceWorker activated');
  }

  e.waitUntil(
    Promise.race([
      // An attempt to fix freezing UI on iOS
      pause(ACTIVATE_TIMEOUT),
      Promise.all([
        pruneAssetCache((url) => IMMUTABLE_URLS.has(url) || getIsPageUrl(new URL(url))),
        // Become available to all pages
        self.clients.claim(),
      ]),
    ]),
  );
});

self.addEventListener('fetch', (e: FetchEvent) => {
  const { url } = e.request;
  const { scope } = self.registration;
  if (!url.startsWith(scope)) {
    return false;
  }

  const parsedUrl = new URL(url);
  const { pathname, protocol } = parsedUrl;

  if (SNAPSHOT_PATHS.some((path) => pathname.endsWith(`/${path}`))) {
    e.respondWith(respondWithSnapshot(e.request));
    return true;
  }

  if (pathname.includes('/progressive/')) {
    e.respondWith(respondForProgressive(e));
    return true;
  }

  if (pathname.includes('/download/')) {
    e.respondWith(respondForDownload(e));
    return true;
  }

  if (pathname.includes('/share/')) {
    e.respondWith(respondForShare(e));
  }

  if (protocol === 'http:' || protocol === 'https:') {
    if ((e.request.mode === 'navigate' && getIsPageUrl(parsedUrl)) || pathname.match(RE_NETWORK_FIRST_ASSETS)
      || PAGE_URLS.has(url)) {
      e.respondWith(respondWithCacheNetworkFirst(e));
      return true;
    }

    if (WIDGET_WORKER_URLS.has(url)) {
      e.respondWith(respondWithCache(e).then(withWidgetWorkerPolicy));
      return true;
    }

    if (IMMUTABLE_URLS.has(url)) {
      e.respondWith(respondWithCache(e));
      return true;
    }
  }

  return false;
});

// Also keeps other files of the site for offline starts. Their names have to change with their contents, and the call
// has to run while the worker's script does, before the worker activates.
export function cacheAssets(urls: string[]) {
  urls.forEach((url) => IMMUTABLE_URLS.add(new URL(url, self.location.href).href));
}

// The page itself and what it loads by a fixed name: the newest copy replaces the last one, and an offline start needs it
function getIsPageUrl({ href, pathname }: URL) {
  return pathname === new URL(self.registration.scope).pathname || PAGE_URLS.has(href);
}

function buildAssetUrl(path: string) {
  return new URL(path, PUBLIC_URL).href;
}

// The page saves it, and the empty file from `public` stands in until then
function withWidgetWorkerPolicy(response: Response) {
  const headers = new Headers(response.headers);
  headers.set('Content-Security-Policy', WIDGET_WORKER_CSP);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

async function respondWithSnapshot(request: Request) {
  const cached = await self.caches.match(request, { cacheName: SNAPSHOT_CACHE_NAME });
  return cached || fetch(request);
}

self.addEventListener('push', handlePush);
self.addEventListener('pushsubscriptionchange', handlePushSubscriptionChange);
self.addEventListener('notificationclick', handleNotificationClick);
self.addEventListener('message', (event) => {
  if (event.data?.type === 'claimClient') {
    event.waitUntil(self.clients.claim());
    return;
  }

  handleNotificationMessage(event);
  handleShareMessage(event);
  handleDownloadMessage(event);
});
