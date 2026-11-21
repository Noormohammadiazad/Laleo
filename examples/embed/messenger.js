// SPDX-License-Identifier: GPL-3.0-only

import { mount } from 'laleo';

void mount({
  createRuntimeWorker: (name) => new Worker(new URL('./backend.js', import.meta.url), { name, type: 'module' }),
});
