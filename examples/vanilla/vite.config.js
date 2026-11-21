// SPDX-License-Identifier: GPL-3.0-only

import laleo from '@laleo/vite';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const server = new URL(loadEnv(mode, import.meta.dirname).VITE_SERVER_URL || 'http://127.0.0.1:8090/');

  return {
    // The built app works at any address
    base: './',
    plugins: [laleo({
      brand: {
        name: 'Harbor',
        slug: 'harbor',
        storagePrefix: 'harbor',
        colors: { primary: ['#0F766E', '#2DD4BF'], activeChat: ['#0F766E', '#115E59'] },
        // The page may reach its own server and nothing else
        csp: { connect: [server.origin, server.origin.replace(/^http/, 'ws')], image: [], frame: [] },
      },
    })],
  };
});
