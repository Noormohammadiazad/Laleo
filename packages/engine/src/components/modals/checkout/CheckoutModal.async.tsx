// SPDX-License-Identifier: GPL-3.0-only

import type { OwnProps } from './CheckoutModal';

import { Bundles } from '../../../util/moduleLoader';

import useModuleLoader from '../../../hooks/useModuleLoader';

const CheckoutModalAsync = (props: OwnProps) => {
  const { modal } = props;
  const CheckoutModal = useModuleLoader(Bundles.Wallet, 'CheckoutModal', !modal);

  return CheckoutModal ? <CheckoutModal {...props} /> : undefined;
};

export default CheckoutModalAsync;
