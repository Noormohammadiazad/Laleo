// SPDX-License-Identifier: GPL-3.0-only

import { createWebSocketAdapter } from '@laleo/adapter-websocket';
import { serveRuntime } from 'laleo/runtime';

serveRuntime(() => createWebSocketAdapter({ url: import.meta.env.VITE_SERVER_URL || 'http://127.0.0.1:8090/' }));
