// SPDX-License-Identifier: GPL-3.0-only

import laleo from '@laleo/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  plugins: [laleo({ page: 'messenger.html' })],
  build: { rolldownOptions: { input: ['index.html', 'messenger.html'] } },
});
