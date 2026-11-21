// SPDX-License-Identifier: GPL-3.0-only

export type BrandConfig = {
  // The product name, shown in titles, notifications and texts (`%APP_NAME%` in the language packs)
  readonly name: string;
  // Lowercase, for file names, page parameters and other identifiers
  readonly slug: string;
  // One sentence for the page's metadata and the web app manifest
  readonly description: string;
  readonly packageScope: string;
  // Starts the names of everything the app keeps in the browser: storage keys, databases, caches, channels and locks
  readonly storagePrefix: string;
  // The URI scheme of links that open inside the app, such as `laleo://settings/language`
  readonly linkScheme: string;
  readonly repositoryUrl: string;
  // Where the app is served from, as an absolute URL; the `BASE_URL` environment variable overrides it
  readonly publicUrl?: string;
  // Light and dark values. The colors derived from them live in `src/styles/themes.json`.
  readonly colors: {
    readonly primary: readonly [light: string, dark: string];
    readonly activeChat: readonly [light: string, dark: string];
    // The browser's own frame and the splash screen of an installed app
    readonly themeColor: string;
    readonly backgroundColor: string;
  };
  // Pages of whoever runs the app. Texts reach them as `%HELP_URL%` and so on.
  readonly links: {
    readonly help: string;
    readonly privacy: string;
    readonly terms: string;
    readonly miniAppTerms: string;
    readonly feedback: string;
    readonly changelog: string;
  };
  // A channel with tips about the app, by its handle on the backend; without it, the menu has no row for tips
  readonly tipsHandle?: string;
  // Where icons of venue types come from, with `%TYPE%` for the type, such as
  // `https://ss3.4sqi.net/img/categories_v2/%TYPE%_88.png` for Foursquare's. The host also belongs in `csp.image`.
  // Without it a venue has a plain pin.
  readonly venueIconUrl?: string;
  // Sources the Content Security Policy allows besides the app itself
  readonly csp: {
    readonly connect: readonly string[];
    readonly image: readonly string[];
    readonly frame: readonly string[];
  };
  // The optional desktop shell in `apps/desktop`
  readonly desktop: {
    readonly identifier: string;
    readonly copyright: string;
  };
};

const REPOSITORY_URL = 'https://github.com/Noormohammadiazad/Laleo';

// The single source of product identity. The app imports it; files that cannot (package names, the desktop shell,
// static pages, base colors and icons) get their copies from `npm run brand:apply`, and `npm run check:brand` fails
// when a copy is out of step.
export const BRAND: BrandConfig = {
  name: 'Laleo',
  slug: 'laleo',
  description: 'A fast messaging app that works with any backend.',
  packageScope: '@laleo',
  storagePrefix: 'laleo',
  linkScheme: 'laleo',
  repositoryUrl: REPOSITORY_URL,
  colors: {
    primary: ['#3390EC', '#8774E1'],
    activeChat: ['#3390EC', '#766AC8'],
    themeColor: '#ffffff',
    backgroundColor: '#ffffff',
  },
  links: {
    help: `${REPOSITORY_URL}#readme`,
    privacy: `${REPOSITORY_URL}#privacy`,
    terms: `${REPOSITORY_URL}#license`,
    miniAppTerms: `${REPOSITORY_URL}#license`,
    feedback: `${REPOSITORY_URL}/issues`,
    changelog: `${REPOSITORY_URL}/blob/main/NOTICE.md`,
  },
  csp: {
    // Backends live on any host; an app with one backend can narrow this to its own
    connect: ['http:', 'https:', 'wss:'],
    image: [],
    frame: ['http:', 'https:'],
  },
  desktop: {
    identifier: 'io.github.noormohammadiazad.laleo',
    copyright: 'Laleo contributors',
  },
};
