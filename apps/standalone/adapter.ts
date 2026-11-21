// SPDX-License-Identifier: GPL-3.0-only

import { createMemoryAdapter } from '@laleo/adapter-memory';
import { serveRuntime } from 'laleo/runtime';

serveRuntime(() => createMemoryAdapter());
