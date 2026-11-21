// SPDX-License-Identifier: GPL-3.0-only

import type { ApiCapabilityKey } from '../api/types';

import { getCapabilitySelector } from '../global/selectors/capabilities';
import useSelector from './data/useSelector';

// Whether the backend supports a surface, for components that show its entry points
export default function useCapability(key: ApiCapabilityKey) {
  return useSelector(getCapabilitySelector(key));
}
