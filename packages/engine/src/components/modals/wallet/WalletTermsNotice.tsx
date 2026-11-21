// SPDX-License-Identifier: GPL-3.0-only

import { memo } from '../../../lib/teact/teact';

import { selectWalletTermsUrl } from '../../../global/selectors';

import useSelector from '../../../hooks/data/useSelector';
import useLang from '../../../hooks/useLang';

import SafeLink from '../../common/SafeLink';

type OwnProps = {
  className?: string;
};

// The terms are the backend's, which runs the wallet; without them there is nothing to agree to
const WalletTermsNotice = ({ className }: OwnProps) => {
  const lang = useLang();
  const url = useSelector(selectWalletTermsUrl);

  if (!url) return undefined;

  return (
    <div className={className}>
      {lang('WalletTermsNotice', {
        link: <SafeLink url={url} text={lang('WalletTermsLink')} />,
      }, { withNodes: true })}
    </div>
  );
};

export default memo(WalletTermsNotice);
