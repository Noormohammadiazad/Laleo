import type { OwnProps } from './AiProviderModal';

import { Bundles } from '../../../util/moduleLoader';

import useModuleLoader from '../../../hooks/useModuleLoader';

const AiProviderModalAsync = (props: OwnProps) => {
  const { modal } = props;
  const AiProviderModal = useModuleLoader(Bundles.Extra, 'AiProviderModal', !modal);

  return AiProviderModal ? <AiProviderModal {...props} /> : undefined;
};

export default AiProviderModalAsync;
