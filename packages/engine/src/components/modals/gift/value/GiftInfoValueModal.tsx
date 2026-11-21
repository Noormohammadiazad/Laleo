import { memo, useMemo } from '../../../../lib/teact/teact';
import { getActions } from '../../../../global';

import type { TabState } from '../../../../global/types';

import { formatCurrencyAsString } from '../../../../util/formatCurrency';
import { formatDateTime, secondsToDate } from '../../../../util/localization/dateFormat';
import { formatStarsAsIcon } from '../../../../util/localization/format';
import { getGiftAttributes } from '../../../common/helpers/gifts';

import useCurrentOrPrev from '../../../../hooks/useCurrentOrPrev';
import useLang from '../../../../hooks/useLang';
import useLastCallback from '../../../../hooks/useLastCallback';

import AnimatedIconFromSticker from '../../../common/AnimatedIconFromSticker';
import Button from '../../../ui/Button';
import TableInfoModal, { type TableData } from '../../common/TableInfoModal';

import styles from './GiftInfoValueModal.module.scss';

export type OwnProps = {
  modal: TabState['giftInfoValueModal'];
};

const HEADER_STICKER_SIZE = 120;
const FOOTER_STICKER_SIZE = 24;

const GiftInfoValueModal = ({
  modal,
}: OwnProps) => {
  const { closeGiftInfoValueModal, openGiftInMarket } = getActions();

  const lang = useLang();

  const isOpen = Boolean(modal);
  const renderingModal = useCurrentOrPrev(modal);

  const handleOpenAppMarket = useLastCallback(() => {
    if (modal?.gift) {
      openGiftInMarket({ gift: modal.gift });
    }
  });

  const modalData = useMemo(() => {
    if (!renderingModal) return undefined;

    const { gift, valueInfo } = renderingModal;
    const giftAttributes = getGiftAttributes(gift);

    if (!giftAttributes) return undefined;

    const header = (
      <div className={styles.header}>
        <AnimatedIconFromSticker
          className={styles.sticker}
          sticker={giftAttributes.model!.sticker}
          size={HEADER_STICKER_SIZE}
        />
        <Button
          pill
          size="tiny"
          fluid
          nonInteractive
        >
          {formatCurrencyAsString(valueInfo.value, valueInfo.currency, lang.code)}
        </Button>
        <div className={styles.description}>
          {lang('GiftValueDescription', { giftName: gift.title }, {
            withMarkdown: true,
            withNodes: true,
          })}
        </div>
      </div>
    );

    const tableData: TableData = [];

    tableData.push([
      lang('GiftValueTitleInitialSale'),
      formatDateTime(lang, secondsToDate(valueInfo.initialSaleDate), { date: 'short' }),
    ]);

    tableData.push([
      lang('GiftValueTitleInitialPrice'),
      <span className={styles.initialPrice}>
        {formatStarsAsIcon(lang, valueInfo.initialSaleStars, { className: styles.starIcon })}
        {' (~ '}
        {formatCurrencyAsString(valueInfo.initialSalePrice, valueInfo.currency, lang.code)}
        )
      </span>,
    ]);

    if (valueInfo.lastSaleDate) {
      tableData.push([
        lang('GiftValueTitleLastSale'),
        formatDateTime(lang, secondsToDate(valueInfo.lastSaleDate), { date: 'short' }),
      ]);
    }

    if (valueInfo.lastSalePrice) {
      tableData.push([
        lang('GiftValueTitleLastPrice'),
        formatCurrencyAsString(valueInfo.lastSalePrice, valueInfo.currency, lang.code),
      ]);
    }

    if (valueInfo.floorPrice) {
      tableData.push([
        lang('GiftValueTitleMinimumPrice'),
        formatCurrencyAsString(valueInfo.floorPrice, valueInfo.currency, lang.code),
      ]);
    }

    if (valueInfo.averagePrice) {
      tableData.push([
        lang('GiftValueTitleAveragePrice'),
        formatCurrencyAsString(valueInfo.averagePrice, valueInfo.currency, lang.code),
      ]);
    }

    const canBuyOnApp = Boolean(valueInfo.listedCount && valueInfo.listedCount);
    const hasFooter = canBuyOnApp;

    const footer = hasFooter && (
      <div className={styles.footer}>

        {canBuyOnApp && (
          <Button
            isText
            noForcedUpperCase
            size="tiny"
            onClick={handleOpenAppMarket}
          >
            {lang.number(valueInfo.listedCount!)}
            <AnimatedIconFromSticker
              className={styles.footerSticker}
              sticker={giftAttributes.model!.sticker}
              size={FOOTER_STICKER_SIZE}
            />
            {lang('GiftValueForSaleOnApp')}
          </Button>
        )}
      </div>
    );

    return {
      header,
      tableData,
      footer,
    };
  }, [lang, renderingModal, handleOpenAppMarket]);

  if (!modalData) return undefined;

  return (
    <TableInfoModal
      isOpen={isOpen}
      onClose={closeGiftInfoValueModal}
      header={modalData.header}
      tableData={modalData.tableData}
      footer={modalData.footer}
    />
  );
};

export default memo(GiftInfoValueModal);
