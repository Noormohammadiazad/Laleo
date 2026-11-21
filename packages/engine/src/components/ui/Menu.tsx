import {
  beginHeavyAnimation, type ElementRef, memo, useLayoutEffect, useRef,
} from '../../lib/teact/teact';

import type { MenuPositionOptions } from '../../hooks/useMenuPosition';

import buildClassName from '../../util/buildClassName';
import captureKeyboardListeners from '../../util/captureKeyboardListeners';
import { preventMessageInputBlurWithBubbling } from '../middle/helpers/preventMessageInputBlur';

import useAppLayout from '../../hooks/useAppLayout';
import useEffectWithPrevDeps from '../../hooks/useEffectWithPrevDeps';
import useHistoryBack from '../../hooks/useHistoryBack';
import useKeyboardListNavigation from '../../hooks/useKeyboardListNavigation';
import useLastCallback from '../../hooks/useLastCallback';
import useMenuPosition from '../../hooks/useMenuPosition';
import useShowTransition from '../../hooks/useShowTransition';
import useVirtualBackdrop from '../../hooks/useVirtualBackdrop';
import useWindow from '../../hooks/useWindow';

import Portal from './Portal';

import './Menu.scss';

export type { MenuPositionOptions } from '../../hooks/useMenuPosition';

type OwnProps =
  {
    ref?: ElementRef<HTMLDivElement>;
    isOpen: boolean;
    shouldCloseFast?: boolean;
    id?: string;
    className?: string;
    bubbleClassName?: string;
    ariaLabel?: string;
    ariaLabelledBy?: string;
    autoClose?: boolean;
    footer?: string;
    noCloseOnBackdrop?: boolean;
    backdropExcludedSelector?: string;
    noCompact?: boolean;
    onKeyDown?: (e: React.KeyboardEvent<any>) => void;
    onCloseAnimationEnd?: () => void;
    onClose: () => void;
    onMouseEnter?: (e: React.MouseEvent<HTMLDivElement, MouseEvent>) => void;
    onMouseEnterBackdrop?: (e: React.MouseEvent<HTMLDivElement, MouseEvent>) => void;
    onMouseLeave?: (e: React.MouseEvent<HTMLDivElement, MouseEvent>) => void;
    withPortal?: boolean;
    nested?: boolean;
    children?: React.ReactNode;
  }
  & MenuPositionOptions;

const ANIMATION_DURATION = 200;
const ITEM_SELECTOR = '.MenuItem:not(.disabled), [role="menuitemradio"]:not(:disabled)';

const Menu = ({
  ref: externalRef,
  shouldCloseFast,
  isOpen,
  id,
  className,
  bubbleClassName,
  ariaLabel,
  ariaLabelledBy,
  children,
  autoClose = false,
  footer,
  noCloseOnBackdrop = false,
  backdropExcludedSelector,
  noCompact,
  onCloseAnimationEnd,
  onClose,
  onMouseEnter,
  onMouseLeave,
  withPortal,
  onMouseEnterBackdrop,
  nested,
  ...positionOptions
}: OwnProps) => {
  const { isTouchScreen } = useAppLayout();
  const targetDocument = useWindow().document;

  const containerRef = useRef<HTMLDivElement>();

  const { ref: bubbleRef } = useShowTransition({
    isOpen,
    ref: externalRef,
    onCloseAnimationEnd,
  });

  useMenuPosition(isOpen, containerRef, bubbleRef, positionOptions);

  const handleEsc = useLastCallback((event: KeyboardEvent) => {
    event.preventDefault();
    onClose();
  });

  // The focus often stays on what opened the menu, so the first press moves it into the menu
  const handleArrowDown = useLastCallback((e: KeyboardEvent) => {
    const bubble = bubbleRef.current;
    const firstItem = bubble?.querySelector<HTMLElement>(ITEM_SELECTOR);
    if (!firstItem || bubble!.contains(targetDocument.activeElement)) return false;

    e.preventDefault();
    firstItem.focus({ preventScroll: true });
    return true;
  });

  // In the layout phase, before the next key can move the focus away from the opener
  useLayoutEffect(() => {
    if (!isOpen) return undefined;

    const bubble = bubbleRef.current;
    const opener = targetDocument.activeElement as HTMLElement | undefined;
    const release = captureKeyboardListeners({ onEsc: handleEsc, onDown: handleArrowDown }, targetDocument);

    return () => {
      release();
      if (bubble?.querySelector(':focus-visible')) opener?.focus({ preventScroll: true });
    };
  }, [isOpen, handleEsc, targetDocument, bubbleRef]);

  useHistoryBack({
    isActive: isOpen && targetDocument === document,
    onBack: onClose,
    shouldBeReplaced: true,
  });

  useEffectWithPrevDeps(([prevIsOpen]) => {
    if (isOpen || (!isOpen && prevIsOpen === true)) {
      beginHeavyAnimation(ANIMATION_DURATION);
    }
  }, [isOpen]);

  const navigateWithKeyboard = useKeyboardListNavigation(
    bubbleRef, isOpen, undefined, ITEM_SELECTOR, true,
  );

  const handleKeyDown = useLastCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    navigateWithKeyboard(e);
    if (!autoClose || (e.key !== 'Enter' && e.key !== ' ')) {
      return;
    }

    const menuItem = (e.target as HTMLElement).closest('.MenuItem');
    if (menuItem && !menuItem.classList.contains('submenu')) {
      onClose();
    }
  });

  const fullExcludedSelector = backdropExcludedSelector
    ? `${backdropExcludedSelector}, .submenu`
    : '.submenu';

  useVirtualBackdrop(
    isOpen,
    containerRef,
    noCloseOnBackdrop ? undefined : onClose,
    undefined,
    fullExcludedSelector,
  );

  const bubbleFullClassName = buildClassName(
    'bubble menu-container custom-scroll',
    footer && 'with-footer',
    bubbleClassName,
    shouldCloseFast && 'close-fast',
  );

  const handleClick = useLastCallback((e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (autoClose) {
      onClose();
    }
  });

  const menu = (
    <div
      ref={containerRef}
      id={id}
      className={buildClassName(
        'Menu',
        !noCompact && !isTouchScreen && 'compact',
        withPortal && 'in-portal',
        className,
      )}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      role={ariaLabel || ariaLabelledBy ? 'menu' : undefined}
      onKeyDown={isOpen ? handleKeyDown : undefined}
      onMouseEnter={onMouseEnter}
      onMouseLeave={isOpen ? onMouseLeave : undefined}
    >
      {isOpen && !nested && (
        // This only prevents click events triggering on underlying elements
        <div
          className="backdrop"
          onMouseDown={preventMessageInputBlurWithBubbling}
          onMouseEnter={onMouseEnterBackdrop}
        />
      )}
      <div
        role="presentation"
        ref={bubbleRef}
        className={bubbleFullClassName}
        onClick={handleClick}
      >
        {children}
        {footer && <div className="footer">{footer}</div>}
      </div>
    </div>
  );

  if (withPortal) {
    return <Portal className="MenuPortal">{menu}</Portal>;
  }

  return menu;
};

export default memo(Menu);
