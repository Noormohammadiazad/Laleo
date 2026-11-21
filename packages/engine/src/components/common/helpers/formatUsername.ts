import type { ApiUsername } from '../../../api/types';

import { formatHandle } from '../../../util/entities/username';
import { getLinkPrefix } from '../../../util/links';

export default function formatUsername(username: string, asAbsoluteLink?: boolean, kind?: ApiUsername['kind']) {
  return asAbsoluteLink ? `${getLinkPrefix()}${username}` : formatHandle({ username, kind });
}
