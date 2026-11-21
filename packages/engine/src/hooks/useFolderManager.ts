import { useEffect } from '../lib/teact/teact';

import {
  addChatsCountCallback,
  addOrderedIdsCallback, addUnreadChatsByFolderIdCallback,
  addUnreadCountersCallback,
  getChatsCount,
  getOrderedIds, getUnreadChatsByFolderId,
  getUnreadCounters,
  getUnreadOrderedIds,
} from '../util/folderManager';
import useForceUpdate from './useForceUpdate';
import { useStateRef } from './useStateRef';

export function useFolderManagerForOrderedIds(folderId: number) {
  return useFolderManagerValue(
    () => getOrderedIds(folderId),
    (callback) => addOrderedIdsCallback(folderId, callback),
    folderId,
  );
}

export function useFolderManagerForUnreadCounters() {
  return useFolderManagerValue(getUnreadCounters, addUnreadCountersCallback);
}

export function useFolderManagerForChatsCount() {
  return useFolderManagerValue(getChatsCount, addChatsCountCallback);
}

export function useFolderManagerForUnreadChatsByFolder() {
  return useFolderManagerValue(getUnreadChatsByFolderId, addUnreadChatsByFolderIdCallback);
}

// The value is read during render, but the subscription starts in an effect. A result the folder manager publishes
// in between would be missed, so the effect compares the current result with the rendered one once subscribed.
function useFolderManagerValue<T>(
  getValue: () => T,
  subscribe: (callback: NoneToVoidFunction) => NoneToVoidFunction,
  key?: number,
) {
  const forceUpdate = useForceUpdate();
  const value = getValue();
  const valueRef = useStateRef(value);
  const getValueRef = useStateRef(getValue);
  const subscribeRef = useStateRef(subscribe);

  useEffect(() => {
    const unsubscribe = subscribeRef.current(forceUpdate);
    if (getValueRef.current() !== valueRef.current) forceUpdate();
    return unsubscribe;
  }, [key, forceUpdate, getValueRef, subscribeRef, valueRef]);

  return value;
}

export function useFolderManagerForUnreadOrderedIds(folderId: number, isDisabled?: boolean) {
  const forceUpdate = useForceUpdate();

  useEffect(() => (
    !isDisabled ? addUnreadChatsByFolderIdCallback(forceUpdate) : undefined
  ), [forceUpdate, isDisabled]);

  return !isDisabled ? getUnreadOrderedIds(folderId) : undefined;
}
