// SPDX-License-Identifier: GPL-3.0-only

import type { ApiLinks } from '../api/types';

// The backend's public link space (`global.capabilities.links`), kept in step with the global state by
// `src/global/init.ts`. Shareable links start with its prefix; links to its hosts, and to subdomains of the first
// host that name a user, open inside the app.
let links: ApiLinks | undefined;

const RE_PROTOCOL = /^[a-z][a-z\d+.-]*:/i;

export function setLinks(value?: ApiLinks) {
  links = value;
}

export function getLinkPrefix() {
  return links?.webPrefix ?? '';
}

export function getLinkHosts() {
  return links?.hosts;
}

export function getIsInternalLinkHost(hostname: string) {
  return Boolean(links?.hosts.includes(hostname.toLowerCase()));
}

// The username a subdomain of the primary host names, as in `name.example.chat`
export function getLinkSubdomain(hostname: string) {
  const primaryHost = links?.hosts[0];
  const lowerHostname = hostname.toLowerCase();
  if (!primaryHost || !lowerHostname.endsWith(`.${primaryHost}`)) return undefined;

  return lowerHostname.slice(0, -primaryHost.length - 1);
}

// Whether a link, with or without its protocol, points into the backend's link space
export function getIsInternalWebLink(link: string) {
  try {
    const url = new URL(RE_PROTOCOL.test(link) ? link : `https://${link}`);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;

    return getIsInternalLinkHost(url.hostname) || getLinkSubdomain(url.hostname) !== undefined;
  } catch {
    return false;
  }
}

// A payment URI the backend's wallet reads, such as `lightning:…`
export function getIsPaymentUri(link: string) {
  return getHasScheme(link, links?.paymentSchemes);
}

// A link an app connects to the wallet with, such as `wc:…`
export function getIsWalletConnectionUri(link: string) {
  return getHasScheme(link, links?.connectionSchemes);
}

function getHasScheme(link: string, schemes?: string[]) {
  const scheme = link.match(RE_PROTOCOL)?.[0].slice(0, -1).toLowerCase();
  return Boolean(scheme && schemes?.includes(scheme));
}
