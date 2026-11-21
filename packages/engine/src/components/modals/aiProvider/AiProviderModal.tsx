import { memo, useMemo } from '@teact';
import { getActions } from '../../../global';

import type { TabState } from '../../../global/types';

import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';

import SafeLink from '../../common/SafeLink';
import Button from '../../ui/Button';
import ParticlesHeader from '../common/ParticlesHeader';
import TableAboutModal, { type TableAboutData } from '../common/TableAboutModal';

import styles from './AiProviderModal.module.scss';

export type OwnProps = {
  modal: TabState['isAiProviderModalOpen'];
};

const AiProviderModal = ({ modal }: OwnProps) => {
  const { closeAiProviderModal } = getActions();
  const isOpen = Boolean(modal);

  const lang = useLang();

  const handleClose = useLastCallback(() => {
    closeAiProviderModal();
  });

  const listItemData = useMemo(() => {
    const feature1Description = lang('AiProviderFeature1Text', {
      username: <SafeLink url={lang('AiProviderFeature1UsernameLink')} text={lang('AiProviderFeature1Username')} />,
    }, { withNodes: true, withMarkdown: true });

    const feature3Description = lang('AiProviderFeature3Text', {
      link: <SafeLink url={lang('AiProviderFeature3Link')} text={lang('AiProviderFeature3LinkText')} />,
    }, {
      withNodes: true,
      withMarkdown: true,
    });

    return [
      ['lock', lang('AiProviderFeature1Title'), feature1Description],
      ['stats', lang('AiProviderFeature2Title'), lang('AiProviderFeature2Text')],
      ['gift', lang('AiProviderFeature3Title'), feature3Description],
    ] satisfies TableAboutData;
  }, [lang]);

  const header = useMemo(() => {
    return (
      <ParticlesHeader
        className={styles.header}
        modelClassName={styles.egg}
        model="ai-egg"
        color="purple"
        title={lang('AiProviderTitle')}
        description={lang('AiProviderDescription', undefined, { withNodes: true, withMarkdown: true })}
      />
    );
  }, [lang]);

  const footer = useMemo(() => {
    return (
      <div className={styles.footer}>
        <span className={styles.footerText}>
          {lang('AiProviderFooterText', {
            link: <SafeLink url={lang('AiProviderFooterLink')} text={lang('AiProviderFooterLinkText')} />,
          }, { withNodes: true, withMarkdown: true })}
        </span>
        <Button iconName="understood" onClick={handleClose}>
          {lang('ButtonUnderstood')}
        </Button>
      </div>
    );
  }, [lang]);

  return (
    <TableAboutModal
      isOpen={isOpen}
      onClose={closeAiProviderModal}
      listItemData={listItemData}
      withSeparator
      header={header}
      footer={footer}
    />
  );
};

export default memo(AiProviderModal);
