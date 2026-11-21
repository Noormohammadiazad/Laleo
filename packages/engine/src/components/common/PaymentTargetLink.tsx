// SPDX-License-Identifier: GPL-3.0-only

import {
  type TeactNode, useCallback, useEffect, useRef, useState,
} from '@teact';
import { getActions, getGlobal, getPromiseActions } from '../../global';

import type { ApiPaymentRequest } from '../../api/types';
import type { GlobalState } from '../../global/types';
import { ApiMessageEntityTypes } from '../../api/types';

import { getPeerTitle } from '../../global/helpers/peers';
import {
  selectIsWalletAvailable, selectPeer, selectTabState, selectWalletAddressOwner,
} from '../../global/selectors';
import buildClassName from '../../util/buildClassName';
import { copyTextToClipboard } from '../../util/clipboard';

import useSelector from '../../hooks/data/useSelector';
import useContextMenuHandlers from '../../hooks/useContextMenuHandlers';
import useFlag from '../../hooks/useFlag';
import useLang from '../../hooks/useLang';
import useLastCallback from '../../hooks/useLastCallback';

import Menu from '../ui/Menu';
import MenuItem, { MenuItemSubtitle, MenuItemTitle } from '../ui/MenuItem';
import MenuSeparator from '../ui/MenuSeparator';
import Skeleton from '../ui/placeholder/Skeleton';
import Avatar, { AVATAR_SIZES } from './Avatar';

import styles from './PaymentTargetLink.module.scss';

type OwnProps = {
  // An address, invoice, token or name, which the backend reads
  target: string;
  noCopy?: boolean;
  children?: TeactNode;
};

// Under the line heights of the title and the subtitle, so the skeleton does not make the item taller
const NAME_SKELETON_WIDTH = 80;
const NAME_SKELETON_HEIGHT = 12;
const LINK_SKELETON_WIDTH = 64;
const LINK_SKELETON_HEIGHT = 10;

const PaymentTargetLink = ({ target, noCopy, children }: OwnProps) => {
  const {
    showNotification, openWalletModal, openUrl, openChatWithInfo,
  } = getActions();
  const lang = useLang();

  const ref = useRef<HTMLAnchorElement>();
  const menuRef = useRef<HTMLDivElement>();

  const [isOwnerLookupDone, markOwnerLookupDone, unmarkOwnerLookupDone] = useFlag();

  // `undefined` until the backend answers, `false` for a text the wallet cannot pay or claim
  const [request, setRequest] = useState<ApiPaymentRequest | false | undefined>();
  const address = request && request.rail === 'address' ? request.target : undefined;
  const payeeId = request ? request.payee?.peerId : undefined;

  const isWalletAvailable = useSelector(selectIsWalletAvailable);
  const ownerSelector = useCallback((global: GlobalState) => {
    if (payeeId) return selectPeer(global, payeeId);

    return address ? selectWalletAddressOwner(global, address) : undefined;
  }, [address, payeeId]);
  const owner = useSelector(ownerSelector);
  const ownerPeer = owner || undefined;

  // In a protected chat without a wallet there are no items; the last flag stops a long tap here
  const {
    isContextMenuOpen,
    contextMenuAnchor,
    handleContextMenu,
    handleContextMenuClose,
    handleContextMenuHide,
  } = useContextMenuHandlers(ref, noCopy && !isWalletAvailable, undefined, undefined, undefined, true);

  useEffect(() => {
    if (!isContextMenuOpen || !isWalletAvailable || request !== undefined) return undefined;

    let isCancelled = false;

    getPromiseActions().parseWalletInput({ input: target }).then(() => {
      const parsed = selectTabState(getGlobal()).walletParsedInput;
      if (!isCancelled && parsed?.input === target.trim()) setRequest(parsed.request ?? false);
    });

    return () => {
      isCancelled = true;
    };
  }, [isContextMenuOpen, isWalletAvailable, target, request]);

  useEffect(() => {
    if (!isContextMenuOpen || !address || owner !== undefined) return undefined;

    let isCancelled = false;

    getPromiseActions().loadWalletUserAddresses({ addresses: [address] }).then(() => {
      // `owner` catches up with the global only at the end of the tick, so only a lookup that stored nothing is marked
      if (!isCancelled && selectWalletAddressOwner(getGlobal(), address) === undefined) {
        markOwnerLookupDone();
      }
    });

    return () => {
      isCancelled = true;
    };
  }, [isContextMenuOpen, address, owner]);

  const getTriggerElement = useLastCallback(() => ref.current);
  const getRootElement = useLastCallback(() => document.body);
  const getMenuElement = useLastCallback(() => menuRef.current);
  const getLayout = useLastCallback(() => ({ withPortal: true }));

  const handleMenuHide = useLastCallback(() => {
    handleContextMenuHide();
    unmarkOwnerLookupDone();
  });

  const handleSendMoney = useLastCallback(() => {
    openWalletModal({ initialRecipient: target });
  });

  const handleCopy = useLastCallback(() => {
    copyTextToClipboard(target);
    showNotification({ message: { key: 'WalletTargetCopied' } });
  });

  // A URL from the backend needs no open-link prompt, as for gift links
  const handleOpenInExplorer = useLastCallback(() => {
    openUrl({ url: explorerUrl!, shouldSkipModal: true });
  });

  const handleOpenProfile = useLastCallback(() => {
    openChatWithInfo({ id: ownerPeer!.id });
  });

  const explorerUrl = request ? request.url : undefined;
  const isOwnerMissing = !ownerPeer && (owner === false || isOwnerLookupDone);

  // One item serves all three states, so the open menu keeps its size
  function renderOwnerRow() {
    const warning = (
      <div className={buildClassName(styles.noAccount, isOwnerMissing ? styles.appear : styles.invisible)}>
        {lang('WalletAddressNoLinkedAccount', undefined, { withNodes: true, renderTextFilters: ['br'] })}
      </div>
    );

    if (ownerPeer) {
      return (
        <MenuItem
          className={styles.appear}
          customIcon={<Avatar size="small" peer={ownerPeer} className={styles.avatar} />}
          onClick={handleOpenProfile}
        >
          <MenuItemTitle>{getPeerTitle(lang, ownerPeer)}</MenuItemTitle>
          <MenuItemSubtitle>{lang('HeaderMenuViewProfile')}</MenuItemSubtitle>
          {warning}
        </MenuItem>
      );
    }

    const skeletonClassName = isOwnerMissing ? styles.invisible : undefined;

    return (
      <MenuItem
        className={styles.placeholder}
        customIcon={(
          <Skeleton
            variant="round"
            animation="wave"
            width={AVATAR_SIZES.small}
            height={AVATAR_SIZES.small}
            className={buildClassName(styles.avatar, skeletonClassName)}
          />
        )}
      >
        <MenuItemTitle>
          <Skeleton
            inline
            animation="wave"
            width={NAME_SKELETON_WIDTH}
            height={NAME_SKELETON_HEIGHT}
            className={buildClassName(styles.lineSkeleton, skeletonClassName)}
          />
        </MenuItemTitle>
        <MenuItemSubtitle>
          <Skeleton
            inline
            animation="wave"
            width={LINK_SKELETON_WIDTH}
            height={LINK_SKELETON_HEIGHT}
            className={buildClassName(styles.lineSkeleton, skeletonClassName)}
          />
        </MenuItemSubtitle>
        {warning}
      </MenuItem>
    );
  }

  return (
    <a
      ref={ref}
      onClick={handleContextMenu}
      onContextMenu={handleContextMenu}
      className="text-entity-link"
      dir="auto"
      data-entity-type={ApiMessageEntityTypes.PaymentTarget}
    >
      {children}
      <Menu
        ref={menuRef}
        isOpen={isContextMenuOpen}
        anchor={contextMenuAnchor}
        getTriggerElement={getTriggerElement}
        getRootElement={getRootElement}
        getMenuElement={getMenuElement}
        getLayout={getLayout}
        onClose={handleContextMenuClose}
        onCloseAnimationEnd={handleMenuHide}
        withPortal
        autoClose
      >
        {isWalletAvailable && request !== false && (
          <MenuItem icon="cash-circle" onClick={handleSendMoney}>{lang('WalletOpenTarget')}</MenuItem>
        )}
        {!noCopy && <MenuItem icon="copy" onClick={handleCopy}>{lang('WalletCopyTarget')}</MenuItem>}
        {explorerUrl && (
          <MenuItem icon="search" onClick={handleOpenInExplorer}>{lang('WalletViewInExplorer')}</MenuItem>
        )}
        {address && (
          <>
            <MenuSeparator />
            {renderOwnerRow()}
          </>
        )}
      </Menu>
    </a>
  );
};

export default PaymentTargetLink;
