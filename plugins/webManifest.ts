import type { Plugin } from 'vite';

import { BRAND } from '../packages/engine/brand/brand.config.ts';
import { buildWebManifests } from '../packages/vite-plugin/src/page.ts';

type Options = {
  id?: string;
  isProductionApp: boolean;
};

export default function buildWebManifestPlugin({ id, isProductionApp }: Options): Plugin {
  const brand = isProductionApp ? BRAND : { ...BRAND, name: `${BRAND.name} Beta` };
  const manifests = buildWebManifests(brand, { id, iconUrl: '', variant: isProductionApp ? '' : '-dev' });

  return {
    name: 'web-manifest',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const fileName = req.url?.split('?')[0].slice(1);
        const manifest = fileName && manifests[fileName as keyof typeof manifests];
        if (!manifest) {
          next();
          return;
        }

        res.setHeader('Content-Type', 'application/manifest+json');
        res.end(manifest);
      });
    },
    generateBundle() {
      Object.entries(manifests).forEach(([fileName, source]) => {
        this.emitFile({ type: 'asset', fileName, source });
      });
    },
  };
}
