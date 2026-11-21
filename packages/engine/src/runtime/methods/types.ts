// SPDX-License-Identifier: GPL-3.0-only

import type { MethodArgs, MethodName, MethodResponse } from '../../api/engine/rpc';
import type { Runtime } from '../runtime';

// A runtime handler for one engine method: the method's own arguments, with the runtime first
export type RuntimeMethods = {
  [N in MethodName]?: (runtime: Runtime, ...args: MethodArgs<N>) => MethodResponse<N>;
};
