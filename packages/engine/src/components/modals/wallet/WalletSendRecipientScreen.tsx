import { memo, useEffect, useMemo, useRef, useState } from '../../../lib/teact/teact';
import { getActions, withGlobal } from '../../../global';

import type { ApiPaymentRequest, ApiUser } from '../../../api/types';
import type { TabState } from '../../../global/types';
import type { WalletSendDraft } from './types';

import { isDeletedUser, isUserBot } from '../../../global/helpers';
import { filterPeersByQuery } from '../../../global/helpers/peers';
import { selectTabState } from '../../../global/selectors';
import { unique } from '../../../util/iteratees';
import { getCanScanQrCode } from '../../../util/qrCode/scanQrCode';
import { shortenTarget } from '../../../util/walletTarget';
import { findUserRequest, loadUserRequest } from './helpers/loadUserRequest';
import { applyRequest } from './useWalletSendFlow';

import useAsync from '../../../hooks/useAsync';
import useDebouncedCallback from '../../../hooks/useDebouncedCallback';
import useEffectOnce from '../../../hooks/useEffectOnce';
import useFlag from '../../../hooks/useFlag';
import useFrozenProps from '../../../hooks/useFrozenProps';
import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';
import { useStateRef } from '../../../hooks/useStateRef';

import Icon from '../../common/icons/Icon';
import Button from '../../ui/Button';
import Spinner from '../../ui/Spinner';
import TextArea from '../../ui/TextArea';
import WalletQrScannerModal from './WalletQrScannerModal';
import WalletRecentRecipient from './WalletRecentRecipient';
import WalletRequestCard from './WalletRequestCard';
import Control, { ControlBefore, ControlDescription, ControlLabel } from '@gili/layout/Control';
import Interactive from '@gili/layout/Interactive';
import Island, { IslandTitle } from '@gili/layout/Island';

import styles from './WalletSendRecipientScreen.module.scss';

type OwnProps = {
  isActive: boolean;
  draft: WalletSendDraft;
  onDraftChange: (draft: WalletSendDraft) => void;
  onContinue: NoneToVoidFunction;
  onMoveToGifts?: NoneToVoidFunction;
};

type StateProps = {
  currentUserId?: string;
  contactIds?: string[];
  // Private chats, whose ids are the ids of the users behind them
  activeChatIds?: string[];
  topPeerIds?: string[];
  recentlyFoundChatIds?: string[];
  usersById: Record<string, ApiUser>;
  resolvedAddresses?: Record<string, string | false>;
  walletParsedInput?: TabState['walletParsedInput'];
  walletRecipientSearch?: TabState['walletRecipientSearch'];
  // `Modal` freezes its content while it closes, so the screen learns about the closing from here
  isModalOpen: boolean;
};

const RECENT_LIMIT = 50;
const SEARCH_LIMIT = 20;
const SEARCH_DEBOUNCE_MS = 300;
const TARGET_EDGE_LENGTH = 12;
const PARSE_DEBOUNCE_MS = 200;
const CAN_READ_CLIPBOARD = Boolean(window.navigator.clipboard?.readText);

const WalletSendRecipientScreen = (props: OwnProps & StateProps) => {
  const {
    loadWalletUserAddresses, parseWalletInput, loadTopPeers, searchWalletRecipients, showNotification,
  } = getActions();

  // A screen leaving with its slide or the modal keeps its last values, so nothing changes under the animation
  const {
    currentUserId, contactIds, activeChatIds, topPeerIds, recentlyFoundChatIds,
    usersById, resolvedAddresses, walletParsedInput, walletRecipientSearch,
    draft,
    onDraftChange, onContinue, onMoveToGifts,
  } = useFrozenProps(props, !props.isActive || !props.isModalOpen);

  const lang = useLang();

  const [resolvingUserId, setResolvingUserId] = useState<string>();
  const selectedUserIdRef = useRef<string>();
  const isShownRef = useStateRef(props.isActive && props.isModalOpen);
  const { result: canScan } = useAsync(getCanScanQrCode, []);
  const [isScannerOpen, openScanner, closeScanner] = useFlag();

  const recipient = draft.recipientQuery;

  const updateDraft = useLastCallback((update: Partial<WalletSendDraft>) => {
    onDraftChange({ ...draft, ...update });
  });

  const setTypedRecipient = useLastCallback((text: string) => {
    updateDraft({ recipientQuery: text, recipientUserId: undefined });
  });

  const trimmedRecipient = recipient.trim();
  const hasRecipient = Boolean(trimmedRecipient);

  // Only the backend knows its addresses, invoices, tokens and names, so it reads whatever is typed
  const parsed = walletParsedInput?.input === trimmedRecipient ? walletParsedInput : undefined;
  const isParsing = hasRecipient && (!parsed || Boolean(parsed.isLoading));
  // A collectible goes to an address, never to an invoice
  const request = parsed?.request && (!draft.collectibleAddress || parsed.request.rail === 'address')
    ? parsed.request : undefined;
  const linkedAddress = request?.rail === 'address' && !request.payee?.peerId ? request.target : undefined;
  const linkedUserId = request?.payee?.peerId || (linkedAddress && resolvedAddresses?.[linkedAddress]) || undefined;

  useEffect(() => {
    if (!linkedAddress) return;

    loadWalletUserAddresses({ addresses: [linkedAddress] });
  }, [linkedAddress]);

  const debouncedParse = useDebouncedCallback((input: string) => {
    parseWalletInput({ input });
  }, [], PARSE_DEBOUNCE_MS, true);

  useEffect(() => {
    if (props.isActive) debouncedParse(trimmedRecipient);
  }, [props.isActive, trimmedRecipient, debouncedParse]);

  // A name can also be a user's, so the search goes on next to what the backend recognized
  const isSearching = hasRecipient && !request;

  useEffectOnce(() => {
    loadTopPeers({ category: 'correspondents' });
  });

  const recentRecipients = useMemo(() => (
    unique([...(topPeerIds || []), ...(recentlyFoundChatIds || [])])
      .filter((id) => canOfferUser(id, currentUserId, usersById))
      .slice(0, RECENT_LIMIT)
  ), [topPeerIds, recentlyFoundChatIds, currentUserId, usersById]);

  const candidateIds = useMemo(() => (
    unique([...(contactIds || []), ...(activeChatIds || [])])
      .filter((userId) => canOfferUser(userId, currentUserId, usersById))
  ), [contactIds, activeChatIds, usersById, currentUserId]);

  const debouncedSearchRecipients = useDebouncedCallback((query: string) => {
    searchWalletRecipients({ query });
  }, [], SEARCH_DEBOUNCE_MS, true);

  useEffect(() => {
    if (!isSearching) return;

    debouncedSearchRecipients(trimmedRecipient);
  }, [isSearching, trimmedRecipient, debouncedSearchRecipients]);

  // Strangers found on the server stay in their own section, as in the chat search, so a familiar name
  // does not pass for a contact. The search answers later than the local match, so they join as they arrive.
  const searchResults = useMemo(() => {
    if (!isSearching) return undefined;

    const found = walletRecipientSearch?.query === trimmedRecipient ? walletRecipientSearch : undefined;
    const isOffered = (userId: string) => canOfferUser(userId, currentUserId, usersById);
    const localIds = unique([
      ...filterPeersByQuery({ ids: candidateIds, query: trimmedRecipient, type: 'user' }),
      ...(found?.localUserIds || []),
    ]).filter(isOffered).slice(0, SEARCH_LIMIT);
    const globalIds = (found?.globalUserIds || [])
      .filter((userId) => isOffered(userId) && !localIds.includes(userId))
      .slice(0, SEARCH_LIMIT);

    return { localIds, globalIds };
  }, [isSearching, candidateIds, trimmedRecipient, walletRecipientSearch, currentUserId, usersById]);

  const isResolving = isParsing || resolvingUserId !== undefined;
  // Nothing the backend reads and nobody found: the text is neither a target nor a name
  const isUnknown = parsed?.request === false && walletRecipientSearch?.query === trimmedRecipient
    && !searchResults?.localIds.length && !searchResults?.globalIds.length;

  // An edit after a tap on a row cancels the tap. Otherwise the row's answer would open the form over the newer
  // input.
  const dropRecipientSelection = useLastCallback(() => {
    selectedUserIdRef.current = undefined;
    setResolvingUserId(undefined);
  });

  const handleRecipientChange = useLastCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    dropRecipientSelection();
    setTypedRecipient(e.currentTarget.value);
  });

  const handleScan = useLastCallback((text: string) => {
    dropRecipientSelection();
    setTypedRecipient(text);
  });

  const handlePasteClick = useLastCallback(async () => {
    const text = (await window.navigator.clipboard.readText().catch(() => '')).trim();
    if (text) handleScan(text);
  });

  // The tap always asks the backend, as the user may have replaced their wallet since the last answer
  const handleRecipientSelect = useLastCallback(async (userId: string) => {
    selectedUserIdRef.current = userId;
    setResolvingUserId(userId);

    const userRequest = await (draft.collectibleAddress ? loadUserRequest(userId) : findUserRequest(userId));

    // A later tap on another row takes over, so an earlier answer must not fill the form
    if (selectedUserIdRef.current !== userId) return;

    setResolvingUserId(undefined);

    // The screen may have been left while the backend answered
    if (!isShownRef.current) return;

    if (userRequest) {
      openAmount(userRequest, userId);
    } else if (userRequest === false) {
      showNotification({ message: { key: 'WalletUserCannotBePaid' } });
    }
  });

  const openAmount = useLastCallback((nextRequest: ApiPaymentRequest, userId?: string) => {
    onDraftChange(applyRequest({ ...draft, recipientUserId: userId, isMaxAmount: undefined }, nextRequest));
    onContinue();
  });

  const handleContinue = useLastCallback(() => {
    openAmount(request!, linkedUserId);
  });

  const handleRecipientKeyDown = useLastCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;

    e.preventDefault();

    const firstUserId = searchResults?.localIds[0] || searchResults?.globalIds[0]
      || (!hasRecipient ? recentRecipients[0] : undefined);

    if (request) {
      handleContinue();
    } else if (firstUserId) {
      handleRecipientSelect(firstUserId);
    }
  });

  return (
    <div className={styles.root}>
      <div className={styles.form}>
        <Island className={styles.recipientField}>
          {/* An address is too long for one line, so it wraps instead of scrolling out of sight */}
          <TextArea
            label={lang(draft.collectibleAddress ? 'WalletSendRecipient' : 'WalletSendRecipientAny')}
            value={recipient}
            error={isUnknown ? lang('WalletSendNotRecognized') : undefined}
            onChange={handleRecipientChange}
            onKeyDown={handleRecipientKeyDown}
          />
          {isResolving && <Spinner className={styles.recipientSpinner} />}
          {!hasRecipient && !isResolving && (
            <div className={styles.fieldButtons}>
              {canScan && (
                <Button isText size="tiny" iconName="camera" ariaLabel={lang('WalletScanQr')} onClick={openScanner} />
              )}
              {CAN_READ_CLIPBOARD && (
                <Button
                  isText
                  size="tiny"
                  iconName="paste"
                  ariaLabel={lang('WalletPaste')}
                  onClick={handlePasteClick}
                />
              )}
            </div>
          )}
        </Island>
        {linkedUserId && (
          <Island>
            <WalletRecentRecipient userId={linkedUserId} onSelect={handleContinue} />
          </Island>
        )}
      </div>
      {request ? (
        <>
          {request.rail === 'address' && request.target !== trimmedRecipient && (
            <Island>
              <Interactive clickable ripple onClick={handleContinue}>
                <Control>
                  <ControlLabel>{request.payee?.name ?? trimmedRecipient}</ControlLabel>
                  <ControlDescription>{shortenTarget(request.target, TARGET_EDGE_LENGTH)}</ControlDescription>
                </Control>
              </Interactive>
            </Island>
          )}
          {request.rail !== 'address' && <WalletRequestCard request={request} />}
          <Button pill className={styles.continue} onClick={handleContinue}>
            {lang(request.rail === 'token' ? 'WalletClaimContinue' : 'WalletSendContinue')}
          </Button>
        </>
      ) : isSearching ? (
        <>
          {Boolean(searchResults!.localIds.length) && (
            <>
              <IslandTitle>{lang('DialogListSearchSectionDialogs')}</IslandTitle>
              <Island>
                {searchResults!.localIds.map((userId) => (
                  <WalletRecentRecipient
                    key={userId}
                    userId={userId}
                    onSelect={handleRecipientSelect}
                  />
                ))}
              </Island>
            </>
          )}
          {Boolean(searchResults!.globalIds.length) && (
            <>
              <IslandTitle>{lang('DialogListSearchSectionGlobal')}</IslandTitle>
              <Island>
                {searchResults!.globalIds.map((userId) => (
                  <WalletRecentRecipient
                    key={userId}
                    userId={userId}
                    withUsername
                    onSelect={handleRecipientSelect}
                  />
                ))}
              </Island>
            </>
          )}
        </>
      ) : (
        <>
          {onMoveToGifts && !hasRecipient && (
            <Island>
              <Interactive clickable ripple onClick={onMoveToGifts}>
                <Control>
                  <ControlBefore>
                    <div className={styles.moveToGiftsIcon}>
                      <Icon name="move-to-gifts" />
                    </div>
                  </ControlBefore>
                  <ControlLabel>{lang('WalletMoveToGifts')}</ControlLabel>
                </Control>
              </Interactive>
            </Island>
          )}
          {Boolean(recentRecipients.length) && (
            <>
              <IslandTitle>{lang('WalletSendRecent')}</IslandTitle>
              <Island>
                {recentRecipients.map((userId) => (
                  <WalletRecentRecipient
                    key={userId}
                    userId={userId}
                    onSelect={handleRecipientSelect}
                  />
                ))}
              </Island>
            </>
          )}
        </>
      )}
      {canScan && <WalletQrScannerModal isOpen={isScannerOpen} onScan={handleScan} onClose={closeScanner} />}
    </div>
  );
};

// Bots and deleted accounts have no wallet. Ids of group chats find no user, so they drop out too.
function canOfferUser(userId: string, currentUserId: string | undefined, usersById: Record<string, ApiUser>) {
  const user = usersById[userId];

  return userId !== currentUserId && user !== undefined && !isUserBot(user) && !isDeletedUser(user);
}

export default memo(withGlobal<OwnProps>(
  (global): Complete<StateProps> => {
    const tabState = selectTabState(global);

    return {
      currentUserId: global.currentUserId,
      contactIds: global.contactList?.userIds,
      activeChatIds: global.chats.listIds.active,
      topPeerIds: global.topPeerCategories.correspondents?.peerIds,
      recentlyFoundChatIds: global.recentlyFoundChatIds,
      usersById: global.users.byId,
      resolvedAddresses: global.wallet?.resolvedAddresses,
      walletParsedInput: tabState.walletParsedInput,
      walletRecipientSearch: tabState.walletRecipientSearch,
      isModalOpen: Boolean(tabState.walletModal),
    };
  },
)(WalletSendRecipientScreen));
